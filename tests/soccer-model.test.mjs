import test from 'node:test';import assert from 'node:assert/strict';
import {poissonTotals,soccerResearch,parseSoccerSaved} from '../public/soccer-model.mjs';
import {parseSoccerEvents} from '../lib/soccer-api.mjs';
const now=Date.parse('2026-10-29T18:00:00Z'),home={id:'espn:team:1',name:'Home FC'},away={id:'espn:team:2',name:'Away FC'},event={id:'espn:game:999',league:'eng.1',season:2026,startsAt:new Date(now+86400000).toISOString(),home,away};
const games=Array.from({length:30},(_,i)=>({id:'espn:game:'+i,league:'eng.1',season:2026,startsAt:new Date(now-(i+1)*3*86400000).toISOString(),home:i%2?away:home,away:i%2?home:away,status:'final',fullTime:{home:1,away:0},halfTime:{home:0,away:0}}));
const input={event,homeGames:games,awayGames:games,asOf:new Date(now).toISOString(),period:'FT',line:2.5,side:'under'};
test('Poisson goals probabilities match hand calculations, include exact-line pushes and sum to one',()=>{
 const p=poissonTotals(2.4,2.5);assert.ok(Math.abs(p.under-Math.exp(-2.4)*(1+2.4+2.4**2/2))<1e-12);assert.equal(p.push,0);const whole=poissonTotals(2.4,2);assert.ok(Math.abs(whole.push-Math.exp(-2.4)*2.4**2/2)<1e-12);assert.ok(Math.abs(whole.under+whole.over+whole.push-1)<1e-12);assert.throws(()=>poissonTotals(-1,2.5));
});
test('soccer fit uses real venue/season/recent samples, deduplicates shared meetings and prices supplied scenarios',()=>{
 const report=soccerResearch({...input,price:-110,commission:0});assert.equal(report.evidence.length,30);assert.equal(report.season.games,30);assert.equal(report.recent.games,5);assert.equal(report.evidenceReady,true);assert.equal(report.eligible,true);assert.equal(report.calibrated,false);assert.ok(report.probability>.8);assert.ok(report.price.stressReturn>0);assert.equal(report.fit.home.games,20);
});
test('half-time is never inferred from full-time scores and small samples cannot manufacture estimates',()=>{
 const missing=soccerResearch({...input,period:'HT',line:1.5,homeGames:games.map(g=>({...g,halfTime:null})),awayGames:games.map(g=>({...g,halfTime:null}))});assert.equal(missing.probability,null);assert.equal(missing.coverage,0);assert.equal(missing.evidenceReady,false);const small=soccerResearch({...input,homeGames:games.slice(0,2),awayGames:games.slice(0,2)});assert.equal(small.probability,null);assert.equal(small.eligible,false);assert.equal(small.expectedGoals,null);assert.equal(small.price.expectedReturn,null);
});
test('future, cross-league and conflicting soccer records cannot inflate an estimate',()=>{
 const conflict={...games[0],fullTime:{home:5,away:5}},report=soccerResearch({...input,homeGames:[...games,{...games[0],id:'espn:game:future',startsAt:new Date(now+3600000).toISOString()},{...games[0],id:'espn:game:other',league:'esp.1'}],awayGames:[conflict,...games.slice(1)]});assert.equal(report.evidence.length,29);assert.equal(report.evidenceReady,false);assert.equal(report.expectedGoals,null);assert.equal(report.price.expectedReturn,null);assert.match(report.reasons.join(' '),/Conflicting/);assert.throws(()=>soccerResearch({...input,event:{...event,startsAt:'bad'}}));
});
test('goal-rate priors avoid a literal zero-rate forecast from a finite all-zero history; offline data abstains',()=>{
 const zeros=games.map(g=>({...g,fullTime:{home:0,away:0}})),r=soccerResearch({...input,line:.5,homeGames:zeros,awayGames:zeros});assert.ok(r.probability<1&&r.probability>0);assert.equal(soccerResearch({...input,stale:true,price:-110,commission:0}).eligible,false);assert.equal(soccerResearch({...input,price:-110,commission:null}).eligible,false);
});
test('soccer source distinguishes regulation/half-time scores and excludes penalty/extra-time totals without period evidence',()=>{
 const raw=(changes={})=>({id:'123',date:'2026-10-28T18:00:00Z',status:{type:{state:'post',completed:true,name:'STATUS_FINAL'}},competitions:[{competitors:[{homeAway:'home',team:{id:'1',displayName:'Home FC'},score:'4',linescores:[{period:1,value:1},{period:2,value:1},{period:3,value:2}]},{homeAway:'away',team:{id:'2',displayName:'Away FC'},score:'2',linescores:[{period:1,value:0},{period:2,value:1},{period:3,value:1}]}]}],...changes});
 const result=parseSoccerEvents({events:[raw()]},{league:'eng.1',season:2026,now});assert.deepEqual(result.matches[0].fullTime,{home:2,away:1});assert.deepEqual(result.matches[0].halfTime,{home:1,away:0});const extra=raw({status:{type:{state:'post',completed:true,name:'STATUS_FINAL_OT'}}});for(const c of extra.competitions[0].competitors)delete c.linescores;assert.equal(parseSoccerEvents({events:[extra]},{league:'eng.1',season:2026,now}).matches.length,0);extra.status.type.name='STATUS_FINAL_PEN';assert.equal(parseSoccerEvents({events:[extra]},{league:'eng.1',season:2026,now}).matches.length,0);
});
test('saved soccer snapshots validate their shape, cap storage and do not accept broken data',()=>{
 const report={...soccerResearch(input),id:'example'};assert.equal(parseSoccerSaved(JSON.stringify([report])).length,1);assert.deepEqual(parseSoccerSaved('{bad'),[]);assert.deepEqual(parseSoccerSaved(JSON.stringify([{id:'x',event:{home:{name:'a'},away:{name:'b'}}}])),[]);assert.equal(parseSoccerSaved(JSON.stringify(Array(35).fill(report))).length,30);
});

