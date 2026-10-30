/** Gamma-rate uncertainty for goals; chronological team-total checks are proxy validation. */
const score=(g,p)=>p==='HT'?g.halfTime:g.fullTime;
export function gammaPoissonTotals(mean,variance,line){
 if(!Number.isFinite(mean)||mean<0||mean>60||!Number.isFinite(variance)||variance<0||!Number.isFinite(line)||line<0||line>10||line*2!==Math.round(line*2))throw Error('Invalid predictive goal inputs.');
 const uncertain=mean>0&&variance>1e-12,shape=uncertain?mean*mean/variance:null,rate=uncertain?mean/variance:null;let term=uncertain?Math.exp(shape*Math.log(rate/(rate+1))):Math.exp(-mean),under=0,push=0;
 for(let n=0;n<=Math.ceil(line);n++){if(n<line)under+=term;else if(n===line)push=term;term*=uncertain?(n+shape)/((n+1)*(rate+1)):mean/(n+1);}
 under=Math.max(0,Math.min(1,under));push=Math.max(0,Math.min(1-under,push));return {under,push,over:Math.max(0,1-under-push),mean,rateVariance:variance,shape,rate,kind:uncertain?'Moment-matched Gamma-Poisson predictive mixture':'Fixed-rate Poisson'};
}
export function fitGoalTeam(games,id,period,venue){const valid=games.filter(g=>score(g,period)).slice(0,20),matches=valid.filter(g=>(g.home.id===id)===venue).slice(0,10),goals=(g,kind)=>score(g,period)[(g.home.id===id)===(kind==='for')?'home':'away'],prior=period==='FT'?2:1,avg=kind=>valid.length?(valid.reduce((sum,g)=>sum+goals(g,kind),0)+prior)/(valid.length+2):null,exposure=matches.length+5,shape=kind=>valid.length?matches.reduce((sum,g)=>sum+goals(g,kind),0)+5*avg(kind):null,attackShape=shape('for'),defenceShape=shape('against');return {games:valid.length,venueGames:matches.length,attack:attackShape===null?null:attackShape/exposure,defence:defenceShape===null?null:defenceShape/exposure,attackVariance:attackShape===null?null:attackShape/exposure**2,defenceVariance:defenceShape===null?null:defenceShape/exposure**2,exposure};}
const day=g=>g.date||g.startsAt.slice(0,10),key=g=>[day(g),g.home.id,g.away.id].join('|');
export function teamTotalReplay(homeGames,awayGames,event,{period,line,side}={}){
 const grouped=new Map();for(const [games,id] of [[homeGames,event.home.id],[awayGames,event.away.id]]){
  for(const current of games.filter(g=>score(g,period)).slice(0,12)){const actualGoals=score(current,period).home+score(current,period).away;if(actualGoals===line)continue;const prior=games.filter(g=>day(g)<day(current)),fit=fitGoalTeam(prior,id,period,current.home.id===id);if(fit.games<10||fit.venueGames<3)continue;
   const mean=fit.attack+fit.defence,variance=fit.attackVariance+fit.defenceVariance,p=gammaPoissonTotals(mean,variance,line),base=gammaPoissonTotals(mean,0,line),predicted=p[side]/(1-p.push),benchmark=base[side]/(1-base.push),actual=Number(side==='over'?actualGoals>line:actualGoals<line),entry={id:current.id,date:day(current),trainedThrough:prior.filter(g=>score(g,period)).map(day).sort().at(-1),trainingGames:fit.games,predicted,benchmark,actual},k=key(current);
   if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(entry);
  }
 }
 const predictions=[...grouped.values()].map(values=>({...values[0],predicted:values.reduce((s,v)=>s+v.predicted,0)/values.length,benchmark:values.reduce((s,v)=>s+v.benchmark,0)/values.length})).sort((a,b)=>a.date.localeCompare(b.date)),n=predictions.length,meanScore=field=>n?predictions.reduce((sum,p)=>sum+(p[field]-p.actual)**2,0)/n:null;
 return {kind:'Chronological team-total proxy replay; does not validate the full opponent-adjusted fixture forecast or betting profit',tested:n,ready:n>=6,brier:meanScore('predicted'),benchmarkBrier:meanScore('benchmark'),predictions,assumptions:'Each fold uses earlier calendar dates only, the selected period and today’s fixed line. Shared meetings count once.'};
}
