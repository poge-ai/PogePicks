import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoccerApi,SOCCER_CACHE_KEY_PATTERN} from '../lib/soccer-api.mjs';
import {createSoccerService} from '../lib/soccer-service.mjs';
import {soccerResearch,parseSoccerSaved} from '../public/soccer-model.mjs';
import {createClubFormProvider} from './ucl-form-provider.mjs';

// Synthetic provider-shaped records for regression checks, never application fallback data.
const now=Date.parse('2026-11-04T18:00:00Z'),league='uefa.champions',eventId='espn:game:9000101';
function fixture(options={}){
 const {fetchImpl,calls}=createClubFormProvider({now,...options});
 const api=createSoccerApi({fetchImpl,now:()=>now}),service=createSoccerService({api,now:()=>now});
 return {api,service,calls};
}
test('sparse UCL scans use each club’s verified domestic league without relabeling or manufacturing records',async()=>{
 const f=fixture(),r=await f.service.scan({league,eventId});assert.equal(r.reports.length,6);
 for(const report of r.reports){
  assert.equal(report.estimateAvailable,true);assert.equal(typeof report.probability,'number');assert.equal(report.fit.home.games,20);assert.equal(report.fit.away.games,20);
  assert.equal(report.parameters.domesticLeagues.home,'ger.1');assert.equal(report.parameters.domesticLeagues.away,'eng.1');
  assert.ok(report.evidence.some(g=>g.league==='ger.1'));assert.ok(report.evidence.some(g=>g.league==='eng.1'));assert.ok(report.evidence.some(g=>g.league===league));
  assert.ok(report.evidence.every(g=>Date.parse(g.startsAt)<now));assert.ok(report.evidence.every(g=>g.id!=='espn:game:9999999'));
  assert.ok(report.historyContext.home.competitions.some(c=>c.league==='ger.1'&&c.recorded>0));
  assert.ok(report.source.home.historySources.some(s=>s.competition==='ger.1'));assert.match(report.limitations.join(' '),/strength differ/);
  assert.equal(report.calibrated,false);assert.equal(parseSoccerSaved(JSON.stringify([report])).length,1);
 }
 assert.equal(f.calls.filter(p=>p.includes('/eng.1/teams?')).length,1,'parallel clubs share directory requests');
 const dirs=f.calls.filter(p=>p.includes('/teams?')).length;await f.service.scan({league,eventId});assert.equal(f.calls.filter(p=>p.includes('/teams?')).length,dirs);
});
test('competition-only remains available and keeps three actual UCL games marked as insufficient',async()=>{
 const f=fixture(),r=await f.service.scan({league,eventId,historyScope:'competition'});
 assert.ok(r.reports.every(r=>!r.estimateAvailable&&r.fit.home.games===3));
 assert.equal(f.calls.some(p=>p.includes('/eng.1/')||p.includes('/ger.1/')),false);
});
test('missing half-time data stays missing even when domestic full-time history is sufficient',async()=>{
 const f=fixture({missingHT:true}),r=await f.service.scan({league,eventId});
 assert.ok(r.reports.filter(r=>r.period==='FT').every(r=>r.estimateAvailable));
 for(const report of r.reports.filter(r=>r.period==='HT')){assert.equal(report.estimateAvailable,false);assert.equal(report.probability,null);assert.equal(report.periodCoverage.home.recorded,0);assert.ok(report.evidence.every(g=>g.halfTime===null));}
});
test('same-name clubs with different IDs and ambiguous domestic affiliations never fill a UCL sample',async()=>{
 for(const options of [{wrongId:true},{ambiguous:true}]){
  const f=fixture(options),r=await f.service.scan({league,eventId});
  assert.ok(r.reports.every(r=>!r.estimateAvailable));assert.ok(r.reports.every(r=>r.parameters.domesticLeagues.home===null));
  assert.match(r.reports[0].source.home.historyNote,/could not|Ambiguous/);
 }
});
test('foreign or future games cannot enter club-form estimates and malformed source metadata cannot reopen saved cards',async()=>{
 const f=fixture(),result=await f.service.scan({league,eventId}),report=result.reports[0],homeResult=await f.api.researchHistory(league,'11420'),awayResult=await f.api.researchHistory(league,'382'),base={event:report.event,homeGames:homeResult.data.games,awayGames:awayResult.data.games,period:report.period,line:report.line,side:report.side,asOf:new Date(now).toISOString(),historyScope:'club-form',domesticLeagues:{home:'ger.1',away:'eng.1'}};
 const normal=soccerResearch(base),foreign=homeResult.data.games.map(g=>({...g,id:'foreign'+g.id,league:'esp.1',fullTime:{home:9,away:9}}));
 assert.equal(soccerResearch({...base,homeGames:[...base.homeGames,...foreign]}).probability,normal.probability);
 assert.throws(()=>soccerResearch({...base,domesticLeagues:{home:'made.up'}}));
 for(const value of [{scope:'club-form',home:{},away:{}},{...report.historyContext,home:{...report.historyContext.home,competitions:[{league:'ger.1',name:'Bad',games:20,recorded:21}]}}])assert.equal(parseSoccerSaved(JSON.stringify([{...report,historyContext:value}])).length,0);
});
test('source choices are validated before upstream requests and supplementary-only countries have bounded private cache keys',async()=>{
 const f=fixture();for(const input of [{league,eventId,historyScope:'anything'},{league:'eng.1',eventId,historyScope:'club-form'},{league,eventId,domesticLeagues:{home:'eng.1'}}])await assert.rejects(f.service.scan(input),e=>e.code==='INVALID_REQUEST');assert.equal(f.calls.length,0);
 assert.equal(SOCCER_CACHE_KEY_PATTERN.test('history:por.1:1929'),true);assert.equal(SOCCER_CACHE_KEY_PATTERN.test('directory:ned.1'),true);assert.equal(SOCCER_CACHE_KEY_PATTERN.test('history:made.up:1'),false);
});
