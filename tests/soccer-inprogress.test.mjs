import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoccerApi,SOCCER_CACHE_KEY_PATTERN} from '../lib/soccer-api.mjs';
import {createSoccerService} from '../lib/soccer-service.mjs';
import {createSoccerMarketService} from '../lib/soccer-market-service.mjs';
import {soccerListingWindow,soccerResearchable,soccerGoalOutcome} from '../public/soccer-fixtures.mjs';
import {parseSoccerSaved} from '../public/soccer-model.mjs';
import {routeSoccerApi} from '../lib/soccer-http.mjs';
const now=Date.parse('2026-11-04T00:30:00Z'),start='2026-11-03T23:45:00Z',home={id:'espn:team:1',name:'Home'},away={id:'espn:team:2',name:'Away'};
const event={id:'espn:game:9',league:'eng.1',season:2026,startsAt:start,home,away,status:'in_progress',observedScore:{home:0,away:0}};
function fixture({status='in_progress'}={}){
 let calls=0;const scheduleOptions=[],priceCalls=[],games=Array.from({length:36},(_,i)=>({id:'espn:game:'+String(100+i),league:'eng.1',season:2026,startsAt:new Date(Date.parse(start)-(i+1)*3*86400000).toISOString(),home:i%2?away:home,away:i%2?home:away,status:'final',regulationOnly:true,fullTime:{home:1,away:0},halfTime:{home:0,away:0},teamStats:{home:{shots:12,shotsOnTarget:4},away:{shots:8,shotsOnTarget:2}}}));
 const actual={...event,status},api={schedule:async(_,options)=>{scheduleOptions.push(options);return {data:{matches:[actual]},meta:{source:'Verified fixture'}};},teamGames:async()=>({data:{games:[...games,{...actual,status:'final',fullTime:{home:9,away:9},halfTime:{home:5,away:5}}]},meta:{source:'Recorded games',fetchedAt:new Date(now).toISOString()}})},providerFetch=async(path,key,ttl,force)=>{
  priceCalls.push({path,force});
  if(path.endsWith('/events'))return {data:[{id:'playingodds1234',home_team:'Home',away_team:'Away',commence_time:start}]};
  calls++;return {data:{id:'playingodds1234',sport_key:'soccer_epl',home_team:'Home',away_team:'Away',commence_time:start,bookmakers:[{key:'polymarket',title:'Polymarket',last_update:new Date(now-calls*1000).toISOString(),markets:[{key:'totals',outcomes:[{name:'Over',point:calls===1?2.5:3.5,price:-110},{name:'Under',point:calls===1?2.5:3.5,price:-105}]}]}]}};
 };
 return {api,service:createSoccerService({api,providerFetch,hasOddsKey:()=>true,now:()=>now}),market:createSoccerMarketService({api,now:()=>now}),scheduleOptions,priceCalls};
}
test('only explicitly requested, verified in-progress fixtures are researchable, including across UTC midnight',()=>{
 const finished={...event,id:'espn:game:10',status:'final'},unknown={...event,id:'espn:game:11',status:'awaiting_update'},old={...event,id:'espn:game:12',startsAt:new Date(now-25*3600000).toISOString()};
 assert.deepEqual(soccerResearchable([event],{now}),[]);assert.deepEqual(soccerResearchable([event,finished,unknown,old],{includeInProgress:true,now}),[event]);
 assert.equal(soccerListingWindow([event],{now,includeToday:true,timeZone:'UTC'}).length,0);
 assert.equal(soccerListingWindow([event],{now,includeInProgress:true,timeZone:'UTC'}).length,1);
 assert.equal(SOCCER_CACHE_KEY_PATTERN.test('schedule:eng.1:7:future:inplay'),true);
});
test('soccer goal scans ignore playing progress only with opt-in and never train on the active game',async()=>{
 const f=fixture();await assert.rejects(f.service.scan({league:'eng.1',eventId:event.id}),e=>e.code==='EVENT_UNAVAILABLE');
 const result=await f.service.scan({league:'eng.1',eventId:event.id,includeInProgress:true});assert.equal(result.reports.length,6);assert.equal(result.shortlist.length,0);assert.equal(result.leaders.length,0);
 for(const r of result.reports){assert.equal(r.researchOnly,true);assert.equal(r.eligible,false);assert.equal(r.estimateAvailable,true);assert.equal(r.generatedAt,new Date(now).toISOString());assert.ok(Date.parse(r.modelAsOf)<Date.parse(start));assert.ok(r.evidence.every(g=>g.id!==event.id&&Date.parse(g.startsAt)<Date.parse(start)));assert.match(r.reasons.join(' '),/remaining time/);assert.equal(parseSoccerSaved(JSON.stringify([r])).length,1);assert.equal(soccerGoalOutcome(r,{...event,status:'final',fullTime:{home:1,away:0}}),null);}
});
test('in-progress quote refresh reaches the provider, preserves quote times and returns newly posted thresholds',async()=>{
 const f=fixture();await assert.rejects(f.service.prices({league:'eng.1',eventId:event.id}),e=>e.code==='EVENT_UNAVAILABLE');assert.equal(f.priceCalls.length,0);
 const first=await f.service.prices({league:'eng.1',eventId:event.id,books:'custom:polymarket',includeInProgress:true,refresh:true});
 const second=await f.service.prices({league:'eng.1',eventId:event.id,books:'custom:polymarket',includeInProgress:true,refresh:true});
 assert.equal(first.researchOnly,true);assert.equal(first.offers[0].line,2.5);assert.equal(second.offers[0].line,3.5);assert.ok(f.priceCalls.every(c=>c.force===true));assert.equal(second.offers[0].updatedAt,new Date(now-2000).toISOString());
 const offer=second.offers.find(q=>q.side==='under'),r=(await f.service.scan({league:'eng.1',eventId:event.id,includeInProgress:true,period:'FT',line:3.5,side:'under',offerId:offer.offerId,commission:0})).reports[0];assert.equal(r.line,3.5);assert.equal(r.quote.updatedAt,offer.updatedAt);assert.equal(r.eligible,false);assert.equal(r.researchOnly,true);
});
test('completed, postponed and unknown-status games remain unavailable even with opt-in',async()=>{
 for(const status of ['final','postponed','awaiting_update']){
  const f=fixture({status});await assert.rejects(f.service.scan({league:'eng.1',eventId:event.id,includeInProgress:true}),e=>e.code==='EVENT_UNAVAILABLE');
  await assert.rejects(f.service.prices({league:'eng.1',eventId:event.id,includeInProgress:true,refresh:true}),e=>e.code==='EVENT_UNAVAILABLE');assert.equal(f.priceCalls.length,0);
 }
});
test('winner and team-shot research can opt into started fixtures while retaining the pre-kickoff history boundary',async()=>{
 const f=fixture();for(const input of [{market:'result'},{market:'team-shots',teamId:home.id,stat:'shots',line:10.5,side:'under'}]){
  await assert.rejects(f.market.scan({league:'eng.1',eventId:event.id,...input}),e=>e.code==='EVENT_UNAVAILABLE');
  const r=await f.market.scan({league:'eng.1',eventId:event.id,includeInProgress:true,...input});assert.equal(r.researchOnly,true);assert.equal(r.generatedAt,new Date(now).toISOString());assert.equal(r.eligible,false);assert.ok(Date.parse(r.modelAsOf)<Date.parse(start));assert.ok(r.evidence.every(g=>g.id!==event.id));
 }
});
test('in-progress flags reject coercion before upstream requests and malformed live snapshots are not restored',async()=>{
 const f=fixture();for(const includeInProgress of ['1',1,null]){await assert.rejects(f.service.scan({league:'eng.1',eventId:event.id,includeInProgress}),e=>e.code==='INVALID_REQUEST');await assert.rejects(f.market.scan({league:'eng.1',eventId:event.id,market:'result',includeInProgress}),e=>e.code==='INVALID_REQUEST');await assert.rejects(f.service.prices({league:'eng.1',eventId:event.id,includeInProgress}),e=>e.code==='INVALID_REQUEST');}assert.equal(f.scheduleOptions.length,0);
 const report=(await f.service.scan({league:'eng.1',eventId:event.id,includeInProgress:true})).reports[0];
 for(const change of [{researchOnly:'yes'},{modelAsOf:new Date(now).toISOString()},{generatedAt:new Date(Date.parse(start)-1000).toISOString()}])assert.equal(parseSoccerSaved(JSON.stringify([{...report,...change}])).length,0);
});
test('the real soccer schedule endpoint keeps prior-day in-progress events separate from default future-only schedules',async()=>{
 const raw={id:'9',date:start,league:{slug:'eng.1'},status:{type:{state:'in',completed:false,name:'STATUS_IN_PROGRESS'}},competitions:[{competitors:[{homeAway:'home',team:{id:'1',displayName:'Home'},score:'0'},{homeAway:'away',team:{id:'2',displayName:'Away'},score:'0'}]}]},api=createSoccerApi({now:()=>now,fetchImpl:async input=>{const u=new URL(input);return Response.json(u.pathname.endsWith('/teams')?{sports:[{leagues:[{teams:[{team:{id:'1',displayName:'Home'}},{team:{id:'2',displayName:'Away'}}]}]}]}:{events:u.searchParams.get('dates')==='20261103'?[raw]:[]});}});
 assert.equal((await api.schedule('eng.1')).data.matches.length,0);assert.equal((await api.schedule('eng.1',{includeInProgress:true})).data.matches[0].status,'in_progress');
 for(const value of ['yes','1&includeInProgress=0'])assert.equal((await routeSoccerApi(new URL('http://localhost/api/v1/soccer/schedule?league=eng.1&includeInProgress='+value),api)).status,400);
});
