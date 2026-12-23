import test from 'node:test';import assert from 'node:assert/strict';
import {TEAMS} from '../public/teams.mjs';
import {positionLabel,teamCodeFor,parseGameSummary,tallyGame,buildRankings,fetchJsonWithRetry,createDefenseService,POSITION_BUCKETS,WEAK_COUNT} from '../lib/defense-position.mjs';

const teams=TEAMS.NBA,providerId=code=>String(1000+teams.findIndex(t=>t.code===code));
const index=code=>teams.findIndex(t=>t.code===code);

/* A fake ESPN. Points scored against defense number i by each position are fixed, so every expected ranking is known exactly:
   PG = 10+i, SG = 8+i, SF = 6+i, PF = 4+i, C = 2+i, plus a bench player with no position scoring 3. */
const pointsAgainst=(defense,position)=>({PG:10,SG:8,SF:6,PF:4,C:2}[position]+index(defense));
const statusFinal=()=>({type:{completed:true,state:'post',name:'STATUS_FINAL',description:'Final',shortDetail:'Final'}});
function box(offense,defense,{dnp=true}={}){
  const lines=['PG','SG','SF','PF','C'].map((position,i)=>({athlete:{id:`${index(offense)*100+i+1}`,displayName:`${offense} ${position}`,position:{abbreviation:position}},starter:true,didNotPlay:false,stats:['30',String(pointsAgainst(defense,position))]}));
  lines.push({athlete:{id:`${index(offense)*100+9}`,displayName:`${offense} Bench`},didNotPlay:false,stats:['12','3']});
  if(dnp)lines.push({athlete:{id:`${index(offense)*100+10}`,displayName:`${offense} Inactive`,position:{abbreviation:'PG'}},didNotPlay:true,reason:'COACH\u2019S DECISION',stats:[]});
  return lines;
}
const total=lines=>lines.reduce((sum,line)=>sum+(line.didNotPlay?0:Number(line.stats[1])),0);
function summary({id,date,home,away,tweak=()=>{}}){
  const homeLines=box(home,away),awayLines=box(away,home);
  const payload={header:{id,competitions:[{id,date:date+'T01:00:00Z',status:statusFinal(),competitors:[
    {homeAway:'home',score:String(total(homeLines)),team:{id:providerId(home),displayName:teams[index(home)].name,abbreviation:home}},
    {homeAway:'away',score:String(total(awayLines)),team:{id:providerId(away),displayName:teams[index(away)].name,abbreviation:away}}]}]},
    boxscore:{players:[{team:{id:providerId(home)},statistics:[{keys:['minutes','points'],labels:['MIN','PTS'],athletes:homeLines}]},{team:{id:providerId(away)},statistics:[{keys:['minutes','points'],labels:['MIN','PTS'],athletes:awayLines}]}]}};
  tweak(payload);return payload;
}

test('positions: ESPN labels map to PG SG SF PF C G F, combined labels use the first part, junk is unclassified',()=>{
  assert.deepEqual(['PG','sg',' SF ','PF','C','G','F','G-F','F-C','C/F'].map(positionLabel),['PG','SG','SF','PF','C','G','F','G','F','C']);
  for(const bad of [null,undefined,'','X','GUARD','123','PGG','G-X-Y','PG PG'])assert.equal(positionLabel(bad),null,String(bad));
});

test('teams are recognised by name first, then by ESPN abbreviation, never guessed',()=>{
  assert.equal(teamCodeFor({displayName:'Boston Celtics'}),'BOS');
  assert.equal(teamCodeFor({displayName:'LA Clippers'}),'LAC');assert.equal(teamCodeFor({displayName:'Los Angeles Clippers'}),'LAC');
  assert.equal(teamCodeFor({displayName:'Utah Jazz',abbreviation:'UTAH'}),'UTA');
  for(const [abbreviation,code] of [['NY','NYK'],['GS','GSW'],['SA','SAS'],['NO','NOP'],['WSH','WAS']])assert.equal(teamCodeFor({abbreviation}),code);
  assert.equal(teamCodeFor({displayName:'Seattle SuperSonics',abbreviation:'SEA'}),null);assert.equal(teamCodeFor(null),null);
});

