import test from 'node:test';import assert from 'node:assert/strict';
import {createSoccerApi} from '../lib/soccer-api.mjs';
import {createSoccerService} from '../lib/soccer-service.mjs';
import {routeSoccerApi} from '../lib/soccer-http.mjs';
const original=globalThis.fetch;await import('./mock-provider.mjs');const fixtureFetch=globalThis.fetch;globalThis.fetch=original;
function fixture(){let clock=Date.now(),down=false;const api=createSoccerApi({now:()=>clock,fetchImpl:async(...args)=>{if(down)throw Error('Fixture source outage');return fixtureFetch(...args);}});return {api,advance:ms=>clock+=ms,down:()=>down=true,now:()=>clock};}
test('soccer API lists supported competitions, canonical clubs and verified future fixtures with real HT/FT history',async()=>{
 const {api}=fixture();assert.equal(api.leagues().data.length,8);const teams=await api.teams('eng.1');assert.equal(teams.data.teams.length,4);const schedule=await api.schedule('eng.1');assert.equal(schedule.data.matches.length,1);const history=await api.teamGames('eng.1','espn:team:359');assert.equal(history.data.games.length,48);assert.deepEqual(history.data.games[0].halfTime,{home:0,away:0});assert.equal(history.data.games[0].fullTime.home,1);await assert.rejects(api.teamGames('eng.1','espn:game:359'));await assert.rejects(api.teamGames('eng.1','espn:team:999999'));
});
test('soccer routes reject unknown leagues, ambiguous queries and unexpected parameters without upstream work',async()=>{
 const {api}=fixture(),route=p=>routeSoccerApi(new URL('http://localhost/api/v1/soccer'+p),api);
 for(const path of ['/schedule?league=made.up','/schedule?league=eng.1&days=8','/teams?league=eng.1&url=https://example.com','/teams?league=eng.1&league=esp.1','/teams/espn:game:359/games?league=eng.1'])assert.equal((await route(path)).status,400,path);assert.equal((await route('/openapi.json')).body.openapi,'3.1.0');
});
test('soccer outages preserve labeled history but never certify an offline schedule',async()=>{
 const f=fixture();const old=await f.api.teamGames('eng.1','359');await f.api.schedule('eng.1');f.advance(11000);f.down();const cached=await f.api.teamGames('eng.1','359',{refresh:true});assert.equal(cached.meta.stale,true);assert.equal(cached.meta.fetchedAt,old.meta.fetchedAt);await assert.rejects(f.api.schedule('eng.1',{refresh:true}),/unavailable/);
});
test('soccer scan is bounded, produces actual FT/HT research, and binds only fresh exact-event price offers',async()=>{
 const f=fixture(),requests=[];const service=createSoccerService({api:f.api,now:f.now,hasOddsKey:()=>true,providerFetch:async(path)=>{requests.push(path);const url=new URL(path,'https://api.the-odds-api.com');url.searchParams.set('apiKey','test_1234567890123456');return {data:await fixtureFetch(url).then(r=>r.json())};}}),event=(await f.api.schedule('eng.1')).data.matches[0];
 const scan=await service.scan({league:'eng.1',eventId:event.id});assert.equal(scan.reports.length,6);assert.ok(scan.reports.some(r=>r.period==='HT'&&r.evidenceReady));assert.ok(scan.reports.every(r=>!r.eligible));assert.equal(requests.length,0);
 const prices=await service.prices({league:'eng.1',eventId:event.id,books:'custom:polymarket'});assert.equal(requests.length,2);assert.ok(prices.offers.every(q=>q.bookmakerKey==='polymarket'));const under=prices.offers.find(o=>o.side==='under'),priced=await service.scan({league:'eng.1',eventId:event.id,period:'FT',line:2.5,side:'under',offerId:under.offerId,commission:0});assert.equal(priced.reports[0].price.kind,'matched feed quote');assert.equal(priced.reports[0].eligible,true);assert.equal(requests.length,2);
 await assert.rejects(service.scan({league:'eng.1',eventId:event.id,period:'HT',line:1.5,side:'under',offerId:under.offerId,commission:0}),/does not match/);f.advance(21*60000);const expired=await service.scan({league:'eng.1',eventId:event.id,period:'FT',line:2.5,side:'under',offerId:under.offerId,commission:0});assert.equal(expired.reports[0].eligible,false);assert.match(expired.reports[0].reasons.join(' '),/expired/);assert.equal(expired.shortlist.length,0);assert.equal(expired.leaders.length,0);
});
test('a soccer source/profile conflict fails before a provider lookup',async()=>{
 const f=fixture();let calls=0;const service=createSoccerService({api:f.api,hasOddsKey:()=>true,getSettings:async()=>({profiles:[{id:'p',name:'My sites',books:['draftkings'],fees:{}}],activeProfileId:'p'}),providerFetch:async()=>{calls++;}});await assert.rejects(service.prices({league:'eng.1',eventId:'espn:game:9000001',books:'custom:polymarket'}),e=>e.code==='SOURCE_PROFILE_CONFLICT');assert.equal(calls,0);await assert.rejects(service.scan({league:'eng.1',eventIds:Array(7).fill('espn:game:9000001')}));
});

