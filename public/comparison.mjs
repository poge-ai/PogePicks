/** Legacy exact-line helpers retained for compatibility; v1.9.1 pricing uses market-intelligence.mjs.
 * All prices are American; no cross-market/line comparisons or predictive claims.
 */
import {impliedProbability, noVigProb} from './research.mjs';
const norm = x => String(x ?? '').trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US');
const num = x => typeof x === 'number' && Number.isFinite(x) ? x : null;
const acceptablePrice = x => num(x)!==null && Math.abs(x)>=100 && x!==0;
const updated = x => {const time=Date.parse(x||'');return Number.isFinite(time)?time:null;};
export const usPrice=x=>!acceptablePrice(x)?'—':`${x>0?'+':''}${x}`;
export const percentagePoints=p=>p===null?'—':`${(100*p).toFixed(1)} pp`;
function orderedQuotes(outcomes,market){
 const dedup=new Map();
 for(const o of outcomes||[]){
  if(market && o.market!==market)continue;
  const side=norm(o.side),participant=String(o.participant||'').trim().replace(/\s+/g,' ');
  if(!['over','under'].includes(side)||!participant||!acceptablePrice(o.price)||num(o.point)===null||o.point<0)continue;
  const bookmakerKey=norm(o.bookmakerKey||o.bookmaker);
  if(!bookmakerKey)continue;
  const lineKey=JSON.stringify([norm(o.market),norm(participant),o.point,side,bookmakerKey]);
  const quote={...o,side,participant,bookmakerKey,implied:impliedProbability(o.price),updatedMs:updated(o.updatedAt)};
  const old=dedup.get(lineKey);
  // If duplicate provider quotes exist, use the most recently updated, not a stale higher number.
  if(!old||(quote.updatedMs??0)>(old.updatedMs??0)||((quote.updatedMs??0)===(old.updatedMs??0)&&o.price>old.price))dedup.set(lineKey,quote);
 }
 return [...dedup.values()];
}
export function bestOddsComparison(outcomes,market){
 const clean=orderedQuotes(outcomes,market),groups=new Map();
 for(const quote of clean){
  const key=JSON.stringify([norm(quote.market),norm(quote.participant),quote.point]);
  if(!groups.has(key))groups.set(key,{market:quote.market,participant:quote.participant,point:quote.point,over:[],under:[],pairs:new Map()});
  const group=groups.get(key);group[quote.side].push(quote);
  if(!group.pairs.has(quote.bookmakerKey))group.pairs.set(quote.bookmakerKey,{});
  group.pairs.get(quote.bookmakerKey)[quote.side]=quote;
 }
 const result=[];
 for(const group of groups.values()){
  const fair=[];
  for(const p of group.pairs.values())if(p.over&&p.under){const res=noVigProb(p.over.price,p.under.price);if(res)fair.push(res);}
  const fairOver=fair.length?fair.reduce((s,p)=>s+p.over,0)/fair.length:null;
  for(const side of ['over','under']){
   const quotes=group[side].sort((a,b)=>a.implied-b.implied||a.bookmaker.localeCompare(b.bookmaker));
   if(!quotes.length)continue;
   const worst=quotes.at(-1),best=quotes[0];
   const advantage=quotes.length>=2?worst.implied-best.implied:null;
   const ranking=quotes.map((q,i)=>({...q,rank:i+1,improvement:quotes.length>=2?worst.implied-q.implied:null}));
   result.push({key:JSON.stringify([norm(group.market),norm(group.participant),group.point,side]),market:group.market,participant:group.participant,point:group.point,side,
     best, worst,providers:quotes.length,advantage,ranking,noVigBooks:fair.length,noVigConsensus:fairOver===null?null:side==='over'?fairOver:1-fairOver,
     updatedAt:best.updatedAt||null});
  }
 }
 return result.sort((a,b)=>a.participant.localeCompare(b.participant)||a.point-b.point||a.side.localeCompare(b.side));
}
export function filterBestOdds(rows,{search='',side='both',sort='improvement'}={}){
 const q=norm(search);
 const filtered=rows.filter(r=>(side==='both'||r.side===side)&&(!q||norm(r.participant).includes(q)||norm(r.best.bookmaker).includes(q)));
 const alpha=(a,b)=>a.participant.localeCompare(b.participant)||a.point-b.point||a.side.localeCompare(b.side);
 if(sort==='price')return filtered.sort((a,b)=>a.best.implied-b.best.implied||alpha(a,b));
 if(sort==='providers')return filtered.sort((a,b)=>b.providers-a.providers||alpha(a,b));
 if(sort==='player')return filtered.sort(alpha);
 return filtered.sort((a,b)=>(b.advantage??-1)-(a.advantage??-1)||alpha(a,b));
}
function cell(value){let s=String(value??'');if(/^[\s]*[=+@-]/.test(s)&&!/^[-+]?\d+(?:\.\d+)?$/.test(s.trim()))s="'"+s;return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;}
export function comparisonCsv(groups,{sport='',marketLabel=''}={}){
 const lines=[['sport','player','market','line','side','rank','sportsbook','american_odds','break_even_percent','improvement_vs_worst_pp','provider_count','quote_updated_at','no_vig_market_percent']];
 for(const g of groups)for(const q of g.ranking)lines.push([sport,g.participant,marketLabel||g.market,g.point,g.side,q.rank,q.bookmaker,usPrice(q.price),(q.implied*100).toFixed(2),q.improvement===null?'':(q.improvement*100).toFixed(2),g.providers,q.updatedAt||'',g.noVigConsensus===null?'':(g.noVigConsensus*100).toFixed(2)]);
 return lines.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}