test('a final box score is reduced to listed positions, minutes and points; inactive players are ignored',()=>{
  const game=parseGameSummary(summary({id:'401',date:'2026-12-01',home:'BOS',away:'NYK'}),{id:'401'});
  assert.equal(game.date,'2026-12-01');assert.deepEqual(Object.keys(game.teams).sort(),['BOS','NYK']);
  assert.equal(game.teams.BOS.home,true);assert.equal(game.teams.NYK.home,false);
  const bos=game.teams.BOS.players;assert.equal(bos.length,6,'five starters and one bench player; the inactive player is dropped');
  assert.deepEqual(bos.map(p=>p.position),['PG','SG','SF','PF','C',null]);
  assert.equal(game.teams.BOS.score,bos.reduce((n,p)=>n+p.points,0));
});

test('games are rejected when they are not final, mismatched, unverifiable or do not add up',()=>{
  const parse=(tweak,id='401')=>()=>parseGameSummary(summary({id,date:'2026-12-01',home:'BOS',away:'NYK',tweak}),{id});
  assert.doesNotThrow(parse(()=>{}));
  assert.throws(()=>parseGameSummary(summary({id:'401',date:'2026-12-01',home:'BOS',away:'NYK'}),{id:'999'}),/identity/);
  assert.throws(parse(p=>{p.header.competitions[0].status.type.completed=false;}),/not a completed/);
  assert.throws(parse(p=>{p.header.competitions[0].status.type.state='in';}),/not a completed/);
  assert.throws(parse(p=>{p.header.competitions[0].status.type.description='Postponed';}),/not a completed/);
  assert.throws(parse(p=>{p.header.competitions[0].competitors[0].score='999';}),/do not match the final score/);
  assert.throws(parse(p=>{delete p.header.competitions[0].competitors[1].score;}),/final score .* could not be verified/);
  assert.throws(parse(p=>{p.header.competitions[0].competitors[0].team.displayName='Seattle SuperSonics';p.header.competitions[0].competitors[0].team.abbreviation='SEA';}),/could not be verified/);
  assert.throws(parse(p=>{p.header.competitions[0].competitors[1].team={...p.header.competitions[0].competitors[0].team,id:'5'};}),/same team/);
  assert.throws(parse(p=>{p.boxscore.players.pop();}),/box score is missing/i);
  assert.throws(parse(p=>{p.boxscore.players[0].team.id='42';}),/does not match/);
  assert.throws(parse(p=>{p.boxscore.players[0].statistics[0].keys=['minutes','rebounds'];p.boxscore.players[0].statistics[0].labels=['MIN','REB'];}),/no points or minutes/);
  assert.throws(parse(p=>{p.boxscore.players[0].statistics[0].athletes.push({...p.boxscore.players[0].statistics[0].athletes[0]});}),/twice/);
  assert.throws(parse(p=>{p.boxscore.players[0].statistics[0].athletes.splice(0,2);}),/do not match|do not add up/);
  assert.throws(parse(p=>{p.boxscore.players[0].statistics[0].athletes.length=2;const c=p.header.competitions[0].competitors[0];c.score=String(total(p.boxscore.players[0].statistics[0].athletes));}),/match the final score/,'fewer than five players is not a real box score');
  assert.throws(()=>parseGameSummary(null,{id:'1'}),/identity/);
});

test('column lookup works from keys, names or labels, and minutes may be a clock',()=>{
  const viaLabels=summary({id:'402',date:'2026-12-01',home:'BOS',away:'NYK',tweak:p=>{for(const t of p.boxscore.players){delete t.statistics[0].keys;t.statistics[0].labels=['MIN','PTS'];for(const a of t.statistics[0].athletes)if(a.stats[0]==='30')a.stats[0]='30:15';}}});
  const game=parseGameSummary(viaLabels,{id:'402'});assert.ok(Math.abs(game.teams.BOS.players[0].minutes-30.25)<1e-9);
});

test('each game yields two records: what each defense allowed to the other side, by listed position',()=>{
  const game=parseGameSummary(summary({id:'401',date:'2026-12-01',home:'BOS',away:'NYK'}),{id:'401'});
  const records=tallyGame(game),vsBos=records.find(r=>r.defense==='BOS');
  assert.equal(records.length,2);assert.equal(vsBos.offense,'NYK');
  assert.deepEqual(vsBos.allowed,{PG:10+index('BOS'),SG:8+index('BOS'),SF:6+index('BOS'),PF:4+index('BOS'),C:2+index('BOS'),G:0,F:0,'?':3});
});


