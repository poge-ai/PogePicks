import test from 'node:test';
import assert from 'node:assert/strict';
import {createGeneratorService} from '../lib/nba-generator-service.mjs';
import {readPlayerReports,savePlayerReport,playerReportView} from '../public/player-reports.mjs';
const now=Date.parse('2026-10-29T18:00:00Z'),startsAt='2026-10-28T23:30:00Z';
function fixture(league='NBA',override={}){
 const config={NBA:['Chicago Bulls','Boston Celtics','CHI','points','player_points'],NFL:['Chicago Bears','Green Bay Packers','CHI','pass_yds','player_pass_yds'],MLB:['Chicago Cubs','Boston Red Sox','CHC','hits','batter_hits'],NHL:['Chicago Blackhawks','Boston Bruins','CHI','shots_on_goal','player_shots_on_goal']}[league],
 [homeTeam,awayTeam,team,stat,market]=config,event={id:'playingevent123',homeTeam,awayTeam,startsAt,...override.event},idField=league==='NFL'?'footballApiId':league.toLowerCase()+'ApiId';let calls=0;const priceRequests=[];
 const records=Array.from({length:80},(_,i)=>({id:'espn:game:'+i,date:new Date(Date.parse(startsAt)-(80-i)*86400000).toISOString().slice(0,10),stats:{[stat]:i%5?30:0},minutes:30}));
 const api={roster:async code=>({data:{players:[{[idField]:code===team?'espn:1':'espn:2',name:code===team?'Home Player':'Away Player'}]},meta:{}}),playerGames:async()=>({data:{gameRecords:[...records,{id:'active',date:'2026-10-28',stats:{[stat]:999}},{id:'after',date:'2026-10-29',stats:{[stat]:999}}]},meta:{source:'Fixture history',fetchedAt:new Date(now).toISOString()}})};
 const service=createGeneratorService({league,nbaApi:api,getSchedule:async options=>{assert.equal(options.includeStarted,true);return {events:[{...event,status:'In progress',...override.official}]};},hasOddsKey:()=>true,now:()=>now,getPrices:async options=>{priceRequests.push(options);calls++;return {event,outcomes:['over','under'].map(side=>({sport:league,eventId:event.id,market,participant:'Home Player',side,point:override.dynamicPrices&&calls>1?26.5:25.5,price:-110,bookmakerKey:'book1',bookmaker:'Book',settlement:market+':provider-default',pairKey:'line',expectedCount:2,updatedAt:new Date(now-40*60000).toISOString()}))};}});
 return {service,input:{mode:'live',eventId:event.id,market,fallbackCommission:0},priceRequests,get calls(){return calls;}};
}
for(const league of ['NBA','NFL','MLB','NHL'])test(`${league} offers full-game research during play without active-game leakage or live-price qualification`,async()=>{
 const f=fixture(league),r=await f.service.scan(f.input);assert.equal(f.calls,1);assert.equal(r.researchOnly,true);assert.equal(r.shortlist.length,0);assert.ok(r.leaders.length>0);assert.equal(r.modelAsOf,startsAt);assert.ok(r.candidates.length>0);
 for(const c of r.candidates){assert.equal(c.eligible,false);assert.equal(c.model.availableGames,80);assert.ok(c.model.evidence.every(g=>g.date<'2026-10-28'));assert.ok(c.reasons.some(reason=>/Game started/.test(reason)));}
 assert.match(r.outcome.message,/without|do not use/);assert.match(r.warnings.join(' '),/retained for historical research/);
});
for(const league of ['NBA','NFL','MLB','NHL'])test(`${league} explicit refresh requests newly posted thresholds while retaining pre-kickoff historical research`,async()=>{
 const f=fixture(league,{dynamicPrices:true}),first=await f.service.scan(f.input),next=await f.service.scan({...f.input,refresh:true});
 assert.equal(first.candidates[0].line,25.5);assert.equal(next.candidates[0].line,26.5);assert.equal(f.priceRequests[1].refresh,true);assert.equal(next.modelAsOf,startsAt);assert.equal(next.researchOnly,true);assert.equal(next.shortlist.length,0);assert.ok(next.candidates.every(c=>!c.eligible&&c.model.evidence.every(g=>g.date<'2026-10-28')));
});
test('verified kickoff controls classification even when the price feed has a later start',async()=>{
 const officialStart=new Date(now-10*60000).toISOString(),f=fixture('NBA',{event:{startsAt:new Date(now+10*60000).toISOString()},official:{startsAt:officialStart}}),r=await f.service.scan(f.input);assert.equal(r.event.startsAt,officialStart);assert.equal(r.researchOnly,true);assert.equal(r.shortlist.length,0);
});
test('a completed game cannot be requested as a new started-game scan',async()=>{
 const f=fixture('NBA',{official:{status:'Final'}});await assert.rejects(f.service.scan(f.input),e=>e.code==='EVENT_UNVERIFIED');
});
const storage=()=>{const data=new Map();return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};};
test('saved player picks survive reload, keep timestamps and remain inspectable after kickoff',async()=>{
 const f=fixture(),r=await f.service.scan(f.input),disk=storage();assert.equal(savePlayerReport(disk,r),true);
 const saved=readPlayerReports(disk)[0],view=playerReportView(saved,now+3600000);assert.deepEqual(saved,r);assert.equal(view.candidates.length,r.candidates.length);assert.equal(view.shortlist.length,0);assert.ok(view.leaders.length);assert.equal(view.generatedAt,r.generatedAt);assert.equal(view.candidates[0].quote.updatedAt,r.candidates[0].quote.updatedAt);assert.equal(view.candidates[0].model.probability,r.candidates[0].model.probability);
 const pregame={...r,researchOnly:false,event:{...r.event,startsAt:new Date(now+60000).toISOString()},candidates:r.candidates.map(c=>({...c,eligible:true,quote:{...c.quote,startsAt:new Date(now+60000).toISOString(),updatedAt:new Date(now).toISOString()}}))};pregame.shortlist=pregame.candidates.slice(0,1);
 const during=playerReportView(pregame,now+120000);assert.equal(during.shortlist.length,0);assert.ok(during.candidates.every(c=>!c.eligible));assert.ok(during.leaders.length);assert.equal(pregame.shortlist.length,1);
});
test('report storage tolerates corruption, disabled storage and quota failures without losing existing reports',async()=>{
 const f=fixture(),r=await f.service.scan(f.input),disk=storage();savePlayerReport(disk,r);
 for(let i=0;i<12;i++)savePlayerReport(disk,{...r,event:{...r.event,id:'game'+i}});assert.equal(readPlayerReports(disk).length,8);
 assert.deepEqual(readPlayerReports({getItem:()=>'{bad json'}),[]);assert.deepEqual(readPlayerReports({getItem:()=>'{"not":"list"}'}),[]);
 assert.equal(savePlayerReport({getItem:()=>null,setItem:()=>{throw Error('quota');}},r),false);
 const before=readPlayerReports(disk);assert.equal(savePlayerReport(disk,{...r,padding:'x'.repeat(2_000_001)}),false);assert.deepEqual(readPlayerReports(disk),before);
});
test('large scans retain all player picks as explicitly labeled summary snapshots',async()=>{
 const f=fixture(),r=await f.service.scan(f.input),disk=storage();
 for(const c of r.candidates)c.model.evidence.push({id:'large-evidence',note:'x'.repeat(2_000_001)});
 assert.equal(savePlayerReport(disk,r),true);const saved=readPlayerReports(disk)[0];assert.equal(saved.candidates.length,r.candidates.length);assert.equal(saved.candidates[0].model.probability,r.candidates[0].model.probability);assert.deepEqual(saved.candidates[0].model.chart,r.candidates[0].model.chart);assert.match(saved.snapshotDetails,/Summary snapshot/);assert.equal(saved.candidates[0].model.evidence,undefined);assert.equal(saved.candidates[0].model.validation.predictions,undefined);
});
test('saved manual targets preserve different lines, opponents and prices while identical scenarios refresh in place',async()=>{
 const f=fixture(),r=await f.service.scan(f.input),disk=storage(),make=(line=25.5,opponent='BOS',price=-110)=>({...r,mode:'manual',event:{...r.event,id:'manual-player'},candidates:[{...r.candidates[0],line,player:{...r.candidates[0].player,opponent},quote:{...r.candidates[0].quote,price}}]});
 for(const report of [make(),make(30.5),make(25.5,'NYK'),make(25.5,'BOS',120)])assert.equal(savePlayerReport(disk,report),true);
 assert.equal(readPlayerReports(disk).length,4);
 savePlayerReport(disk,{...make(),generatedAt:new Date(now+1000).toISOString()});assert.equal(readPlayerReports(disk).length,4);
 assert.equal(readPlayerReports(disk)[0].generatedAt,new Date(now+1000).toISOString());
});
test('restoring a saved pregame report never requalifies a price under potentially different current settings',async()=>{
 const f=fixture(),r=await f.service.scan(f.input),future=new Date(now+3600000).toISOString(),c={...r.candidates[0],eligible:true,quote:{...r.candidates[0].quote,startsAt:future,updatedAt:new Date(now).toISOString()}};
 const view=playerReportView({...r,event:{...r.event,startsAt:future},researchOnly:false,restored:true,candidates:[c],shortlist:[c],leaders:[c]},now);assert.equal(view.shortlist.length,0);assert.equal(view.candidates[0].eligible,false);assert.equal(view.leaders.length,1);
});
