import {evidenceContext} from './evidence-context.mjs';
/** Experimental stationary NBA/NFL threshold model. Never labels its output calibrated. */
import {rankPlayerPicks} from './pick-ranking.mjs';
import {decimalOdds} from './combo.mjs';
export const GENERATOR_MODEL='nba-threshold-mixture-v4';
export const FOOTBALL_STATS={player_pass_yds:'pass_yds',player_rush_yds:'rush_yds',player_reception_yds:'rec_yds',player_receptions:'receptions',player_pass_tds:'pass_tds'};
export const MODEL_PROFILES={NBA:{sport:'NBA',model:'nba-threshold-mixture-v4',stats:['points','rebounds','assists','threes'],historyDays:730,maxHistory:200,window:40,recentWindow:20,minDecided:30,minRobust:15,replayTraining:20,minTests:10,maxAge:14},NFL:{sport:'NFL',model:'nfl-threshold-mixture-v4',stats:Object.values(FOOTBALL_STATS),historyDays:1095,maxHistory:80,window:16,recentWindow:8,minDecided:12,minRobust:6,replayTraining:8,minTests:6,maxAge:35}};
export const GENERATOR_STATS={player_points:'points',player_rebounds:'rebounds',player_assists:'assists',player_threes:'threes'};
export const BASEBALL_STATS={batter_hits:'hits',batter_total_bases:'total_bases',batter_rbis:'rbis',pitcher_strikeouts:'strikeouts',pitcher_outs:'pitcher_outs'};
export const HOCKEY_STATS={player_shots_on_goal:'shots_on_goal',player_goals:'goals',player_assists:'assists',player_points:'points',player_total_saves:'saves'};
MODEL_PROFILES.MLB={sport:'MLB',model:'mlb-threshold-mixture-v2',stats:Object.values(BASEBALL_STATS),historyDays:730,maxHistory:200,window:20,recentWindow:10,minDecided:15,minRobust:7,replayTraining:10,minTests:5,maxAge:21};
MODEL_PROFILES.NHL={sport:'NHL',model:'nhl-threshold-mixture-v2',stats:Object.values(HOCKEY_STATS),historyDays:730,maxHistory:200,window:40,recentWindow:20,minDecided:30,minRobust:15,replayTraining:20,minTests:10,maxAge:21};
export const GENERATOR_MARKETS={NBA:GENERATOR_STATS,NFL:FOOTBALL_STATS,MLB:BASEBALL_STATS,NHL:HOCKEY_STATS};
export const modelProfile=(league,stat)=>league==='MLB'&&['strikeouts','pitcher_outs'].includes(stat)?{...MODEL_PROFILES.MLB,model:'mlb-pitcher-threshold-mixture-v2',window:16,recentWindow:8,minDecided:12,minRobust:6,replayTraining:8,minTests:6}:MODEL_PROFILES[league];
const factorial=[0];
function logFactorial(n){for(let i=factorial.length;i<=n;i++)factorial[i]=factorial[i-1]+Math.log(i);return factorial[n];}
export function betaCdf(x,a,b){
 if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||b<1||a+b>250)throw Error('Unsupported beta parameters.');
 if(x<=0)return 0;if(x>=1)return 1;const n=a+b-1;let sum=0;
 for(let j=a;j<=n;j++)sum+=Math.exp(logFactorial(n)-logFactorial(j)-logFactorial(n-j)+j*Math.log(x)+(n-j)*Math.log1p(-x));
 return Math.min(1,Math.max(0,sum));
}
export function betaQuantile(p,a,b){if(p<=0)return 0;if(p>=1)return 1;let low=0,high=1;for(let i=0;i<55;i++){const middle=(low+high)/2;if(betaCdf(middle,a,b)<p)low=middle;else high=middle;}return (low+high)/2;}
function counts(rows,line,side){let wins=0,losses=0,pushes=0;for(const r of rows){if(r.value===line)pushes++;else if(side==='over'?r.value>line:r.value<line)wins++;else losses++;}const decided=wins+losses;return {games:rows.length,wins,losses,pushes,decided,hitRate:decided?wins/decided:null,average:rows.length?rows.reduce((s,r)=>s+r.value,0)/rows.length:null};}
function forecast(rows,line,side,profile,recentWeight=.5){const components=[profile.recentWindow,profile.window].map((window,i)=>{const n=counts(rows.slice(-window),line,side),probability=n.decided?(n.wins+2)/(n.decided+4):null,pushProbability=Number.isInteger(line)&&n.games?(n.pushes+1)/(n.games+5):0;return {window,weight:i===0?recentWeight:1-recentWeight,...n,conditionalProbability:probability,pushProbability,winProbability:n.games?(1-pushProbability)*(probability??.5):null};});if(!rows.length)return {probability:null,pushProbability:0,winProbability:null,components};const pushProbability=components.reduce((sum,c)=>sum+c.weight*c.pushProbability,0),winProbability=components.reduce((sum,c)=>sum+c.weight*(c.winProbability??.5),0);return {probability:components.some(c=>c.decided)?winProbability/(1-pushProbability):null,pushProbability,winProbability:components.some(c=>c.decided)?winProbability:null,components};}
// Prequential expert weights: each game's weights use only earlier observed outcomes.
// Keep both overlapping windows represented; these are not independent samples.
function learnedWeight(scores){
 if(!scores.length)return .5;
 const recent=scores.slice(-30),difference=recent.reduce((sum,s)=>sum+s[0]-s[1],0);
 return Math.max(.25,Math.min(.75,1/(1+Math.exp(Math.max(-50,Math.min(50,.5*difference))))));
}
function chronologicalForecast(rows,line,side,profile){
 const predictions=[],jointPredictions=[],scores=[];
 for(const date of [...new Set(rows.map(r=>r.date))]){
  const prior=rows.filter(r=>r.date<date),training=prior.slice(-profile.window);
  if(counts(training,line,side).decided<profile.replayTraining)continue;
  const weightTrainedThrough=jointPredictions.at(-1)?.date||null,weight=learnedWeight(scores),estimate=forecast(training,line,side,profile,weight),baseline=forecast(prior,line,side,{...profile,recentWindow:profile.maxHistory,window:profile.maxHistory}),dateScores=[];
  for(const current of rows.filter(r=>r.date===date)){
   const actual=current.value===line?'push':(side==='over'?current.value>line:current.value<line)?'win':'loss',index={win:0,push:1,loss:2}[actual];
   const vector=e=>[e.winProbability,e.pushProbability,1-e.winProbability-e.pushProbability],values=vector(estimate),benchmarkValues=vector(baseline);
   const componentScores=estimate.components.map(c=>-Math.log(Math.max(1e-12,[c.winProbability,c.pushProbability,1-c.winProbability-c.pushProbability][index])));
   dateScores.push(componentScores);
   const meta={date,trainingGames:training.length,trainedThrough:training.at(-1).date,recentWeight:weight,weightTrainedThrough};
   jointPredictions.push({...meta,actual,probabilities:values,benchmark:benchmarkValues,brier:values.reduce((sum,p,i)=>sum+(p-Number(i===index))**2,0),benchmarkBrier:benchmarkValues.reduce((sum,p,i)=>sum+(p-Number(i===index))**2,0)});
   if(actual!=='push')predictions.push({...meta,predicted:estimate.probability,benchmark:baseline.probability,actual:actual==='win'?1:0});
  }
  scores.push(...dateScores);
 }
 return {estimate:forecast(rows,line,side,profile,learnedWeight(scores)),predictions,jointPredictions,weight:learnedWeight(scores)};
}
function sample(records,{stat,asOf,profile}){
 const cutoff=new Date(asOf).toISOString().slice(0,10),start=new Date(Date.parse(asOf)-profile.historyDays*86400000).toISOString().slice(0,10),unique=new Map(),conflicts=new Set();let rejected=0;
 for(const r of records){const value=r?.stats?.[stat],date=r?.date;
  if(r?.didNotPlay===true||/^(?:in|pre|live|in.progress|scheduled|dnp|inactive|postponed|cancelled|suspended)$/i.test(String(r?.status||''))||typeof r?.id!=='string'||!r.id||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||date>=cutoff||date<start||!Number.isInteger(value)||value<(profile.sport==='NFL'&&stat.endsWith('_yds')?-100:0)||value>999){rejected++;continue;}
  const item={...r,value},old=unique.get(r.id);if(old&&(old.date!==date||old.value!==value||old.opponentId&&r.opponentId&&old.opponentId!==r.opponentId||typeof old.home==='boolean'&&typeof r.home==='boolean'&&old.home!==r.home))conflicts.add(r.id);unique.set(r.id,item);
 }
 for(const id of conflicts)unique.delete(id);
 return {rows:[...unique.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id)).slice(-profile.maxHistory),rejected,conflicts:conflicts.size};
}
export function evaluateThresholdLine(records,{stat,line,side='over',asOf=new Date().toISOString(),opponentId=null,home=null}={},profile=MODEL_PROFILES.NBA){
 if(!Array.isArray(records)||records.length>20000)throw Error(`Invalid ${profile.sport} history.`);
 if(!profile.stats.includes(stat)||!Number.isFinite(line)||line<0||line>999||!['over','under'].includes(side)||!Number.isFinite(Date.parse(asOf)))throw Error(`Invalid ${profile.sport} model input.`);
 const {rows,rejected,conflicts}=sample(records,{stat,asOf,profile}),training=rows.slice(-profile.window),n=counts(training,line,side),a=n.wins+2,b=n.losses+2;
 const baseProbability=n.decided?a/(a+b):null,baseInterval=n.decided?{low:betaQuantile(.025,a,b),high:betaQuantile(.975,a,b)}:null,replay=chronologicalForecast(rows,line,side,profile),estimate=replay.estimate,probability=estimate.probability,pushProbability=estimate.pushProbability;
 const componentIntervals=estimate.components.filter(c=>c.decided).map(c=>({low:betaQuantile(.025,c.wins+2,c.losses+2),high:betaQuantile(.975,c.wins+2,c.losses+2)})),interval=componentIntervals.length?{low:Math.min(...componentIntervals.map(c=>c.low)),high:Math.max(...componentIntervals.map(c=>c.high))}:null;
 const {predictions,jointPredictions}=replay;
 const tested=predictions.length,brier=tested?predictions.reduce((s,p)=>s+(p.predicted-p.actual)**2,0)/tested:null,logLoss=tested?predictions.reduce((s,p)=>s-(p.actual*Math.log(p.predicted)+(1-p.actual)*Math.log1p(-p.predicted)),0)/tested:null;
 const replayScore=items=>({tested:items.length,brier:items.length?items.reduce((sum,p)=>sum+(p.predicted-p.actual)**2,0)/items.length:null,benchmarkBrier:items.length?items.reduce((sum,p)=>sum+(p.benchmark-p.actual)**2,0)/items.length:null});
 const recentReplay=replayScore(predictions.slice(-20)),folds=[];
 for(let i=Math.max(0,predictions.length-30);i<predictions.length;i+=10){const items=predictions.slice(i,i+10);folds.push({...replayScore(items),from:items[0].date,through:items.at(-1).date});}
 const benchmarkBrier=replayScore(predictions).benchmarkBrier;
 const horizons=[profile.recentWindow,profile.window].map(window=>{const n=counts(rows.slice(-window),line,side),a=n.wins+2,b=n.losses+2;return {window,...n,a,b,pushProbability:Number.isInteger(line)&&n.games?(n.pushes+1)/(n.games+5):0,probability:n.decided?a/(a+b):null,interval:n.decided?{low:betaQuantile(.025,a,b),high:betaQuantile(.975,a,b)}:null};});
 const robustness={horizons,ready:horizons.every(h=>h.decided>=profile.minRobust),lowerProbability:horizons.every(h=>h.decided>=profile.minRobust)?Math.min(...horizons.map(h=>h.interval.low)):null,estimateSpread:horizons.every(h=>h.probability!==null)?Math.abs(horizons[0].probability-horizons[1].probability):null};
 const calibrationBins=[[0,1/3],[1/3,2/3],[2/3,1]].map(([low,high],i)=>{const values=predictions.filter(p=>p.predicted>=low&&(p.predicted<high||i===2&&p.predicted===1));return {low,high,count:values.length,predicted:values.length?values.reduce((s,p)=>s+p.predicted,0)/values.length:null,observed:values.length?values.reduce((s,p)=>s+p.actual,0)/values.length:null};});
 const recentMinutes=training.slice(-5).map(r=>r.minutes).filter(Number.isFinite),priorMinutes=training.slice(-20,-5).map(r=>r.minutes).filter(Number.isFinite),mean=values=>values.reduce((s,n)=>s+n,0)/values.length;
 const minutesChange=recentMinutes.length>=3&&priorMinutes.length>=5&&mean(priorMinutes)>0?mean(recentMinutes)/mean(priorMinutes)-1:null;
 const ageDays=rows.length?(Date.parse(asOf)-Date.parse(rows.at(-1).date+'T00:00:00Z'))/86400000:null;
 const opportunityField=profile.sport==='NFL'?({pass_yds:'attempts',pass_tds:'attempts',rush_yds:'carries',rec_yds:'targets',receptions:'targets'}[stat]):profile.sport==='NBA'?({points:'field_goal_attempts',threes:'three_point_attempts'}[stat]||null):profile.sport==='MLB'?(['strikeouts','pitcher_outs'].includes(stat)?'batters_faced':'plate_appearances'):profile.sport==='NHL'&&stat==='saves'?'shots_faced':null;
 const opportunityValues=list=>list.map(r=>r.opportunity?.[opportunityField]).filter(v=>Number.isFinite(v)&&v>=0),recentOpportunity=opportunityValues(training.slice(-3)),priorOpportunity=opportunityValues(training.slice(-16,-3)),opportunity={field:opportunityField,available:recentOpportunity.length>=3&&priorOpportunity.length>=5,recentGames:recentOpportunity.length,priorGames:priorOpportunity.length,recentMean:recentOpportunity.length?mean(recentOpportunity):null,priorMean:priorOpportunity.length?mean(priorOpportunity):null};
 opportunity.change=opportunity.available&&opportunity.priorMean>0?opportunity.recentMean/opportunity.priorMean-1:null;
 const context=evidenceContext(records,{asOf,stat}),recentCoverage=context.coverage.find(c=>c.stat===stat);
 const reasons=[];if(recentCoverage?.recentTotal>=5&&recentCoverage.recentRecorded<4)reasons.push('The selected statistic is missing in more than one of the latest five recorded appearances.');if(n.decided<profile.minDecided)reasons.push(`Needs at least ${profile.minDecided} decided games in the latest ${profile.window} stat records.`);if(tested<profile.minTests)reasons.push(`Needs at least ${profile.minTests} chronological test outcomes after the initial ${profile.replayTraining}-game training sample.`);if(ageDays===null||ageDays>profile.maxAge)reasons.push(`No recorded appearance in the last ${profile.maxAge} days.`);if(brier!==null&&brier>.25)reasons.push('Historical probability errors exceed the neutral 50% benchmark.');if(minutesChange!==null&&Math.abs(minutesChange)>.25)reasons.push('Recent recorded minutes changed by more than 25%; role needs review.');if(conflicts)reasons.push('Conflicting game records require review.');if(recentReplay.tested>=profile.minTests&&(recentReplay.brier>.25||recentReplay.brier>recentReplay.benchmarkBrier+.02))reasons.push('Recent chronological replay underperforms the neutral or expanding-history baseline.');if(robustness.estimateSpread!==null&&robustness.estimateSpread>.15)reasons.push(`The recent ${profile.recentWindow}-game and ${profile.window}-game estimates differ by more than 15 percentage points.`);
 if(opportunity.available&&(opportunity.recentMean===0||opportunity.priorMean===0&&opportunity.recentMean>0||Math.abs(opportunity.change??0)>.5))reasons.push('Recorded recent '+opportunityField.replaceAll('_',' ')+' changed by more than 50%, emerged from zero or fell to zero; player role needs review.');
 return {context,model:profile.model,league:profile.sport,calibrated:false,parameters:{trainingWindow:profile.window,minTrainingForReplay:profile.replayTraining,priorWins:2,priorLosses:2,maxHistoryGames:profile.maxHistory,historyDays:profile.historyDays,forecast:'Prior-only log-score weighted recent/long joint win-loss-push mixture',recentWeight:replay.weight,weightLearning:{window:30,learningRate:.5,minRecentWeight:.25,maxRecentWeight:.75,objective:'Earlier-game joint win/push/loss log loss'},intervalKind:'Outer envelope of component 95% Beta rate intervals; not a calibrated forecast interval',robustnessWindows:[profile.recentWindow,profile.window],minRobustDecided:profile.minRobust,recentReplayWindow:20,baselineTolerance:.02,maxWindowDifference:.15},probability,interval,pushProbability,baseProbability,baseInterval,forecast:estimate,winProbability:estimate.winProbability,training:n,availableGames:rows.length,latestGame:rows.at(-1)?.date||null,rejectedRecords:rejected,conflictingGames:conflicts,
  windows:{l5:counts(rows.slice(-5),line,side),l10:counts(rows.slice(-10),line,side),l20:counts(rows.slice(-20),line,side)},
  matchup:{opponentId,headToHead:counts(rows.filter(r=>opponentId&&r.opponentId===opponentId).slice(-20),line,side),location:counts(rows.filter(r=>typeof home==='boolean'&&r.home===home).slice(-20),line,side),minutesChange,opportunity},
  robustness,validation:{joint:{tested:jointPredictions.length,brier:jointPredictions.length?jointPredictions.reduce((s,p)=>s+p.brier,0)/jointPredictions.length:null,benchmarkBrier:jointPredictions.length?jointPredictions.reduce((s,p)=>s+p.benchmarkBrier,0)/jointPredictions.length:null,predictions:jointPredictions,kind:'Three-outcome Brier score, including pushes; lower is better. Not comparable to binary 0.250.'},tested,brier,benchmarkBrier,recent:recentReplay,folds,logLoss,calibrationBins,predictions,kind:'Chronological replay of today’s fixed line; no historical betting prices or profit validation.'},
  evidenceReady:reasons.length===0,reasons,chart:training.slice(-20),evidence:rows.map(r=>({id:r.id,date:r.date,value:r.value,opponentId:r.opponentId||null,home:r.home??null,minutes:r.minutes??null,opportunity:r.opportunity||null })),assumptions:[`Prior-only adaptive rates blended across ${profile.recentWindow}/${profile.window} available records; overlapping-window checks are engineering screens, not validation of accuracy.`,profile.sport==='NFL'?'No verified injuries, depth chart, snap share or next-game opportunity adjustment.':profile.sport==='MLB'?'No verified starting lineup, plate appearances, pitcher role or weather adjustment.':profile.sport==='NHL'?'No verified lineup, starting-goalie status or next-game ice-time adjustment.':'No verified injury, lineup, pace or next-game minutes adjustment.','Model-rate uncertainty does not cover all changes in next-game conditions.']};
}
export function lineValue(model,price,commission=null){
 const decimal=decimalOdds(price);if(decimal===null)throw Error('Invalid American odds.');
 if(commission!==null&&(!Number.isFinite(commission)||commission<0||commission>30))throw Error('Invalid profit commission.');
 const robustLower=model.robustness?model.robustness.lowerProbability:model.interval?.low;
 const known=commission!==null,profit=(decimal-1)*(1-(commission||0)/100),breakEven=1/(1+profit),decided=1-model.pushProbability;
 return {decimal,commission,feeKnown:known,breakEven,grossBreakEven:1/decimal,edge:known&&model.probability!==null?model.probability-breakEven:null,
  expectedReturn:known&&model.probability!==null?decided*(model.probability*profit-(1-model.probability)):null,
  conservativeReturn:known&&model.interval?decided*(model.interval.low*profit-(1-model.interval.low)):null,
  robustConservativeReturn:known&&Number.isFinite(robustLower)?model.forecast?Math.min(...model.robustness.horizons.map(h=>(1-h.pushProbability)*(h.interval.low*profit-(1-h.interval.low)))):decided*(robustLower*profit-(1-robustLower)):null,
  posteriorSupport:known&&model.robustness?.ready?Math.min(...model.robustness.horizons.map(h=>1-betaCdf(breakEven,h.a,h.b))):null};
}
export function researchShortlist(candidates,limit=3,mode='value'){return rankPlayerPicks(candidates,{mode,limit});}

