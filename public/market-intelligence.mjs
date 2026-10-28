import {impliedProbability} from './research.mjs';
import {americanOdds} from './combo.mjs';
import {quoteAge} from './freshness.mjs';
import {norm,validPrice,quoteContract,selectionLabel} from './markets.mjs';

export function marketOffers(outcomes,{freshOnly=true,now=Date.now()}={}){
  const all=new Map(),ambiguous=new Set();let rejected=0;
  for(const raw of outcomes){
    if(!validPrice(raw.price)||!raw.participant||!raw.bookmakerKey||!['over','under','win','spread'].includes(raw.side)||
      raw.side==='win'&&(raw.market!=='h2h'||raw.point!==null)||raw.side==='spread'&&raw.market!=='spreads'||
      raw.side!=='win'&&(!Number.isFinite(raw.point)||Math.abs(raw.point)>=10000)||['over','under'].includes(raw.side)&&raw.point<0){rejected++;continue;}
    const quote={...raw,bookmaker:typeof raw.bookmaker==='string'&&raw.bookmaker?raw.bookmaker:raw.bookmakerKey,implied:impliedProbability(raw.price),age:quoteAge(raw.updatedAt,now)};
    const key=quoteContract(quote)+':'+raw.bookmakerKey;
    const previous=all.get(key),time=Date.parse(raw.updatedAt)||0,old=Date.parse(previous?.updatedAt)||0;
    if(!previous||time>old){all.set(key,quote);ambiguous.delete(key);}
    else if(time===old&&raw.price!==previous.price)ambiguous.add(key);
  }
  for(const key of ambiguous){all.delete(key);rejected++;}
  const allQuotes=[...all.values()];
  const quotes=allQuotes.filter(q=>!freshOnly||['recent','aging'].includes(q.age.status));
  // Normalize complete, synchronized, same-book pairs only. Unknown/stale times do not qualify.
  const pairs=new Map();
  for(const quote of quotes){
    if(!['recent','aging'].includes(quote.age.status))continue;
    const key=JSON.stringify([quote.sport,quote.eventId,quote.bookmakerKey,quote.market,quote.pairKey]);
    if(!pairs.has(key))pairs.set(key,[]);pairs.get(key).push(quote);
  }
  for(const pair of pairs.values()){
    const first=pair[0],times=pair.map(q=>Date.parse(q.updatedAt));
    if(pair.length!==first.expectedCount||Math.max(...times)-Math.min(...times)>120000)continue;
    if(first.side==='win'){
      const names=pair.map(q=>norm(q.participant)).sort();
      if(JSON.stringify(names)!==JSON.stringify(first.expectedSelections)||pair.some(q=>q.settlement!==first.settlement))continue;
    }else if(first.side==='spread'){
      if(norm(pair[0].participant)===norm(pair[1].participant)||Math.abs(pair[0].point+pair[1].point)>1e-8)continue;
    }else if(new Set(pair.map(q=>q.side)).size!==2)continue;
    const sum=pair.reduce((value,q)=>value+q.implied,0);
    for(const q of pair){q.noVigProbability=q.implied/sum;q.noVigPrice=americanOdds(1/q.noVigProbability);q.bookOverround=sum-1;}
  }
  const groups=new Map();
  for(const quote of quotes){const key=quoteContract(quote);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(quote);}
  const offers=[];
  for(const [key,group] of groups){
    const ranking=group.sort((a,b)=>a.implied-b.implied||a.bookmaker.localeCompare(b.bookmaker));
    const best=ranking[0],worst=ranking.at(-1),fair=ranking.filter(q=>Number.isFinite(q.noVigProbability));
    const noVigConsensus=fair.length?fair.reduce((s,q)=>s+q.noVigProbability,0)/fair.length:null;
    offers.push({key,market:best.market,participant:best.participant,point:best.point,side:best.side,settlement:best.settlement,
      best,worst,providers:ranking.length,advantage:ranking.length>1?worst.implied-best.implied:null,
      ranking:ranking.map((q,i)=>({...q,rank:i+1,improvement:ranking.length>1?worst.implied-q.implied:null})),
      noVigBooks:fair.length,noVigConsensus,noVigPrice:noVigConsensus===null?null:americanOdds(1/noVigConsensus),updatedAt:best.updatedAt});
  }
  // A better threshold is comparable only at the SAME offered price and settlement.
  for(const offer of offers){
    if(offer.point===null)continue;
    const comparable=quotes.filter(other=>other.sport===offer.best.sport&&other.eventId===offer.best.eventId&&other.market===offer.market&&norm(other.participant)===norm(offer.participant)&&other.side===offer.side&&other.settlement===offer.settlement&&Math.abs(other.implied-offer.best.implied)<1e-12);
    if(comparable.length<2)continue;
    const preferred=offer.side==='over'?Math.min(...comparable.map(o=>o.point)):Math.max(...comparable.map(o=>o.point));
    offer.bestLineAtPrice=offer.point===preferred;
  }
  return {offers,allQuotes,excluded:allQuotes.length-quotes.length,rejected};
}
export function movementSeries(history){
  const groups=new Map();
  for(const row of history){
    const key=JSON.stringify([row.bookmakerKey,quoteContract(row,{includeLine:false})]);
    if(!groups.has(key))groups.set(key,{key,bookmaker:row.bookmaker,participant:row.participant,side:row.side,market:row.market,settlement:row.settlement,points:[]});
    groups.get(key).points.push(row);
  }
  return [...groups.values()].map(group=>({...group,points:group.points.sort((a,b)=>a.observedAt.localeCompare(b.observedAt))}));
}
const csvCell=value=>{let s=String(value??'');if(/^[\s]*[=+@-]/.test(s)&&!/^[-+]?\d+(?:\.\d+)?$/.test(s.trim()))s="'"+s;return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;};
export function marketCsv(offers){
  const rows=[['sport','event_id','market','selection','line','settlement','rank','bookmaker','american_odds','quote_updated_at','freshness','break_even_percent','same_book_no_vig_percent','same_book_fair_american','same_book_overround_percent']];
  for(const o of offers)for(const q of o.ranking)rows.push([q.sport,q.eventId,q.market,`${q.participant} ${selectionLabel(q)}`,q.point,q.settlement,q.rank,q.bookmaker,q.price,q.updatedAt,q.age.status,(100*q.implied).toFixed(3),q.noVigProbability==null?'':(100*q.noVigProbability).toFixed(3),q.noVigPrice==null?'':Math.round(q.noVigPrice),q.bookOverround==null?'':(100*q.bookOverround).toFixed(3)]);
  return rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
