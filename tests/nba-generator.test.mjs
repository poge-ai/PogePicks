import test from 'node:test';
import assert from 'node:assert/strict';
import {betaCdf,betaQuantile,evaluateNbaLine,lineValue,researchShortlist} from '../public/nba-generator.mjs';
const asOf='2026-10-29T18:00:00Z';
const history=(count=80)=>Array.from({length:count},(_,i)=>({id:'espn:game:'+i,date:new Date(Date.parse(asOf)-(count-i)*86400000).toISOString().slice(0,10),stats:{points:i%5?30:20},opponentId:'nba:BOS',home:i%2===0,minutes:30}));
test('beta probabilities and quantiles agree with known uniform and symmetric distributions',()=>{
 assert.ok(Math.abs(betaCdf(.25,1,1)-.25)<1e-10);assert.ok(Math.abs(betaQuantile(.975,1,1)-.975)<1e-10);assert.ok(Math.abs(betaQuantile(.5,12,12)-.5)<1e-9);assert.ok(betaQuantile(.025,34,10)<34/44);assert.ok(betaQuantile(.975,34,10)>34/44);
});
test('NBA model keeps historical rates, experimental estimates and chronological validation separate',()=>{
 const model=evaluateNbaLine(history(),{stat:'points',line:25.5,asOf});assert.equal(model.training.games,40);assert.equal(model.training.hitRate,.8);assert.ok(Math.abs(model.probability-(34/44*(1-model.parameters.recentWeight)+18/24*model.parameters.recentWeight))<1e-12);assert.equal(model.calibrated,false);assert.equal(model.evidenceReady,true);assert.equal(model.validation.tested,60);assert.ok(model.validation.predictions.every(p=>p.trainedThrough<p.date));assert.equal(model.windows.l5.games,5);
});
test('integer lines model push refunds and use conditional win probability for break-even',()=>{
 const data=history().map((r,i)=>({...r,stats:{points:i%4===0?25:i%4===1?20:30}})),model=evaluateNbaLine(data,{stat:'points',line:25,asOf}),value=lineValue(model,-110,0);
 assert.equal(model.training.pushes,10);assert.equal(model.training.decided,30);assert.ok(model.pushProbability>0);assert.ok(Math.abs(value.expectedReturn-(1-model.pushProbability)*(model.probability*(100/110)-(1-model.probability)))<1e-12);
});
test('future and same-day games cannot leak into training or validation',()=>{
 const model=evaluateNbaLine([...history(),{id:'today',date:'2026-10-29',stats:{points:999}},{id:'future',date:'2026-10-30',stats:{points:999}}],{stat:'points',line:25.5,asOf});assert.equal(model.availableGames,80);assert.equal(model.rejectedRecords,2);assert.ok(Math.abs(model.probability-(34/44*(1-model.parameters.recentWeight)+18/24*model.parameters.recentWeight))<1e-12);
});
test('contradictory game IDs, missing values and fabricated numeric strings never inflate the sample',()=>{
 const data=history();data.push({...data[0],stats:{points:999}},{id:'missing',date:'2026-10-28',stats:{}},{id:'string',date:'2026-10-28',stats:{points:'30'}});const model=evaluateNbaLine(data,{stat:'points',line:25.5,asOf});assert.equal(model.availableGames,79);assert.equal(model.conflictingGames,1);assert.equal(model.evidenceReady,false);
});
test('small samples, old appearances and changed recorded minutes produce abstentions',()=>{
 assert.equal(evaluateNbaLine(history(4),{stat:'points',line:25.5,asOf}).evidenceReady,false);
 const old=history().map(r=>({...r,date:new Date(Date.parse(r.date)-40*86400000).toISOString().slice(0,10)}));assert.equal(evaluateNbaLine(old,{stat:'points',line:25.5,asOf}).evidenceReady,false);
 const changed=history().map((r,i)=>({...r,minutes:i>=75?12:30}));assert.ok(evaluateNbaLine(changed,{stat:'points',line:25.5,asOf}).reasons.some(r=>r.includes('minutes')));
});
test('fees, negative prices and unknown commissions are handled explicitly',()=>{
 const model=evaluateNbaLine(history(),{stat:'points',line:25.5,asOf}),gross=lineValue(model,-110,0),fee=lineValue(model,-110,10),unknown=lineValue(model,-110);
 assert.ok(Math.abs(gross.breakEven-110/210)<1e-12);assert.ok(fee.expectedReturn<gross.expectedReturn);assert.equal(unknown.expectedReturn,null);assert.equal(unknown.edge,null);assert.throws(()=>lineValue(model,-90,0));
});
test('shortlists contain one selection per player and exclude unsupported candidates',()=>{
 const make=(id,player,eligible=true)=>({id,eventId:'game',player:{id:player},eligible,value:{conservativeReturn:.1,expectedReturn:.2}});assert.deepEqual(researchShortlist([make('a','one'),make('b','one'),make('c','two'),make('d','three',false)],5).map(c=>c.id),['a','c']);
});
test('model replay work is bounded and its exported evidence reproduces the fitted estimate',()=>{
 const model=evaluateNbaLine(history(300),{stat:'points',line:25.5,asOf});assert.equal(model.availableGames,200);assert.equal(model.evidence.length,200);assert.equal(model.validation.tested,180);
 const replay=evaluateNbaLine(model.evidence.map(r=>({...r,stats:{points:r.value}})),{stat:'points',line:25.5,asOf});assert.equal(replay.probability,model.probability);assert.deepEqual(replay.interval,model.interval);assert.equal(replay.validation.brier,model.validation.brier);
});
test('recent form collapse can invalidate a strong forty-game average and its former price advantage',()=>{
 const records=history().map((r,i)=>({...r,stats:{points:i<60||i%2?31:20}})),model=evaluateNbaLine(records,{stat:'points',line:25.5,asOf}),value=lineValue(model,-110,0);
 assert.ok(model.baseInterval.low*(100/110)-(1-model.baseInterval.low)>0);assert.ok(value.conservativeReturn<0);assert.ok(value.robustConservativeReturn<0);assert.equal(model.evidenceReady,false);assert.ok(model.reasons.some(r=>r.includes('20-game and 40-game')));
});
test('replay compares only prior data with the expanding-history benchmark and exports recent folds',()=>{
 const model=evaluateNbaLine(history(),{stat:'points',line:25.5,asOf});assert.equal(model.validation.recent.tested,20);assert.equal(model.validation.folds.length,3);assert.ok(model.validation.predictions.every(p=>Number.isFinite(p.benchmark)&&p.trainedThrough<p.date));assert.ok(model.validation.benchmarkBrier>=0);assert.deepEqual(model.robustness.horizons.map(h=>h.window),[20,40]);
});
test('robust value and posterior support account for known fees and select stronger lower-bound evidence',()=>{
 const model=evaluateNbaLine(history(),{stat:'points',line:25.5,asOf}),free=lineValue(model,-110,0),fee=lineValue(model,-110,10);assert.ok(free.robustConservativeReturn>fee.robustConservativeReturn);assert.ok(free.posteriorSupport>fee.posteriorSupport);assert.equal(lineValue(model,-110).robustConservativeReturn,null);
 const candidates=[{id:'a',eventId:'g',player:{id:'one'},eligible:true,value:{conservativeReturn:.4,robustConservativeReturn:.01,expectedReturn:.5}},{id:'b',eventId:'g',player:{id:'two'},eligible:true,value:{conservativeReturn:.2,robustConservativeReturn:.1,expectedReturn:.3}}];assert.equal(researchShortlist(candidates,1)[0].id,'b');
});
test('recent/long mixture reacts to changing form and replays the same forecast without future leakage',()=>{
 const rows=history().map((r,i)=>({...r,stats:{points:i<60?30:i%2?30:20}})),m=evaluateNbaLine(rows,{stat:'points',line:25.5,asOf});assert.ok(m.probability<m.baseProbability);assert.ok(Math.abs(m.probability-m.forecast.components.reduce((sum,c)=>sum+c.weight*c.conditionalProbability,0))<1e-12);assert.ok(m.validation.predictions.every(p=>p.trainedThrough<p.date));
});
test('joint mixture over, under and push scenarios remain coherent, including all-push evidence',()=>{
 const rows=history().map((r,i)=>({...r,stats:{points:i%3?25:30}})),over=evaluateNbaLine(rows,{stat:'points',line:25,asOf}),under=evaluateNbaLine(rows,{stat:'points',line:25,side:'under',asOf});assert.ok(Math.abs(over.winProbability+under.winProbability+over.pushProbability-1)<1e-12);const all=evaluateNbaLine(rows.map(r=>({...r,stats:{points:25}})),{stat:'points',line:25,asOf});assert.equal(all.probability,null);assert.equal(all.evidenceReady,false);
});
test('conflicting opponent or venue identities on the same game ID cannot alter context silently',()=>{const rows=history(),m=evaluateNbaLine([...rows,{...rows[0],home:!rows[0].home}],{stat:'points',line:25.5,asOf});assert.equal(m.conflictingGames,1);assert.equal(m.evidenceReady,false);});

