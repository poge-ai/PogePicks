import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createNbaApi} from '../lib/nba-api.mjs';
import {createNbaStore} from '../lib/nba-store.mjs';
const start=Date.parse('2026-10-29T18:00:00Z');
const roster=(sport,code)=>({sport,code,team:'Chicago Bulls',source:'ESPN roster',updatedAt:new Date(start).toISOString(),players:[{id:'123',name:'Fixture Guard'}]});
const game=(id,season=2027,score=110)=>({id,sport:'NBA',team:'CHI',opponent:'BOS',scoreFor:score,scoreAgainst:100,total:score+100,result:'W',home:true,date:'2026-10-28',startsAt:'2026-10-28T18:00:00Z',season,seasonType:2});
test('NBA requests coalesce, refreshes respect a short cooldown and callers cannot mutate cached data',async()=>{
 let calls=0;const api=createNbaApi({now:()=>start,roster:async(...args)=>{calls++;await new Promise(r=>setImmediate(r));return roster(...args);}});
 const results=await Promise.all(Array.from({length:12},()=>api.roster('CHI',{refresh:true})));assert.equal(calls,1);results[0].data.players[0].name='Changed';assert.equal(results[1].data.players[0].name,'Fixture Guard');
 const again=await api.roster('CHI',{refresh:true});assert.equal(calls,1);assert.equal(again.meta.refreshDeferred,true);assert.equal(again.data.players[0].name,'Fixture Guard');
});
test('NBA resource loading is bounded to four simultaneous upstream loads',async()=>{
 let active=0,max=0;const api=createNbaApi({now:()=>start,roster:async(...args)=>{active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,5));active--;return roster(...args);}});
 await Promise.all(['CHI','BOS','LAL','MIA','NYK','DEN','DAL','PHX'].map(t=>api.roster(t)));assert.equal(max,4);assert.equal(api.status().data.inFlight,0);
});
test('NBA snapshots survive restarts with original source time and private permissions',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'nba-snapshots-'));try{
  const store=createNbaStore({dir,now:()=>start}),api=createNbaApi({store,now:()=>start,roster:async(...args)=>roster(...args)});await api.roster('CHI');
  const restarted=createNbaApi({store:createNbaStore({dir,now:()=>start+1000}),now:()=>start+1000,roster:async()=>{throw Error('Should use disk');}});
  const got=await restarted.roster('CHI');assert.equal(got.meta.cache,'disk');assert.equal(got.meta.fetchedAt,new Date(start).toISOString());assert.equal(got.meta.revision,1);
  const [file]=await fs.readdir(dir);assert.match(file,/^[a-f0-9]{64}\.json$/);if(process.platform!=='win32')assert.equal((await fs.stat(path.join(dir,file))).mode&0o777,0o600);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('corrupt or future-dated NBA snapshots are ignored and cannot become fresh data',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'nba-bad-snapshot-'));try{
  const store=createNbaStore({dir,now:()=>start}),entry={time:start,data:{},meta:{fetchedAt:new Date(start).toISOString()}};await store.save('roster:CHI',entry);
  const [file]=await fs.readdir(dir),target=path.join(dir,file),raw=JSON.parse(await fs.readFile(target,'utf8'));raw.entry.data.apiKey='tampered';await fs.writeFile(target,JSON.stringify(raw));assert.equal(await store.read('roster:CHI'),null);assert.match(store.warning,/ignored/);
  await store.save('roster:CHI',{...entry,time:start+3600000});assert.equal(await store.read('roster:CHI'),null);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('NBA source outages serve labeled, age-bounded history and back off repeated failures',async()=>{
 let clock=start,calls=0,down=false;const api=createNbaApi({now:()=>clock,teamLogs:async()=>{calls++;if(down)throw Error('Upstream unavailable');return {sport:'NBA',team:'CHI',source:'ESPN',fetchedAt:new Date(clock).toISOString(),games:[game('1')]};}});
 await api.teamGames('CHI');clock+=16*60000;down=true;
 const cached=await api.teamGames('CHI');assert.equal(cached.meta.stale,true);assert.equal(cached.data.stale,true);assert.equal(cached.meta.fetchedAt,new Date(start).toISOString());assert.equal(cached.data.games[0].scoreFor,110);
 await api.teamGames('CHI');assert.equal(calls,2);assert.equal(api.status().data.resources.find(r=>r.resource==='team:CHI:2').stale,true);clock+=8*86400000;await assert.rejects(api.teamGames('CHI'),/unavailable/);
});
test('partial NBA history preserves failed windows; complete refreshes apply corrections and removals',async()=>{
 let clock=start,round=0;const api=createNbaApi({now:()=>clock,teamLogs:async()=>({sport:'NBA',team:'CHI',source:'ESPN',fetchedAt:new Date(clock).toISOString(),games:round===0?[game('1'),game('2',2026)]:[game('1',2027,112)],partial:round===1,checked:round===1?[{season:2027,seasonType:2}]:[{season:2027,seasonType:2},{season:2026,seasonType:2}],failed:round===1?[{season:2026,seasonType:2}]:[]})});
 await api.teamGames('CHI');round=1;clock+=16000;const partial=await api.teamGames('CHI',{refresh:true});assert.equal(partial.data.games.length,2);assert.equal(partial.meta.containsRetainedHistory,true);assert.equal(partial.meta.changes.changed,1);assert.equal(partial.data.games.find(g=>g.id==='2').retainedFromPreviousSnapshot,true);
 round=2;clock+=16000;const complete=await api.teamGames('CHI',{refresh:true});assert.equal(complete.data.games.length,1);assert.equal(complete.meta.changes.removed,1);
});
test('cached NBA schedules drop events that have started without making another request',async()=>{
 let clock=start,calls=0;const api=createNbaApi({now:()=>clock,schedule:async()=>{calls++;return {sport:'NBA',fetchedAt:new Date(clock).toISOString(),events:[{homeTeam:'Chicago Bulls',awayTeam:'Boston Celtics',startsAt:new Date(start+30000).toISOString()}]};}});
 assert.equal((await api.schedule()).data.events.length,1);clock+=35000;assert.equal((await api.schedule()).data.events.length,0);assert.equal(calls,1);
});
test('unavailable NBA schedules fail closed instead of serving an offline fixture',async()=>{
 let clock=start,down=false;const api=createNbaApi({now:()=>clock,schedule:async()=>{if(down)throw Error('down');return {sport:'NBA',fetchedAt:new Date(clock).toISOString(),events:[{homeTeam:'Chicago Bulls',awayTeam:'Boston Celtics',startsAt:new Date(start+86400000).toISOString()}]};}});
 await api.schedule();clock+=61000;down=true;await assert.rejects(api.schedule(),/unavailable/);
});
test('ordinary team history requests recheck their source after five minutes without a forced refresh',async()=>{
 let clock=start,calls=0;const api=createNbaApi({now:()=>clock,teamLogs:async()=>({sport:'NBA',team:'CHI',source:'ESPN fixture',fetchedAt:new Date(clock).toISOString(),games:[game('latest',2027,110+(calls++))]})});
 const old=await api.teamGames('CHI');clock+=4*60000;assert.equal((await api.teamGames('CHI')).data.games[0].scoreFor,110);clock+=61000;const fresh=await api.teamGames('CHI');assert.equal(fresh.data.games[0].scoreFor,111);assert.equal(calls,2);assert.notEqual(fresh.meta.fetchedAt,old.meta.fetchedAt);
});
test('an outer NBA cache cannot extend an older provider snapshot beyond its source freshness window',async()=>{
 let clock=start,calls=0;const api=createNbaApi({now:()=>clock,teamLogs:async()=>({sport:'NBA',team:'CHI',source:'ESPN fixture',fetchedAt:new Date(calls++?clock:start-4*60000).toISOString(),cached:calls===1,games:[game('latest',2027,110+calls)]})});
 await api.teamGames('CHI');clock+=61000;await api.teamGames('CHI');assert.equal(calls,2);
});