export const evaluateNbaLine=(records,options)=>evaluateThresholdLine(records,options,MODEL_PROFILES.NBA);
export const evaluateFootballLine=(records,options)=>evaluateThresholdLine(records,options,MODEL_PROFILES.NFL);

export function roleRecords(league,stat,records){if(league==='MLB'){const pitching=['strikeouts','pitcher_outs'].includes(stat),fields=pitching?['strikeouts','pitcher_outs']:['hits','total_bases','rbis'];return records.filter(r=>r.roles?.includes(pitching?'pitching':'hitting')||fields.some(f=>Object.hasOwn(r.stats||{},f)));}if(league==='NHL')return records.filter(r=>stat==='saves'?Object.hasOwn(r.stats||{},'saves'):['shots_on_goal','goals','assists','points'].some(f=>Object.hasOwn(r.stats||{},f))).map(r=>({...r,minutes:r.roles?.length?r.roleMinutes?.[stat==='saves'?'goalie':'skater']??null:r.minutes}));return records;}
export const evaluateLeagueLine=(league,records,options)=>{const result=evaluateThresholdLine(roleRecords(league,options.stat,records),options,modelProfile(league,options.stat));result.parameters.appearanceScope=league==='MLB'?['strikeouts','pitcher_outs'].includes(options.stat)?'Recorded pitching appearances':'Recorded batting appearances':league==='NHL'&&options.stat==='saves'?'Recorded goalie appearances':'Recorded player appearances';return result;};
