import test from 'node:test';
import assert from 'node:assert/strict';
import {createGeneratorService,generatorRequest} from '../lib/nba-generator-service.mjs';
const clock=Date.parse('2026-10-29T18:00:00Z'),stamp=new Date(clock).toISOString();
const records=Array.from({length:80},(_,i)=>({id:'espn:game:'+i,date:new Date(clock-(80-i)*86400000).toISOString().slice(0,10),stats:{points:i%5?31:20},opponentId:'nba:BOS',home:true,minutes:30}));
const event={id:'fixtureevent12345',homeTeam:'Chicago Bulls',awayTeam:'Boston Celtics',startsAt:new Date(clock+86400000).toISOString()};
function fixture(options={}){
 let oddsCalls=0,playerCalls=0,rosterCalls=0;const priceRequests=[];
 const nbaApi={schedule:async()=>({data:{events:[event]}}),roster:async code=>{rosterCalls++;return {data:{players:[{nbaApiId:code==='CHI'?'espn:1':'espn:2',name:code==='CHI'?'Home Guard':'Away Guard'}]},meta:{}};},playerGames:async()=>{playerCalls++;return {data:{gameRecords:records},meta:{source:'ESPN fixture',fetchedAt:stamp,...options.meta}};},...options.nbaApi};
 const outcomes=options.outcomes||['book1','book2'].flatMap((book,i)=>['over','under'].map(side=>({sport:'NBA',eventId:event.id,market:'player_points',participant:'Home Guard',side,point:25.5,price:side==='over'?(i?-110:-105):-110,bookmakerKey:book,bookmaker:book,settlement:'player_points:provider-default',pairKey:'points:25.5',expectedCount:2,updatedAt:options.quoteTime??stamp})));
 const service=createGeneratorService({nbaApi,getPrices:async input=>{oddsCalls++;priceRequests.push(input);return {event,outcomes};},hasOddsKey:()=>options.key!==false,getSettings:async()=>options.settings||{profiles:[],rules:[],preferences:{}},now:()=>clock});
 return {service,get oddsCalls(){return oddsCalls;},get playerCalls(){return playerCalls;},get rosterCalls(){return rosterCalls;},priceRequests};
}
const request={mode:'live',eventId:event.id,market:'player_points',fallbackCommission:0};
test('generator compares net payouts, produces experimental candidates and keeps one play per player',async()=>{
 const f=fixture({settings:{profiles:[{id:'p',name:'My fees',books:[],fees:{book1:8,book2:0}}],activeProfileId:'p',rules:[],preferences:{}}}),report=await f.service.scan(request);
 assert.equal(report.shortlist.length,1);assert.equal(report.shortlist[0].quote.bookmakerKey,'book2');assert.equal(report.calibrated,false);assert.equal(report.shortlist[0].model.training.games,40);assert.equal(report.budget.oddsRequests,1);assert.equal(f.playerCalls,1);
});
test('unknown fees, insufficient data and stale histories cause explicit abstention',async()=>{
 const unknown=await fixture().service.scan({...request,fallbackCommission:null});assert.equal(unknown.shortlist.length,0);assert.ok(unknown.candidates.some(c=>c.reasons.some(r=>r.includes('commission'))));
 const stale=await fixture({meta:{stale:true}}).service.scan(request);assert.equal(stale.shortlist.length,0);assert.ok(stale.candidates.some(c=>c.reasons.some(r=>r.includes('stale'))));
 const small=await fixture({nbaApi:{playerGames:async()=>({data:{gameRecords:records.slice(-4)},meta:{source:'ESPN',fetchedAt:stamp}})}}).service.scan(request);assert.equal(small.shortlist.length,0);assert.ok(small.candidates[0].reasons.some(r=>r.includes('30 decided')));
});
test('old quotes and ambiguous roster names never become recommendations',async()=>{
 const old=fixture({quoteTime:new Date(clock-31*60000).toISOString()}),report=await old.service.scan(request);assert.equal(report.shortlist.length,0);assert.equal(old.playerCalls,0);
 const ambiguous=fixture({nbaApi:{roster:async()=>({data:{players:[{nbaApiId:'espn:1',name:'Home Guard'}]},meta:{}})}});const result=await ambiguous.service.scan(request);assert.equal(result.candidates.length,0);assert.ok(result.skipped.some(s=>s.reason.includes('unique')));
});
test('identical simultaneous scans and near-term retries reuse the same bounded price request',async()=>{
 const f=fixture(),reports=await Promise.all(Array.from({length:5},()=>f.service.scan(request)));assert.equal(f.oddsCalls,1);assert.equal(reports.length,5);const cached=await f.service.scan(request);assert.equal(cached.reused,true);assert.equal(f.oddsCalls,1);
});
test('manual research requires actual roster history, labels supplied prices and does not call the odds provider',async()=>{
 const f=fixture({key:false}),report=await f.service.scan({mode:'manual',team:'CHI',playerId:'espn:1',market:'player_points',line:25.5,side:'over',price:-110,commission:0,basis:'full_game_including_overtime'});assert.equal(f.oddsCalls,0);assert.equal(report.mode,'manual');assert.equal(report.shortlist[0].manual,true);assert.equal(report.shortlist[0].quote.updatedAt,null);assert.ok(report.warnings.some(w=>w.includes('user assumptions')));
});
test('strict rules and incompatible known settlement terms block candidate qualification',async()=>{
 const strict=await fixture({settings:{profiles:[],rules:[],preferences:{strictRules:true}}}).service.scan(request);assert.equal(strict.shortlist.length,0);assert.ok(strict.candidates.some(c=>c.reasons.some(r=>r.includes('Strict mode'))));
 const rule={id:'r',sport:'NBA',market:'player_points',bookmakerKey:'book1',settlement:'player_points:provider-default',period:'regulation',overtime:'excluded',push:'refund',voids:'Void cancelled games',source:'Fixture rules',reviewedAt:stamp};
 const incompatible=await fixture({settings:{profiles:[],rules:[rule],preferences:{}}}).service.scan(request);assert.ok(incompatible.candidates.some(c=>c.quote.bookmakerKey==='book1'&&!c.eligible&&c.reasons.some(r=>r.includes('settlement'))));
});
test('generator refuses unsupported markets, fabricated records and invalid prices before any provider work',()=>{
 assert.throws(()=>generatorRequest({...request,records:[]}),/Unsupported/);assert.throws(()=>generatorRequest({...request,market:'h2h'}));assert.throws(()=>generatorRequest({...request,eventId:'bad'}));assert.throws(()=>generatorRequest({...request,fallbackCommission:-1}));
});
test('sparse selected-stat coverage cannot produce a candidate from an apparently strong subset',async()=>{
 const sparse=records.map((r,i)=>i<40?{...r,stats:{rebounds:5}}:r),report=await fixture({nbaApi:{playerGames:async()=>({data:{gameRecords:sparse},meta:{source:'ESPN',fetchedAt:stamp}})}}).service.scan(request);
 assert.equal(report.shortlist.length,0);assert.ok(report.candidates.some(c=>c.reasons.some(r=>r.includes('missing from more than 20%'))));
});
test('a broad price response cannot exceed the eight-player and eighty-contract scan limits',async()=>{
 const players=Array.from({length:20},(_,i)=>({nbaApiId:'espn:'+String(100+i),name:'Home '+i}));
 const outcomes=players.flatMap(p=>Array.from({length:12},(_,i)=>({sport:'NBA',eventId:event.id,market:'player_points',participant:p.name,side:'over',point:10.5+i,price:-110,bookmakerKey:'book1',bookmaker:'Book',settlement:'player_points:provider-default',pairKey:p.name+':'+i,expectedCount:2,updatedAt:stamp})));
 const f=fixture({outcomes,nbaApi:{roster:async team=>({data:{players:team==='CHI'?players:[{nbaApiId:'espn:999',name:'Opponent'}]},meta:{}})}}),report=await f.service.scan({...request,limit:5});assert.equal(f.playerCalls,8);assert.equal(report.candidates.length,80);assert.equal(report.shortlist.length,5);assert.equal(new Set(report.shortlist.map(c=>c.player.id)).size,5);assert.ok(report.warnings.some(w=>w.includes('eight')));
});
test('private settings failures are diagnosed without exposing the stored file or contacting providers',async()=>{
 let calls=0;const service=createGeneratorService({nbaApi:{},getPrices:async()=>{calls++;},getSettings:async()=>{throw Error('private-file-details');}});
 await assert.rejects(service.scan(request),error=>error.code==='GENERATOR_SETTINGS_UNAVAILABLE'&&!error.message.includes('private-file-details'));assert.equal(calls,0);
});