test('invalid soccer model prices, periods, offers and injected histories fail before loading statistics',async()=>{
 let loads=0;const service=createSoccerService({api:{schedule:async()=>{loads++;throw Error('Unexpected stats load');}}}),valid={league:'eng.1',eventId:'espn:game:9000001'};
 for(const extra of [{price:'-110'},{price:0},{commission:-1},{commission:'0'},{period:''},{period:'FT',line:2.25},{line:2.5},{side:'both'},{offerId:0},{homeGames:[]}])await assert.rejects(service.scan({...valid,...extra}),e=>e.code==='INVALID_REQUEST');
 assert.equal(loads,0);
});
function enrichedApi({offlineNative=false,conflict=false}={}){
 return createSoccerApi({fetchImpl:async(input,options)=>{
  const u=new URL(String(input));
  if(u.hostname==='raw.githubusercontent.com'&&u.pathname.includes('/openfootball/')){const year=Number(u.pathname.match(/\/(202\d)(?:-\d\d)?\//)?.[1]),value=await fixtureFetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/teams/359/schedule?season=${year}`).then(r=>r.json());return Response.json({matches:value.events.map(e=>{const c=e.competitions[0].competitors;return {date:e.date.slice(0,10),team1:c.find(x=>x.homeAway==='home').team.displayName,team2:c.find(x=>x.homeAway==='away').team.displayName,score:{ft:[conflict?2:1,0],ht:[0,0]}};})});}
  if(u.hostname==='www.football-data.co.uk')return new Response('fixture source outage',{status:503});
  const response=await fixtureFetch(input,options);if(u.pathname.includes('/soccer/')&&u.pathname.endsWith('/schedule')){if(offlineNative)return new Response('fixture native outage',{status:503});const body=await response.json();for(const e of body.events)for(const c of e.competitions[0].competitors)delete c.linescores;return Response.json(body);}return response;
 }});
}
test('soccer API backfills actual zero HT scores from a matching archive and reports unavailable secondary coverage',async()=>{
 const r=await enrichedApi().teamGames('eng.1','359');assert.equal(r.data.games.length,48);assert.equal(r.data.integrity.halfTimesAdded,48);assert.deepEqual(r.data.games[0].halfTime,{home:0,away:0});assert.match(r.data.games[0].halfTimeSource.source,/openfootball/);assert.equal(r.meta.partial,false);assert.equal(r.data.sourceDetails.filter(s=>s.available).length,2);assert.equal(r.data.sourceDetails.filter(s=>!s.available).length,2);
});
test('soccer API does not publish conflicting source scores as usable historical evidence',async()=>{
 const r=await enrichedApi({conflict:true}).teamGames('eng.1','359');assert.equal(r.data.integrity.conflictingMatches,48);assert.equal(r.data.games.length,0);assert.equal(r.meta.partial,true);
});
test('soccer API fallback records retain day precision and attributed source times without inventing kickoff',async()=>{
 const r=await enrichedApi({offlineNative:true}).teamGames('eng.1','359');assert.equal(r.data.games.length,48);assert.equal(r.data.games[0].datePrecision,'day');assert.match(r.data.games[0].id,/^archive:/);assert.match(r.data.source,/fallback/);assert.ok(Number.isFinite(Date.parse(r.data.games[0].sourceFetchedAt)));assert.deepEqual(r.data.games[0].halfTime,{home:0,away:0});
});
test('soccer directories reject conflicting team IDs and explicitly wrong competitions',async()=>{for(const entry of [{slug:'esp.1',teams:[{team:{id:'1',name:'One'}},{team:{id:'2',name:'Two'}}]},{slug:'eng.1',teams:[{team:{id:'1',name:'One'}},{team:{id:'1',name:'Other club'}},{team:{id:'2',name:'Two'}}]}]){const api=createSoccerApi({fetchImpl:async()=>Response.json({sports:[{leagues:[entry]}]})});await assert.rejects(api.teams('eng.1'));}});
test('older soccer snapshots must pass the current score-validation policy before reuse or offline fallback',async()=>{const disk=new Map(),store={read:async key=>structuredClone(disk.get(key)),save:async(key,entry)=>disk.set(key,structuredClone(entry))};const first=createSoccerApi({store,fetchImpl:fixtureFetch});await first.teamGames('eng.1','359');assert.equal(disk.get('history:eng.1:359').data.sourceValidation,'strict-scores-v2');delete disk.get('history:eng.1:359').data.sourceValidation;const next=createSoccerApi({store,fetchImpl:async()=>{throw Error('Source down');}});await assert.rejects(next.teamGames('eng.1','359'),e=>e.code==='SOURCE_UNAVAILABLE');});