test('adaptive weights are bounded, causal and reproduce the forecast available before each tested game',()=>{
 const records=history(100),m=evaluateNbaLine(records,{stat:'points',line:25.5,asOf});
 for(const p of m.validation.predictions.filter((_,i)=>i%7===0)){
  assert.ok(p.recentWeight>=.25&&p.recentWeight<=.75);assert.ok(p.weightTrainedThrough===null||p.weightTrainedThrough<p.date);
  const before=evaluateNbaLine(records,{stat:'points',line:25.5,asOf:p.date+'T12:00:00Z'});assert.ok(Math.abs(before.probability-p.predicted)<1e-12);assert.equal(before.parameters.recentWeight,p.recentWeight);
 }
 const changed=evaluateNbaLine(records.map((r,i)=>i>=80?{...r,stats:{points:0}}:r),{stat:'points',line:25.5,asOf});assert.deepEqual(changed.validation.predictions.filter(p=>p.date<records[80].date),m.validation.predictions.filter(p=>p.date<records[80].date));
});
test('joint replay scores pushes rather than dropping them and same-day results never teach one another',()=>{
 const records=history().map((r,i)=>({...r,date:i===79?history()[78].date:r.date,stats:{points:i%4?30:25}})),m=evaluateNbaLine(records,{stat:'points',line:25,asOf});
 assert.ok(m.validation.joint.tested>m.validation.tested);assert.ok(m.validation.joint.predictions.some(p=>p.actual==='push'));
 for(const p of m.validation.joint.predictions){assert.ok(Math.abs(p.probabilities.reduce((s,n)=>s+n,0)-1)<1e-12);assert.ok(p.probabilities.every(n=>n>=0&&n<=1));assert.ok(p.trainedThrough<p.date);assert.ok(!p.weightTrainedThrough||p.weightTrainedThrough<p.date);}
 const last=m.validation.joint.predictions.slice(-2);assert.equal(last[0].date,last[1].date);assert.equal(last[0].recentWeight,last[1].recentWeight);
});
test('adaptive weighting improves held-out synthetic stable and changing-rate scenarios over the former fixed blend',()=>{
 for(const scenario of ['stable','change','cycles']){
  const records=history(160).map((r,i)=>({...r,stats:{points:(scenario==='stable'?i%10<8:scenario==='change'?(i<80?i%10<9:i%10<2):(Math.floor(i/40)%2?i%10<2:i%10<9))?30:10}})),m=evaluateNbaLine(records,{stat:'points',line:25.5,asOf});let adaptive=0,fixed=0;
  for(const p of m.validation.predictions.slice(-60)){const prior=records.filter(r=>r.date<p.date),rate=window=>{const sample=prior.slice(-window);return (sample.filter(r=>r.stats.points>25.5).length+2)/(sample.length+4);};adaptive+=(p.predicted-p.actual)**2;fixed+=((rate(20)+rate(40))/2-p.actual)**2;}
  assert.ok(adaptive<fixed,scenario);assert.equal(m.calibrated,false);
 }
});
test('explicit in-progress and nonappearance records cannot enter the player model even on earlier dates',()=>{
 const records=history(),m=evaluateNbaLine([...records,{...records[0],id:'live',status:'in_progress',stats:{points:999}},{...records[1],id:'dnp',didNotPlay:true,stats:{points:0}}],{stat:'points',line:25.5,asOf});assert.equal(m.availableGames,records.length);assert.equal(m.rejectedRecords,2);
});
