/** Conservative research calculations. Descriptive estimates, not betting predictions. */
import {outcome} from './analytics.mjs';
export function americanToDecimal(odds){return !Number.isFinite(Number(odds))||Number(odds)===0?null:Number(odds)>0?1+Number(odds)/100:1+100/Math.abs(Number(odds));}
export function impliedProbability(odds){const decimal=americanToDecimal(odds);return decimal===null?null:1/decimal;}
export function noVigProb(over,under){const o=impliedProbability(over),u=impliedProbability(under);if(o===null||u===null)return null;return {over:o/(o+u),under:u/(o+u),hold:o+u-1};}
export function compareSameLine(outcomes,{participant,point,market}={}){
 const filtered=outcomes.filter(o=>String(o.participant).toLowerCase()===String(participant).toLowerCase()&&Number(o.point)===Number(point)&&o.market===market&&['over','under'].includes(String(o.side).toLowerCase())&&impliedProbability(o.price)!==null);
 const rows=filtered.map(o=>({...o,implied:impliedProbability(o.price),decimal:americanToDecimal(o.price)}));
 return rows.sort((a,b)=>a.side.localeCompare(b.side)||b.decimal-a.decimal);
}
/** Wilson score interval; not a validated future-game probability interval. */
export function wilson(hits,n,z=1.96){
 if(!n)return null;const p=hits/n,denom=1+z*z/n,center=(p+z*z/(2*n))/denom,margin=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/denom;
 return {low:Math.max(0,center-margin),high:Math.min(1,center+margin)};
}
export function researchEstimate(rows,target,direction='over'){
 const decided=rows.map(r=>outcome(r.value,target,direction)).filter(x=>x!=='push');
 const hits=decided.filter(x=>x==='hit').length,n=decided.length;
 return {games:rows.length,decided:n,hits,empirical:n?hits/n:null,smoothed:n?(hits+2)/(n+4):null,interval:wilson(hits,n),eligible:n>=20,disclaimer:'Descriptive rates, not calibrated next-game probabilities. Injuries, minutes, opponent and pace are not accounted for.'};
}
/** Walk-forward backtest without look-ahead. Oldest games come first.
 * A forecast at time t sees only [0..t-1]. Evaluates a fixed stat/line throughout the historical period.
 */
export function rollingBacktest(rows,target,direction='over',{minTrain=10}={}){
 const ordered=[...rows].sort((a,b)=>a.date.localeCompare(b.date));let h=0,n=0,sumBrier=0,sumLog=0,tested=0;
 const predictions=[];
 for(const r of ordered){
  const result=outcome(r.value,target,direction);
  if(n>=minTrain&&result!=='push'){
   const p=(h+2)/(n+4),actual=result==='hit'?1:0;
   sumBrier+=(p-actual)**2;sumLog+=-(actual*Math.log(p)+(1-actual)*Math.log(1-p));tested++;
   predictions.push({date:r.date,predicted:p,actual});
  }
  if(result!=='push'){n++;if(result==='hit')h++;}
 }
 return {tested,brier:tested?sumBrier/tested:null,logLoss:tested?sumLog/tested:null,predictions,calibrated:false,description:'Walk-forward baseline using an unchanged target; not proof of future predictive ability. Requires additional season-level holdout validation.'};
}
export const WATCHLIST_KEY='statedge_watchlist_v1';
export function parseWatchlist(raw){
 let arr;try{arr=typeof raw==='string'?JSON.parse(raw):raw;}catch{return [];}
 if(!Array.isArray(arr))return [];
 return arr.slice(0,60).filter(x=>x&&['NBA','NFL','MLB','NHL'].includes(x.sport)&&['over','under'].includes(x.direction)&&typeof x.entity==='string'&&x.entity.length<=100&&typeof x.stat==='string'&&/^[a-z_]{2,60}$/.test(x.stat)&&Number.isFinite(x.target)&&x.target>=0).map(x=>({sport:x.sport,team:x.team||'',entity:x.entity,stat:x.stat,target:x.target,direction:x.direction,addedAt:String(x.addedAt||'').slice(0,30)}));
}
export function addWatchItem(list,item){const result=parseWatchlist(list);const identity=x=>`${x.sport}|${x.entity}|${x.stat}|${x.target}|${x.direction}`;return [item,...result.filter(x=>identity(x)!==identity(item))].slice(0,50);}
/** Shrink player-vs-opponent history back toward the player's full recent history.
 * This is an exploratory scenario, NOT a validated matchup-adjusted forecast.
 * Requires at least 20 prior games overall and 3 against the selected opponent.
 */
export function opponentScenario(rows,target,direction,opponent,priorStrength=12){
 const all=researchEstimate(rows,target,direction);
 if(!opponent||opponent==='all')return {available:false,reason:'Select an opponent to explore prior meetings.'};
 const against=researchEstimate(rows.filter(r=>String(r.opponent).toUpperCase()===String(opponent).toUpperCase()),target,direction);
 if(all.decided<20||against.decided<3)return {available:false,reason:`Limited prior meetings (${against.decided} against ${opponent}; ${all.decided} overall). Requires at least 3 and 20, respectively.`,againstGames:against.decided};
 const adjusted=(against.hits+priorStrength*all.smoothed)/(against.decided+priorStrength);
 return {available:true,opponent,againstGames:against.decided,overallGames:all.decided,againstRate:against.empirical,scenario:adjusted,unvalidated:true};
}