/** Circle-method round robin: in every round all 30 teams play exactly once, so each team has one game per round. */
function schedule(rounds,{skip=()=>false}={}){
  const list=teams.map((_,i)=>i),games=[];let n=0;
  for(let round=0;round<rounds;round++){
    for(let i=0;i<15;i++){
      const a=teams[list[i]].code,b=teams[list[29-i]].code,[home,away]=(round+i)%2?[a,b]:[b,a];
      n++;if(skip({home,away,round}))continue;
      games.push({id:String(4000+n),date:`2026-12-${String(1+round).padStart(2,'0')}`,home,away,round});
    }
    list.splice(1,0,list.pop());
  }
  return games;
}
const TOP=teams.at(-1).code; // highest index allows the most points to every position
function league({games=12,sparse=[]}={}){
  return schedule(games,{skip:({home,away,round})=>round>=3&&(sparse.includes(home)||sparse.includes(away))})
    .flatMap(game=>tallyGame(parseGameSummary(summary({id:game.id,date:game.date,home:game.home,away:game.away}),{id:game.id})));
}

test('rankings order teams by points allowed: rank 1 is the weakest defense and the top ten are flagged weak',()=>{
  const records=league(),result=buildRankings(records);
  assert.deepEqual(POSITION_BUCKETS,['PG','SG','SF','PF','C','G','F']);
  const pg=result.buckets.PG;assert.equal(pg.length,30);
  assert.deepEqual(pg.map(r=>r.team),[...teams].sort((a,b)=>index(b.code)-index(a.code)).map(t=>t.code),'highest defense index allows the most');
  assert.ok(pg.every((row,i)=>row.rank===i+1));assert.ok(pg.every(row=>row.games===12));
  assert.equal(pg.filter(r=>r.weak).length,WEAK_COUNT);assert.ok(pg.slice(0,WEAK_COUNT).every(r=>r.weak)&&pg.slice(WEAK_COUNT).every(r=>!r.weak));
  assert.equal(pg[0].team,TOP);assert.equal(pg[0].allowed,10+index(TOP));assert.equal(result.buckets.SG[0].allowed,8+index(TOP));
  assert.equal(result.buckets.G[0].allowed,(10+index(TOP))+(8+index(TOP)),'G is point guards plus shooting guards');
  assert.equal(result.buckets.F[0].allowed,(6+index(TOP))+(4+index(TOP)),'F is small forwards plus power forwards');
  assert.equal(result.buckets.C[0].allowed,2+index(TOP));
  assert.equal(result.coverage.teamsRanked,30);assert.equal(result.coverage.games,12*15);
  let classified=0,all=0;for(const record of records)for(const [label,points] of Object.entries(record.allowed)){all+=points;if(label!=='?')classified+=points;}
  assert.ok(Math.abs(result.coverage.classifiedShare-classified/all)<1e-12,'share of points that had a listed position');
  assert.ok(result.coverage.classifiedShare<1&&result.coverage.classifiedShare>0.9);
});

test('only each team\u2019s latest games count, teams with too few games are left out, and nobody is flagged weak on a thin league',()=>{
  const records=league({games:12});
  const windowed=buildRankings(records,{windowGames:5,minGames:5}).buckets.PG.find(r=>r.team==='BOS');assert.equal(windowed.games,5);
  assert.equal(windowed.allowed,10+index('BOS'));
  const few=buildRankings(league({games:12,sparse:['ATL','BOS']}),{windowGames:20,minGames:8});
  assert.equal(few.buckets.PG.length,28);assert.equal(few.buckets.PG.some(r=>['ATL','BOS'].includes(r.team)),false);assert.equal(few.coverage.teamsSeen,30);assert.equal(few.coverage.teamsRanked,28);
  const thin=buildRankings(records.filter(r=>index(r.defense)<12),{});
  assert.equal(thin.buckets.PG.some(r=>r.weak),false,'a bottom ten needs at least twenty ranked teams');
  assert.deepEqual(buildRankings([]).buckets.PG,[]);assert.equal(buildRankings([]).coverage.classifiedShare,null);
  assert.equal(buildRankings([{id:'1',date:'2026-12-01',defense:'XXX',offense:'BOS',allowed:{PG:10}}]).coverage.teamsSeen,0,'unknown teams are ignored');
});

test('later games replace earlier ones when the window is full',()=>{
  const old=tallyGame(parseGameSummary(summary({id:'1',date:'2026-11-01',home:'BOS',away:'NYK'}),{id:'1'})).filter(r=>r.defense==='BOS'),
    fresh=tallyGame(parseGameSummary(summary({id:'2',date:'2026-12-01',home:'BOS',away:'NYK'}),{id:'2'})).filter(r=>r.defense==='BOS');
  fresh[0].allowed.PG=99;
  const ranked=buildRankings([...old,...fresh],{windowGames:1,minGames:1});
  assert.equal(ranked.buckets.PG.find(r=>r.team==='BOS').allowed,99);
});

