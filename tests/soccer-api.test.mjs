import test from 'node:test';import assert from 'node:assert/strict';
import {createSoccerApi} from '../lib/soccer-api.mjs';
import {createSoccerService} from '../lib/soccer-service.mjs';
import {routeSoccerApi} from '../lib/soccer-http.mjs';
const original=globalThis.fetch;await import('./mock-provider.mjs');const fixtureFetch=globalThis.fetch;globalThis.fetch=original;
function fixture(){let clock=Date.now(),down=false;const api=createSoccerApi({now:()=>clock,fetchImpl:async(...args)=>{if(down)throw Error('Fixture source outage');return fixtureFetch(...args);}});return {api,advance:ms=>clock+=ms,down:()=>down=true,now:()=>clock};}
test('soccer API lists supported competitions, canonical clubs and verified future fixtures with real HT/FT history',async()=>{
 const {api}=fixture();assert.equal(api.leagues().data.length,7);const teams=await api.teams('eng.1');assert.equal(teams.data.teams.length,4);const schedule=await api.schedule('eng.1');assert.equal(schedule.data.matches.length,1);const history=await api.teamGames('eng.1','espn:team:359');assert.equal(history.data.games.length,48);assert.deepEqual(history.data.games[0].halfTime,{home:0,away:0});assert.equal(history.data.games[0].fullTime.home,1);await assert.rejects(api.teamGames('eng.1','espn:game:359'));await assert.rejects(api.teamGames('eng.1','espn:team:999999'));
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
 await assert.rejects(service.scan({league:'eng.1',eventId:event.id,period:'HT',line:1.5,side:'under',offerId:under.offerId,commission:0}),/does not match/);f.advance(21*60000);const expired=await service.scan({league:'eng.1',eventId:event.id,period:'FT',line:2.5,side:'under',offerId:under.offerId,commission:0});assert.equal(expired.reports[0].eligible,false);assert.match(expired.reports[0].reasons.join(' '),/expired/);
});
test('a soccer source/profile conflict fails before a provider lookup',async()=>{
 const f=fixture();let calls=0;const service=createSoccerService({api:f.api,hasOddsKey:()=>true,getSettings:async()=>({profiles:[{id:'p',name:'My sites',books:['draftkings'],fees:{}}],activeProfileId:'p'}),providerFetch:async()=>{calls++;}});await assert.rejects(service.prices({league:'eng.1',eventId:'espn:game:9000001',books:'custom:polymarket'}),e=>e.code==='SOURCE_PROFILE_CONFLICT');assert.equal(calls,0);await assert.rejects(service.scan({league:'eng.1',eventIds:Array(7).fill('espn:game:9000001')}));
});

test('invalid soccer model prices, periods, offers and injected histories fail before loading statistics',async()=>{
 let loads=0;const service=createSoccerService({api:{schedule:async()=>{loads++;throw Error('Unexpected stats load');}}}),valid={league:'eng.1',eventId:'espn:game:9000001'};
 for(const extra of [{price:'-110'},{price:0},{commission:-1},{commission:'0'},{period:''},{period:'FT',line:2.25},{line:2.5},{side:'both'},{offerId:0},{homeGames:[]}])await assert.rejects(service.scan({...valid,...extra}),e=>e.code==='INVALID_REQUEST');
 assert.equal(loads,0);
});