const sourceQuotes=keys=>keys.flatMap(book=>['over','under'].map(side=>({sport:'NBA',eventId:event.id,market:'player_points',participant:'Home Guard',side,point:25.5,price:-110,bookmakerKey:book,bookmaker:book,settlement:'player_points:provider-default',pairKey:'points:25.5',expectedCount:2,updatedAt:stamp})));
test('a named site is requested exactly and unexpected upstream sites cannot enter the scan',async()=>{
 const f=fixture({outcomes:sourceQuotes(['polymarket','polymarket_us','draftkings'])}),report=await f.service.scan({...request,books:'polymarket'});
 assert.equal(f.priceRequests[0].books,'custom:polymarket');assert.deepEqual(report.sourceDetails.returned,[{key:'polymarket',label:'Polymarket'}]);assert.ok(report.candidates.length);assert.ok(report.candidates.every(c=>c.offers.every(o=>o.quote.bookmakerKey==='polymarket')));
});
test('an unavailable selected site never substitutes unrelated quotes or loads player histories',async()=>{
 const f=fixture(),report=await f.service.scan({...request,books:'custom:polymarket_us'});
 assert.equal(report.candidates.length,0);assert.equal(f.rosterCalls,0);assert.equal(f.playerCalls,0);assert.deepEqual(report.sourceDetails.missing,['Polymarket US']);assert.match(report.warnings.join(' '),/No other source was substituted/);
});
test('a conflicting named site fails before any billed price lookup',async()=>{
 const f=fixture({settings:{profiles:[{id:'p',name:'Sportsbooks only',books:['draftkings'],fees:{}}],activeProfileId:'p',rules:[],preferences:{}}});
 await assert.rejects(f.service.scan({...request,books:'custom:polymarket'}),e=>e.status===409&&e.code==='SOURCE_PROFILE_CONFLICT');assert.equal(f.oddsCalls,0);
});
test('partially available sites restrict the provider query and explain the active profile scope',async()=>{
 const f=fixture({outcomes:sourceQuotes(['polymarket','polymarket_us']),settings:{profiles:[{id:'p',name:'My sites',books:['polymarket_us'],fees:{polymarket_us:0}}],activeProfileId:'p',rules:[],preferences:{}}}),report=await f.service.scan({...request,books:'custom:polymarket,polymarket_us'});
 assert.equal(f.priceRequests[0].books,'custom:polymarket_us');assert.equal(report.sourceDetails.requested,'Polymarket, Polymarket US');assert.equal(report.sourceDetails.effective,'Polymarket US');assert.match(report.warnings.join(' '),/limits the request/);assert.ok(report.candidates.every(c=>c.quote.bookmakerKey==='polymarket_us'));
});
test('a missing provider event has a friendly unavailable-event error rather than an internal exception',async()=>{
 const service=createGeneratorService({nbaApi:{},getPrices:async()=>({outcomes:[]}),hasOddsKey:()=>true});
 await assert.rejects(service.scan(request),e=>e.code==='EVENT_UNAVAILABLE'&&e.status===409);
});

test('ranking request choices are explicit and invalid objectives fail before fetching',()=>{assert.throws(()=>generatorRequest({market:'player_points',eventId:'fixtureevent12345',ranking:'guaranteed'}));assert.equal(generatorRequest({market:'player_points',eventId:'fixtureevent12345'}).ranking,'chance');assert.equal(generatorRequest({market:'player_points',eventId:'fixtureevent12345',ranking:'value'}).ranking,'value');});

test('sound statistical research stays ranked when the offered price has unknown fees',async()=>{const r=await fixture().service.scan({...request,fallbackCommission:null});assert.equal(r.shortlist.length,0);assert.equal(r.leaders.length,1);assert.equal(r.leaders[0].dataReady,true);assert.equal(r.leaders[0].eligible,false);assert.equal(r.leaders[0].researchOnly,true);assert.ok(r.leaders[0].reasons.some(v=>/commission/.test(v)));});