test('JSON requests retry rate limits and server errors, honour Retry-After, and give up on other failures',async()=>{
  const waits=[];const wait=async ms=>{waits.push(ms);};
  const reply=(status,body,headers={})=>({ok:status>=200&&status<300,status,headers:{get:name=>headers[name.toLowerCase()]??null},json:async()=>{if(body===undefined)throw Error('bad json');return body;}});
  let calls=0;
  const flaky=async()=>{calls++;return calls===1?reply(429,{},{'retry-after':'2'}):calls===2?reply(503,{}):reply(200,{ok:true});};
  assert.deepEqual(await fetchJsonWithRetry('https://x',{fetchImpl:flaky,wait}),{ok:true});assert.deepEqual(waits,[2000,800]);
  calls=0;await assert.rejects(()=>fetchJsonWithRetry('https://x',{fetchImpl:async()=>{calls++;return reply(404,{});},wait}),/HTTP 404/);assert.equal(calls,1,'404 is not retried');
  calls=0;await assert.rejects(()=>fetchJsonWithRetry('https://x',{fetchImpl:async()=>{calls++;return reply(500,{});},wait}),/HTTP 500/);assert.equal(calls,3,'three attempts in total');
  calls=0;await assert.rejects(()=>fetchJsonWithRetry('https://x',{fetchImpl:async()=>{calls++;return reply(200,undefined);},wait}),/bad json/);assert.equal(calls,3,'a truncated or garbled body is usually a passing glitch, so it is retried');
  calls=0;await assert.rejects(()=>fetchJsonWithRetry('https://x',{fetchImpl:async()=>{calls++;return reply(200,'text');},wait}),/invalid data/);assert.equal(calls,1);
  calls=0;assert.deepEqual(await fetchJsonWithRetry('https://x',{fetchImpl:async()=>{calls++;if(calls<3)throw Error('socket hang up');return reply(200,{a:1});},wait}),{a:1});assert.equal(calls,3,'network errors are retried');
  waits.length=0;calls=0;await fetchJsonWithRetry('https://x',{fetchImpl:async()=>{calls++;return calls===1?reply(429,{},{'retry-after':'600'}):reply(200,{});},wait});assert.deepEqual(waits,[5000],'waits are capped at five seconds');
});

/* ---- the whole service against the fake ESPN ---- */
function fakeEspn({failGame=null,badGame=null,missingTeam=null,rounds=12}={}){
  const events=schedule(rounds);
  const log=[];
  const reply=body=>({ok:true,status:200,headers:{get:()=>null},json:async()=>body});
  const fetchImpl=async url=>{
    const u=new URL(url);log.push(u.pathname+u.search);
    if(u.pathname.endsWith('/teams'))return reply({sports:[{leagues:[{teams:teams.map(t=>({team:{id:providerId(t.code),displayName:t.name,abbreviation:t.code}}))}]}]});
    const schedule=/\/teams\/(\d+)\/schedule$/.exec(u.pathname);
    if(schedule){
      const code=teams.find(t=>providerId(t.code)===schedule[1]).code;
      if(code===missingTeam)return {ok:false,status:500,headers:{get:()=>null},json:async()=>({})};
      const mine=events.filter(e=>e.home===code||e.away===code).sort((a,b)=>b.date.localeCompare(a.date));
      return reply({team:{id:providerId(code)},season:{year:2027},events:mine.map(e=>({id:e.id,date:e.date+'T01:00:00Z',seasonType:{type:2},competitions:[{date:e.date+'T01:00:00Z',status:statusFinal(),neutralSite:false,
        competitors:[e.home,e.away].map((c,k)=>({homeAway:k?'away':'home',team:{id:providerId(c),displayName:teams[index(c)].name},score:{value:100}}))}]}))});
    }
    if(u.pathname.endsWith('/summary')){
      const id=u.searchParams.get('event'),game=events.find(e=>e.id===id);
      if(id===failGame)return {ok:false,status:500,headers:{get:()=>null},json:async()=>({})};
      return reply(summary({id,date:game.date,home:game.home,away:game.away,tweak:id===badGame?p=>{p.header.competitions[0].competitors[0].score='1';}:()=>{}}));
    }
    throw Error('unexpected URL '+url);
  };
  return {fetchImpl,log,events};
}
const memoryStore=()=>{const map=new Map();return {map,read:async key=>map.get(key)?structuredClone(map.get(key)):null,save:async(key,entry)=>{map.set(key,structuredClone(entry));}};};
const NOW=Date.parse('2027-01-15T12:00:00Z');