test('the same match from different provider IDs and date precisions cannot double-count evidence',()=>{
 const archive=games.map(g=>({...g,id:'archive:'+g.id,date:g.startsAt.slice(0,10),startsAt:g.startsAt.slice(0,10)+'T00:00:00.000Z',datePrecision:'day'})),r=soccerResearch({...input,homeGames:games,awayGames:archive});assert.equal(r.evidence.length,30);assert.equal(r.season.games,30);assert.equal(r.recent.games,5);assert.equal(r.evidenceReady,true);const bad=structuredClone(archive);bad[0].fullTime={home:5,away:5};const conflict=soccerResearch({...input,homeGames:games,awayGames:bad});assert.equal(conflict.evidence.length,29);assert.equal(conflict.probability,null);assert.match(conflict.reasons.join(' '),/Conflicting/);
});

test('malformed saved proxy and predictive details cannot break research cards',()=>{const report={...soccerResearch(input),id:'example'};assert.deepEqual(parseSoccerSaved(JSON.stringify([{...report,validation:{tested:2,brier:'bad',benchmarkBrier:0}}])),[]);for(const predictive of [{kind:'Gamma',mean:'bad',rateVariance:0},{kind:'Gamma',mean:null,rateVariance:0},{kind:'Gamma',mean:1,rateVariance:null},{kind:'Gamma',mean:1,rateVariance:-1}])assert.deepEqual(parseSoccerSaved(JSON.stringify([{...report,predictive}])),[]);});

test('saved period coverage must have bounded, internally consistent club counts',()=>{const report={...soccerResearch(input),id:'coverage-example'};assert.equal(parseSoccerSaved(JSON.stringify([report])).length,1);for(const periodCoverage of ['bad',{window:20},{window:20,home:{recorded:21,total:20},away:{recorded:20,total:20}},{window:20,home:{recorded:12,total:10},away:{recorded:20,total:20}}])assert.equal(parseSoccerSaved(JSON.stringify([{...report,periodCoverage}])).length,0);});

test('saved recorded-stat context rejects malformed or unbounded arrays before rendering',()=>{const report={...soccerResearch(input),id:'recorded-context'};assert.equal(parseSoccerSaved(JSON.stringify([report])).length,1);for(const recordedContext of ['bad',{home:{},away:[]},{home:[null],away:[],interpretation:'bad'},{home:[{stat:'shots',recorded:11,total:10,average:4}],away:[],interpretation:'bad'}])assert.equal(parseSoccerSaved(JSON.stringify([{...report,recordedContext}])).length,0);});
