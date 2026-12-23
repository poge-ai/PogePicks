/**
 * +EV, arbitrage and cheat-sheet lists built from sportsbook prices already loaded in the page.
 *
 * "+EV" here means PRICE edge: the best book's price compared with the average no-vig price of the books that quoted the
 * same exact line. It is not a forecast of the result. An "arbitrage" is a pair of opposite sides, at the same line, at two
 * different books, whose break-even chances add to less than 100%. These are usually stale prices, mismatched rules or
 * limits, so every row says what to verify before acting.
 */
import {decimalOdds,americanOdds} from './combo.mjs';
import {quoteAge} from './freshness.mjs';
import {candidatesFrom,STAT_LABEL} from './parlay-bot.mjs';
import {norm} from './markets.mjs';

export const MAX_ROWS=60;
const fresh=(quote,now)=>['recent','aging'].includes(quoteAge(quote?.updatedAt,now).status);
const marketName=market=>STAT_LABEL[market]||String(market||'').replace(/^player_/,'').replace(/_/g,' ');

/** Lines whose best price beats the books' fair price, best first. Player props only (they have a fair consensus). */
export function plusEv(offers,{now=Date.now(),minEdge=0.005,market=null}={}){
  return candidatesFrom(offers,{now})
    .filter(c=>c.edge>=minEdge&&(!market||c.market===market))
    .sort((a,b)=>b.ev-a.ev||b.edge-a.edge||a.key.localeCompare(b.key))
    .slice(0,MAX_ROWS)
    .map(c=>({...c,marketLabel:marketName(c.market)}));
}

/**
 * Two-way arbitrage: best Over and best Under at the same line (props, totals), or the two moneyline sides, at different
 * books, both quotes fresh, same settlement. `stake` is split so either side returns the same amount.
 */
export function arbitrage(offers,{now=Date.now(),stake=100}={}){
  const groups=new Map();
  for(const offer of Array.isArray(offers)?offers:[]){
    const best=offer?.best;
    if(!best||!fresh(best,now)||decimalOdds(best.price)===null)continue;
    let key;
    if(['over','under'].includes(offer.side)&&Number.isFinite(offer.point))key=['ou',offer.eventId,offer.market,norm(offer.participant),offer.point,offer.settlement||''].join('|');
    else if(offer.side==='win'&&offer.market==='h2h')key=['ml',offer.eventId,offer.settlement||''].join('|');
    else continue;
    if(!groups.has(key))groups.set(key,[]);groups.get(key).push(offer);
  }
  const rows=[];
  for(const [key,list] of groups){
    let a,b;
    if(key.startsWith('ou|')){a=list.find(o=>o.side==='over');b=list.find(o=>o.side==='under');}
    else{const names=new Map(list.map(o=>[norm(o.participant),o]));if(names.size!==2)continue;[a,b]=[...names.values()];}
    if(!a||!b||a.best.bookmakerKey===b.best.bookmakerKey)continue;
    const da=decimalOdds(a.best.price),db=decimalOdds(b.best.price),total=1/da+1/db;
    if(!(total<1))continue;
    const stakeA=stake*(1/da)/total,stakeB=stake*(1/db)/total,payout=stakeA*da;
    rows.push({key,eventId:a.eventId,eventLabel:a.eventLabel||'',market:a.market,marketLabel:a.market==='h2h'?'Moneyline':a.market==='totals'?'Game total':marketName(a.market),
      participant:a.market==='h2h'?`${a.participant} / ${b.participant}`:a.participant,point:Number.isFinite(a.point)?a.point:null,
      legs:[a,b].map((o,i)=>({side:o.side,selection:o.participant,price:o.best.price,bookmaker:o.best.bookmaker||o.best.bookmakerKey,stake:i?stakeB:stakeA,updatedAt:o.best.updatedAt})),
      margin:1/total-1,profit:payout-stake,payout,stake,combinedBreakEven:total});
  }
  return rows.sort((x,y)=>y.margin-x.margin||x.key.localeCompare(y.key)).slice(0,MAX_ROWS);
}

/** Top few lines per market, for a quick scan. Same price-edge rule as plusEv. */
export function cheatSheet(offers,{now=Date.now(),perMarket=5}={}){
  const rows=plusEv(offers,{now,minEdge:0.0001}),by=new Map();
  for(const row of rows){if(!by.has(row.market))by.set(row.market,[]);if(by.get(row.market).length<perMarket)by.get(row.market).push(row);}
  return [...by].map(([market,list])=>({market,label:marketName(market),rows:list})).sort((a,b)=>a.label.localeCompare(b.label));
}

export const priceText=n=>{const v=Math.round(n);return `${v<0?'\u2212':'+'}${Math.abs(v)}`;};
export const arbWarning='Verify before acting: both lines and settlement rules must match exactly, prices move in seconds, and books can void or limit a leg. A stale quote is the most common cause of an apparent arbitrage.';
export {americanOdds};
