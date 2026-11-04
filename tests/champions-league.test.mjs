import test from 'node:test';
import assert from 'node:assert/strict';
import {soccerLeague,soccerResearch} from '../public/soccer-model.mjs';
import {createSoccerApi,parseSoccerEvents,SOCCER_CACHE_KEY_PATTERN} from '../lib/soccer-api.mjs';
import {createSportsStore} from '../lib/nba-store.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createSoccerService} from '../lib/soccer-service.mjs';
import {soccerOpenApi} from '../lib/soccer-http.mjs';
const original=globalThis.fetch;await import('./mock-provider.mjs');const fetchImpl=globalThis.fetch;globalThis.fetch=original;
const league='uefa.champions';

test('Champions League is exposed through the directory and OpenAPI with its own odds mapping',()=>{
 const competition=soccerLeague(league);assert.equal(competition.name,'UEFA Champions League');
 assert.equal(competition.odds,'soccer_uefa_champs_league');
 assert.ok(JSON.stringify(soccerOpenApi()).includes(league));
});
test('Champions League schedules, history, FT/HT analysis and exact prices stay in the selected competition',async()=>{
 const api=createSoccerApi({fetchImpl}),paths=[],service=createSoccerService({api,hasOddsKey:()=>true,providerFetch:async path=>{paths.push(path);const url=new URL(path,'https://api.the-odds-api.com');url.searchParams.set('apiKey','test_1234567890123456');return {data:await fetchImpl(url).then(r=>r.json())};}});
 const event=(await api.schedule(league)).data.matches[0];assert.equal(event.id,'espn:game:9000101');assert.equal(event.league,league);
 const history=await api.teamGames(league,event.home.id);assert.equal(history.data.games.length,48);assert.equal(history.meta.partial,false);
 assert.equal(history.data.sourceDetails.length,0,'unsupported domestic archives must not be mixed into cup history');
 const result=await service.scan({league,eventId:event.id});assert.equal(result.reports.length,6);
 for(const report of result.reports){assert.equal(report.event.league,league);assert.equal(report.estimateAvailable,true);assert.ok(report.evidence.length>0);assert.ok(report.evidence.every(g=>g.home.id&&g.away.id));}
 const prices=await service.prices({league,eventId:event.id,books:'custom:polymarket'});assert.equal(prices.offers.length,2);
 assert.ok(paths.every(path=>path.startsWith('/v4/sports/soccer_uefa_champs_league/')));
 const offer=prices.offers.find(q=>q.side==='under'),priced=await service.scan({league,eventId:event.id,period:'FT',line:offer.line,side:offer.side,offerId:offer.offerId,commission:0});
 assert.equal(priced.reports.length,1);assert.equal(priced.reports[0].quote.bookmakerKey,'polymarket');
 await assert.rejects(service.scan({league:'eng.1',eventId:'espn:game:9000001',offerId:offer.offerId}),e=>e.code==='OFFER_UNAVAILABLE');
 const domestic=await api.teamGames('eng.1',event.home.id),mixed=soccerResearch({event,homeGames:domestic.data.games,awayGames:domestic.data.games});
 assert.equal(mixed.estimateAvailable,false,'domestic games cannot supply Champions League model coverage');
});
test('July qualifiers use the new Champions League season rather than the previous domestic season',async()=>{
 const years=[],api=createSoccerApi({now:()=>Date.parse('2026-07-15T12:00:00Z'),fetchImpl:async input=>{const u=new URL(input);if(u.pathname.endsWith('/schedule')){years.push(Number(u.searchParams.get('season')));return Response.json({events:[]});}return fetchImpl(input);}});
 const result=await api.teamGames(league,'espn:team:359');assert.deepEqual(years,[2026,2025]);assert.equal(result.data.games.length,0);assert.equal(result.meta.partial,true);
});
test('the actual private snapshot store accepts cup keys and restores competition history across instances',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'poge-champions-store-'));
 try{
  const store=createSportsStore({dir,keyPattern:SOCCER_CACHE_KEY_PATTERN}),api=createSoccerApi({store,fetchImpl});
  const history=await api.teamGames(league,'359');assert.equal(history.data.games.length,48);
  const schedule=await api.schedule(league);assert.equal(schedule.data.matches[0].league,league);
  const roster=await api.roster(league,'espn:team:359');assert.equal(roster.data.players.length,2);
  const restored=createSoccerApi({store,fetchImpl:async()=>{throw Error('No source read expected for fresh stored data');}});
  assert.equal((await restored.teamGames(league,'359')).data.games.length,48);
  assert.equal((await restored.schedule(league)).data.matches[0].id,'espn:game:9000101');
  assert.equal((await restored.roster(league,'espn:team:359')).data.players.length,2);
  for(const key of ['directory:made.up','history:uefa.champions:../1','player:uefa.champions:359:abc'])assert.equal(SOCCER_CACHE_KEY_PATTERN.test(key),false);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('knockout totals use recorded regulation halves and never include extra time or shootouts',()=>{
 const now=Date.parse('2026-11-04T12:00:00Z'),event={id:'44',date:'2026-11-03T20:00:00Z',uid:'s:600~l:2~e:44',league:{slug:league},status:{period:5,type:{state:'post',completed:true,name:'STATUS_FINAL_PEN',description:'Final after penalties'}},competitions:[{competitors:[{homeAway:'home',team:{id:'1',displayName:'Home'},score:'4',shootoutScore:'5',linescores:[{period:1,value:1},{period:2,value:0},{period:3,value:2},{period:4,value:1}]},{homeAway:'away',team:{id:'2',displayName:'Away'},score:'4',shootoutScore:'4',linescores:[{period:1,value:0},{period:2,value:1},{period:3,value:1},{period:4,value:2}]}]}]};
 const options={league,season:2026,now,providerLeagueId:'2'},result=parseSoccerEvents({events:[event]},options);assert.equal(result.matches.length,1);assert.deepEqual(result.matches[0].fullTime,{home:1,away:1});
 const missing=structuredClone(event);for(const c of missing.competitions[0].competitors)delete c.linescores;
 assert.equal(parseSoccerEvents({events:[missing]},options).matches.length,0);
 const wrong=structuredClone(event);wrong.uid='s:600~l:23~e:44';assert.equal(parseSoccerEvents({events:[wrong]},options).matches.length,0);
});
