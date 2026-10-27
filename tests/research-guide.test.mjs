import test from 'node:test';
import assert from 'node:assert/strict';
import {researchExplanation,projectionExplanation} from '../public/research-guide.mjs';
import {researchEstimate,rollingBacktest} from '../public/research.mjs';

const cases = Array.from({length:30},(_,i)=>({date:`2026-02-${String(i+1).padStart(2,'0')}`,value:i%3===0?18:26,opponent:i<4?'BOS':'NYK'}));
test('demo mode never presents its percentage as real research',()=>{
 const e=researchExplanation({real:false,eligible:false});
 assert.match(e.verdict,/Demo data/);
 assert.match(e.summary,/fictional/i);
 assert.doesNotMatch(e.summary,/chance is \d+%/);
});
test('no player or no decided games receives clear explanation',()=>{
 assert.match(researchExplanation({real:true,eligible:false}).summary,/player/i);
 const e=researchExplanation({real:true,eligible:true,report:{decided:0}});
 assert.match(e.verdict,/No decided games/);
 assert.match(e.summary,/Pushes/);
});
test('report explains counts, historical uncertainty, and Brier scores without forecast claims',()=>{
 const report=researchEstimate(cases,22.5,'over'),backtest=rollingBacktest(cases,22.5,'over',{minTrain:10});
 const e=researchExplanation({real:true,eligible:true,report,backtest,direction:'over',target:22.5,stat:'points',window:'the last 30 games'});
 assert.match(e.summary,/20 of 30/);
 assert.match(e.summary,/not the chance of the next game/i);
 assert.match(e.interval,/approximate 95%/);
 assert.match(e.interval,/not a next-game probability/i);
 assert.match(e.backtest,/Error score/);
 assert.match(e.backtest,/later games/);
 assert.match(e.backtest,/0 is best/);
});
test('small samples and missing backtests get explicit warnings',()=>{
 const sample=researchEstimate(cases.slice(0,8),22.5,'over');
 const e=researchExplanation({real:true,eligible:true,report:sample,backtest:rollingBacktest(cases.slice(0,8),22.5,'over')});
 assert.match(e.verdict,/small sample/i);
 assert.match(e.backtest,/Not enough evaluation games/);
});
test('matchup/projection summaries distinguish history and manual scenarios from predictions',()=>{
 const p=projectionExplanation({opponent:'BOS',target:22.5,stat:'points',projection:{available:true,scenario:24.1},matchup:{available:true,against:{hits:2,decided:4,games:4}}});
 assert.match(p.projection,/above your 22.5 line/);
 assert.match(p.projection,/not a validated future result/);
 assert.match(p.matchup,/2 hits in 4 decided/);
 assert.match(p.matchup,/Small matchup sample/);
});