test('the service builds rankings in the background, caches game tallies, and only downloads new games later',async()=>{
  const espn=fakeEspn(),store=memoryStore();let clock=NOW;
  const service=createDefenseService({store,fetchImpl:espn.fetchImpl,now:()=>clock,wait:async()=>{},concurrency:3});
  const first=await service.get();assert.equal(first.status,'building','answers immediately instead of making the page wait');
  await service.idle();
  const ready=await service.get();
  assert.equal(ready.status,'ready');assert.equal(ready.season,2027);assert.equal(ready.error,null);assert.equal(ready.warning,null);
  assert.equal(ready.buckets.PG.length,30);assert.equal(ready.buckets.PG[0].team,TOP);assert.equal(ready.buckets.PG[0].rank,1);assert.equal(ready.buckets.PG.filter(r=>r.weak).length,10);
  const summaries=espn.log.filter(line=>line.includes('/summary')).length;assert.equal(summaries,espn.events.length,'one summary per game, shared by both teams');
  assert.ok(store.map.has('dvp:NBA'),'tallies are saved');
  // A fresh process with the same store answers from disk straight away and does not download anything.
  const before=espn.log.length;
  const again=createDefenseService({store,fetchImpl:espn.fetchImpl,now:()=>clock,wait:async()=>{}});
  const cached=await again.get();assert.equal(cached.status,'ready');assert.equal(espn.log.length,before,'a fresh cache needs no downloads');
  // Six hours later the data is stale: a refresh starts, but the stored games are reused (only the schedules are re-read).
  clock+=7*3600*1000;
  const stale=await again.get();assert.equal(stale.status,'building','a refresh is running');assert.equal(stale.buckets.PG.length,30,'but the older rankings stay visible meanwhile');await again.idle();
  assert.equal(espn.log.filter(line=>line.includes('/summary')).length,summaries,'no game is downloaded twice');
});

test('bad games are skipped and remembered; a failed game is retried next time; missing teams are reported',async()=>{
  const espn=fakeEspn({failGame:'4003',badGame:'4005'}),store=memoryStore();let clock=NOW;
  const service=createDefenseService({store,fetchImpl:espn.fetchImpl,now:()=>clock,wait:async()=>{}});
  await service.get();await service.idle();
  const result=await service.get();
  assert.equal(result.status,'ready');assert.match(result.warning,/2 game box scores were unavailable or failed validation/);
  const saved=store.map.get('dvp:NBA');assert.ok(saved.rejected['4005'],'a box score that does not add up is rejected for good');assert.equal(saved.rejected['4003'],undefined,'a download failure is not remembered');assert.equal(saved.games['4003'],undefined);
  clock+=7*3600*1000;const before=espn.log.filter(l=>l.includes('event=4005')).length,failedBefore=espn.log.filter(l=>l.includes('event=4003')).length;
  await service.get();await service.idle();
  assert.equal(espn.log.filter(l=>l.includes('event=4005')).length,before,'rejected games are never downloaded again');
  assert.ok(espn.log.filter(l=>l.includes('event=4003')).length>failedBefore,'failed downloads are retried');
});

test('a team whose schedule cannot be read does not stop the rest, and total failure is reported without inventing data',async()=>{
  const partial=fakeEspn({missingTeam:'BOS'}),service=createDefenseService({store:memoryStore(),fetchImpl:partial.fetchImpl,now:()=>NOW,wait:async()=>{}});
  await service.get();await service.idle();const result=await service.get();
  assert.equal(result.status,'ready');assert.match(result.warning,/1 team schedule could not be loaded/);
  const dead=createDefenseService({store:memoryStore(),fetchImpl:async()=>{throw Error('offline');},now:()=>NOW,wait:async()=>{}});
  assert.equal((await dead.get()).status,'building');await dead.idle();
  const failed=await dead.get();assert.equal(failed.status,'error');assert.match(failed.error,/offline/);assert.deepEqual(failed.buckets,{});
});

test('a refresh request cannot trigger downloads more often than every ten minutes',async()=>{
  const espn=fakeEspn(),store=memoryStore();let clock=NOW;
  const service=createDefenseService({store,fetchImpl:espn.fetchImpl,now:()=>clock,wait:async()=>{}});
  await service.get();await service.idle();
  const calls=espn.log.length;
  clock+=60*1000;await service.get({refresh:true});await service.idle();assert.equal(espn.log.length,calls,'refresh within ten minutes is ignored');
  clock+=11*60*1000;await service.get({refresh:true});await service.idle();assert.ok(espn.log.length>calls,'a later refresh re-reads the schedules');
});
