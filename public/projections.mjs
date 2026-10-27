/** PogePicks v1.6.8–v1.6.9: transparent descriptive matchups and projection scenarios.
 * Does NOT purport to be a calibrated prediction of any future contest.
 */
import {outcome} from './analytics.mjs';
const ordered=rows=>[...(rows||[])].filter(r=>Number.isFinite(r.value)).sort((a,b)=>b.date.localeCompare(a.date));
const avg=arr=>arr.length?arr.reduce((s,v)=>s+v,0)/arr.length:null;
const quantile=(sorted,p)=>{
 if(!sorted.length)return null;
 const n=(sorted.length-1)*p,lo=Math.floor(n),hi=Math.ceil(n);
 return sorted[lo]+(sorted[hi]-sorted[lo])*(n-lo);
};
function calc(rows,line,direction){
 const a=ordered(rows),hits=a.map(r=>outcome(r.value,line,direction)).filter(r=>r==='hit').length,pushes=a.filter(r=>r.value===line).length;
 return {games:a.length,decided:a.length-pushes,hits,hitRate:a.length-pushes?hits/(a.length-pushes):null,average:avg(a.map(r=>r.value)),lastDate:a[0]?.date||null};
}
export function matchupHistory(rows,opponent,line,direction='over'){
 const all=calc(rows,line,direction),selected=String(opponent||'').trim().toUpperCase();
 if(!selected||selected==='ALL')return {available:false,reason:'Select an opponent to compare past meetings.',overall:all};
 const matching=ordered(rows).filter(r=>String(r.opponent||'').trim().toUpperCase()===selected);
 const against=calc(matching,line,direction);
 return {available:against.games>0,reason:against.games?'':'No historical games against this opponent in the loaded logs.',opponent:selected,overall:all,against,
   averageDifference:against.average===null||all.average===null?null:against.average-all.average,
   sparse:against.games<5,disclaimer:'Only the selected player’s past matchups; not an opponent defensive rating or a validated future prediction.'};
}
export function descriptiveProjection(rows,line,{multiplier=1,maxGames=20}={}){
 const recent=ordered(rows).slice(0,maxGames);const vals=recent.map(r=>r.value);
 if(vals.length<5||!Number.isFinite(multiplier)||multiplier<0.75||multiplier>1.25)return {available:false,games:vals.length,reason:vals.length<5?'At least 5 real game logs are required.':'Scenario multiplier must be between 0.75 and 1.25.'};
 const weights=vals.map((_,i)=>Math.exp(-i/7));
 const weighted=vals.reduce((s,v,i)=>s+v*weights[i],0)/weights.reduce((s,w)=>s+w,0);
 const sorted=[...vals].sort((a,b)=>a-b),last5=avg(vals.slice(0,5)),overall=avg(vals);
 const p25=quantile(sorted,.25),p75=quantile(sorted,.75);
 return {available:true,games:vals.length,weightedBaseline:weighted,scenario:weighted*multiplier,lowerObserved:p25,upperObserved:p75,mean:overall,last5,
   trend:last5-overall,margin:weighted*multiplier-line,multiplier,
   disclaimer:'Recency-weighted historical stat baseline; middle-50% band reflects past games, not a future prediction interval. Multiplier is a user assumption, not a minutes/injury model.'};
}
export function homeAwayHistory(rows,line,direction='over'){
 const known=ordered(rows).filter(r=>typeof r.home==='boolean');
 return {knownGames:known.length,home:calc(known.filter(r=>r.home),line,direction),away:calc(known.filter(r=>!r.home),line,direction)};
}
