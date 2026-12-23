/**
 * Parlay bot: turns a plain-English request into a parlay built from the sportsbook prices already loaded in the app.
 *
 * It is rule-based. It does not call an AI model and it invents nothing: every leg is a real quote the user loaded, and every
 * number comes from those quotes. The only "edge" it knows about is PRICE edge: how much better the best book's price is than
 * the average no-vig (margin-removed) price across the books that quoted that exact line. That is not a forecast of the result.
 */
import {decimalOdds,americanOdds} from './combo.mjs';
import {quoteAge} from './freshness.mjs';
import {exactKey,looseKey} from './player-name.mjs';

export const MIN_LEGS=2;
export const MAX_BOT_LEGS=8;
export const DEFAULT_LEGS=3;
export const STRONG_EDGE=0.03;

export const STAT_WORDS=[
  ['player_points_rebounds_assists',/\b(pra|points?\s*(?:\+|,|and|&)?\s*rebounds?\s*(?:\+|,|and|&)?\s*assists?)\b/i,'points + rebounds + assists'],
  ['player_threes',/\b(threes?|3s|3['’]?s|3\s*-?\s*(?:pt|point)(?:ers?|s)?|3pm|triples?)\b/i,'3-pointers'],
  ['player_rebounds',/\b(rebounds?|boards?|rebs?)\b/i,'rebounds'],
  ['player_assists',/\b(assists?|dimes?|asts?)\b/i,'assists'],
  ['player_points',/\b(points?|pts)\b/i,'points']
];
export const STAT_LABEL=Object.fromEntries(STAT_WORDS.map(([key,,label])=>[key,label]));
const NUMBER_WORDS={two:2,three:3,four:4,five:5,six:6,seven:7,eight:8};

const pct=value=>`${(value*100).toFixed(1)}%`;
const pointsText=value=>`${(Math.abs(value)*100).toFixed(1)}%`;
const priceText=value=>{const n=Math.round(value);return `${n<0?'\u2212':'+'}${Math.abs(n)}`;};
const clampLegs=n=>Math.min(MAX_BOT_LEGS,Math.max(MIN_LEGS,n));

/** What the user asked for. Unknown words are ignored; nothing is guessed. */
export function parseAsk(text){
  const raw=String(text??'').slice(0,400);
  const lower=raw.toLowerCase();
  let stat=null;for(const [key,pattern] of STAT_WORDS)if(pattern.test(raw)){stat=key;break;}
  let legs=null;
  const digits=/\b(\d{1,2})\s*[- ]?\s*(?:leg|pick|play|team|man)s?\b/i.exec(raw)||/\b(?:with|of|make|build(?: me)?(?: a)?)\s+(\d{1,2})\b/i.exec(raw);
  if(digits)legs=Number(digits[1]);
  else{const word=new RegExp(`\\b(${Object.keys(NUMBER_WORDS).join('|')})\\s*[- ]?\\s*(?:leg|pick|play|team|man)s?\\b`,'i').exec(raw);if(word)legs=NUMBER_WORDS[word[1].toLowerCase()];}
  const side=/\bunders?\b/i.test(raw)?'under':/\bovers?\b/i.test(raw)?'over':null;
  const lineMatch=/\b(\d{1,3}(?:\.\d)?)\b(?!\s*[- ]?\s*(?:leg|pick|play))/.exec(raw.replace(/\b\d{1,2}\s*[- ]?\s*(?:leg|pick|play|team|man)s?\b/ig,''));
  const line=lineMatch&&/\.5$/.test(lineMatch[1])?Number(lineMatch[1]):lineMatch&&/^\d+$/.test(lineMatch[1])&&side?Number(lineMatch[1]):null;
  const parlay=/\b(parlay|combo|slip|ticket|build|accumulator|acca)\b/i.test(raw);
  const risk=/\b(safe|safest|conservative|lock|likely|high\s*hit)\b/i.test(raw)?'safe':/\b(long\s*shot|longshot|risky|big\s*payout|high\s*payout|moonshot)\b/i.test(raw)?'long':'value';
  const intent=parlay?'parlay':(side&&line!==null)||/\b(worth|should i|good bet|look)\b/i.test(lower)?'check':'best';
  return {raw,intent,stat,legs:legs===null?null:clampLegs(legs),legsRequested:legs,side,line,risk};
}

/** Normalised, still-fresh over/under player quotes with a known fair (no-vig) price. */
export function candidatesFrom(pool,{now=Date.now()}={}){
  const out=[];
  for(const offer of Array.isArray(pool)?pool:[]){
    const best=offer?.best;
    if(!best||!['over','under'].includes(offer.side)||!/^player_/.test(String(offer.market||'')))continue;
    if(!Number.isFinite(offer.point)||!Number.isFinite(best.implied)||!Number.isFinite(best.price))continue;
    if(!offer.participant||decimalOdds(best.price)===null)continue;
    if(!Number.isFinite(offer.noVigConsensus)||!(offer.noVigConsensus>0&&offer.noVigConsensus<1))continue;
    if(!['recent','aging'].includes(quoteAge(best.updatedAt||offer.updatedAt,now).status))continue;
    const fair=offer.noVigConsensus,decimal=decimalOdds(best.price);
    out.push({key:`${offer.eventId||best.eventId||''}|${offer.key}`,eventId:String(offer.eventId||best.eventId||''),eventLabel:offer.eventLabel||'',
      participant:offer.participant,market:offer.market,point:offer.point,side:offer.side,
      price:best.price,bookmaker:best.bookmaker||best.bookmakerKey||'',implied:best.implied,decimal,
      fair,fairBooks:offer.noVigBooks||0,books:offer.providers||1,edge:fair-best.implied,ev:fair*decimal-1,updatedAt:best.updatedAt||offer.updatedAt});
  }
  return out;
}

export function edgeLabel(edge){
  return edge>=STRONG_EDGE?'Strong price edge':edge>=0.01?'Price edge':edge>0?'Small price edge':'No price edge';
}

const label=c=>`${c.participant} ${c.side} ${c.point} ${STAT_LABEL[c.market]||c.market.replace(/^player_/,'').replace(/_/g,' ')}`;
export const pickText=label;

/** Finds the one player the text is about. Full name first, then a unique last name. Returns {player} or {ambiguous:[...]}. */
export function findPlayer(text,candidates){
  const names=[...new Set(candidates.map(c=>c.participant))];
  const haystack=exactKey(text),words=String(text).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const full=names.filter(name=>exactKey(name).length>=5&&haystack.includes(exactKey(name))||haystack.includes(looseKey(name))&&looseKey(name).length>=7);
  if(full.length===1)return {player:full[0]};
  if(full.length>1)return {ambiguous:full};
  const last=name=>{const parts=String(name).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\.?$/,'').trim().split(/[^a-z0-9]+/).filter(Boolean);return parts.at(-1)||'';};
  const hits=names.filter(name=>last(name).length>=4&&words.includes(last(name)));
  if(hits.length===1)return {player:hits[0]};
  if(hits.length>1)return {ambiguous:hits};
  return {};
}

function parlayMath(legs){
  const decimal=legs.reduce((p,l)=>p*l.decimal,1),fair=legs.reduce((p,l)=>p*l.fair,1);
  return {decimal,american:americanOdds(decimal),breakEven:1/decimal,fairChance:fair,edge:fair-1/decimal,ev:fair*decimal-1};
}

/**
 * Picks legs. Rules, in order:
 *  - one leg per player (never both sides or two lines for the same player);
 *  - a requested player is always included, with a warning if the price has no edge;
 *  - other legs need a positive price edge ("value"), or a high fair chance ("safe"), or a big price ("long");
 *  - legs from different games first; a second leg from one game only when there are not enough games, and that is flagged;
 *  - fewer legs than asked is returned as-is (with the reason) rather than padding with bad prices.
 */
export function buildParlay(candidates,{legs=DEFAULT_LEGS,stat=null,player=null,side=null,risk='value',fallback=true}={}){
  const want=clampLegs(legs),warnings=[],picked=[],usedPlayers=new Set(),perGame=new Map();
  let pool=candidates.filter(c=>(!stat||c.market===stat)&&(!side||c.side===side));
  const byEdge=(a,b)=>b.edge-a.edge||b.fair-a.fair||a.key.localeCompare(b.key);
  const byChance=(a,b)=>b.fair-a.fair||b.edge-a.edge||a.key.localeCompare(b.key);
  const byPrice=(a,b)=>b.decimal-a.decimal||b.edge-a.edge||a.key.localeCompare(b.key);
  const eligible=pool.filter(c=>risk==='safe'?c.fair>=0.6&&c.edge>-0.005:risk==='long'?c.edge>0&&c.fair<0.5&&c.fair>=0.2:c.edge>0&&c.fair>=0.35);
  const order=risk==='safe'?byChance:risk==='long'?byPrice:byEdge;
  const take=c=>{picked.push(c);usedPlayers.add(exactKey(c.participant));perGame.set(c.eventId,(perGame.get(c.eventId)||0)+1);};
  if(player){
    const mine=candidates.filter(c=>exactKey(c.participant)===exactKey(player)&&(!stat||c.market===stat)&&(!side||c.side===side)).sort(byEdge);
    if(!mine.length)warnings.push(`No fresh priced ${stat?STAT_LABEL[stat]+' ':''}lines for ${player} are loaded, so he could not be included.`);
    else{take(mine[0]);if(mine[0].edge<=0)warnings.push(`${player}\u2019s best price has no edge over the books\u2019 fair price. He is included because you asked.`);}
  }
  const games=new Set(eligible.map(c=>c.eventId));
  for(const pass of [1,2]){
    const maxPerGame=pass===1?1:2;
    for(const c of [...eligible].sort(order)){
      if(picked.length>=want)break;
      if(usedPlayers.has(exactKey(c.participant)))continue;
      if((perGame.get(c.eventId)||0)>=maxPerGame)continue;
      if(pass===2&&!warnings.some(w=>/same game/.test(w)))warnings.push('Two legs come from the same game. Same-game legs are correlated, so the combined chance below is less reliable and the book may price or refuse them differently.');
      take(c);
    }
    if(picked.length>=want)break;
  }
  // Nothing is priced better than the books' fair price (often because only one book is loaded). Rather than stop,
  // offer the most likely legs, flagged as having no price edge. Only when a parlay could not otherwise be formed.
  let usedFallback=false;
  if(fallback&&risk==='value'&&picked.length<MIN_LEGS){
    const have=new Set(picked.map(c=>c.key));
    for(const pass of [1,2]){
      for(const c of [...pool.filter(c=>c.fair>=0.5&&!have.has(c.key))].sort(byChance)){
        if(picked.length>=want)break;
        if(usedPlayers.has(exactKey(c.participant)))continue;
        if((perGame.get(c.eventId)||0)>=(pass===1?1:2))continue;
        take({...c,fallback:true});usedFallback=true;
      }
      if(picked.length>=want)break;
    }
    if(usedFallback){
      const books=Math.max(0,...pool.map(c=>c.books||0));
      warnings.push(`No loaded line is priced better than the books\u2019 fair price, so these are simply the most likely legs. At these prices a parlay loses money over time.${books<2?' Only one book is quoted, so price edges cannot be measured: load US sportsbooks (not just one source) to find real edges.':''}`);
    }
  }
  if(!usedFallback&&picked.length<want){
    const why=risk==='safe'?'with a fair chance of at least 60%':risk==='long'?'with a real price edge and a bigger payout':'with a price better than the books\u2019 fair price';
    warnings.push(`Only ${picked.length} fresh leg${picked.length===1?'':'s'} ${why} ${picked.length===1?'was':'were'} found in the odds you have loaded (${games.size} game${games.size===1?'':'s'}). Load more games or markets to widen the pool.`);
  }
  if(picked.length<MIN_LEGS)return {ok:false,legs:picked,want,warnings};
  return {ok:true,legs:picked,want,math:parlayMath(picked),warnings};
}

function describeLeg(c){
  const book=c.bookmaker?` at ${c.bookmaker}`:'';
  return `${label(c)} ${priceText(c.price)}${book}: ${edgeLabel(c.edge).toLowerCase()} (${c.edge>0?pointsText(c.edge)+' better':'no better'} than the fair price)`;
}

/** The whole reply to one message. Returns plain data; the view decides how to draw it. */
export function answer(text,pool,{now=Date.now()}={}){
  const ask=parseAsk(text),candidates=candidatesFrom(pool,{now});
  const loaded=new Set(candidates.map(c=>c.eventId)).size;
  if(!String(text||'').trim())return {kind:'note',lines:['Ask me for a parlay, the best plays, or whether a specific prop is worth a look.']};
  if(!candidates.length)return {kind:'note',lines:['I have no fresh player prop prices to work with yet.','Pick a game, choose a player market (points, rebounds, assists or 3-pointers), press \u201cGet current odds\u201d, then ask again. I only use prices that are less than 20 minutes old and quoted by at least one book with both sides.']};
  const found=findPlayer(ask.raw,candidates);
  if(found.ambiguous)return {kind:'note',lines:[`More than one player matches: ${found.ambiguous.join(', ')}. Use the full name.`]};
  const scope=`${candidates.length} fresh line${candidates.length===1?'':'s'} across ${loaded} game${loaded===1?'':'s'}`;
  if(ask.intent==='parlay'){
    const result=buildParlay(candidates,{legs:ask.legs||DEFAULT_LEGS,stat:ask.stat,player:found.player||null,side:ask.side,risk:ask.risk});
    const lines=[];
    if(ask.legsRequested!==null&&ask.legsRequested!==ask.legs)lines.push(`I build parlays of ${MIN_LEGS} to ${MAX_BOT_LEGS} legs, so I used ${ask.legs}.`);
    if(!result.ok)return {kind:'note',lines:[...lines,'I could not build a parlay from the loaded prices.',...result.warnings]};
    return {kind:'parlay',scope,lines,result,legs:result.legs.map(c=>({...c,text:describeLeg(c)}))};
  }
  if(ask.intent==='check'&&found.player){
    const mine=candidates.filter(c=>exactKey(c.participant)===exactKey(found.player)&&(!ask.stat||c.market===ask.stat)&&(!ask.side||c.side===ask.side));
    const exact=ask.line===null?mine:mine.filter(c=>c.point===ask.line);
    const use=(exact.length?exact:mine).sort((a,b)=>b.edge-a.edge);
    if(!use.length)return {kind:'note',lines:[`I have no fresh ${ask.stat?STAT_LABEL[ask.stat]+' ':''}prices for ${found.player}. Load that market first.`]};
    const lines=[];
    if(ask.line!==null&&!exact.length)lines.push(`No ${ask.line} line is loaded for ${found.player}. These are the lines that are:`);
    return {kind:'picks',scope,lines,picks:use.slice(0,4).map(c=>({...c,text:describeLeg(c)}))};
  }
  let list=candidates.filter(c=>(!ask.stat||c.market===ask.stat)&&(!ask.side||c.side===ask.side)&&(!found.player||exactKey(c.participant)===exactKey(found.player)));
  list=list.filter(c=>c.edge>0).sort((a,b)=>b.edge-a.edge||b.fair-a.fair).slice(0,5);
  if(!list.length){
    const likely=candidates.filter(c=>(!ask.stat||c.market===ask.stat)&&(!ask.side||c.side===ask.side)&&(!found.player||exactKey(c.participant)===exactKey(found.player))&&c.fair>=0.5).sort((a,b)=>b.fair-a.fair||b.edge-a.edge).slice(0,5);
    const books=Math.max(0,...candidates.map(c=>c.books||0));
    if(!likely.length)return {kind:'note',lines:[`None of the ${scope} beats the books\u2019 fair price right now. That is normal: most lines are priced efficiently. I would rather show nothing than invent an edge.`]};
    return {kind:'picks',scope,lines:[`None of the ${scope} is priced better than the books\u2019 fair price${books<2?' (only one book is quoted, so price edges cannot be measured; load US sportsbooks to compare)':''}. These are the most likely legs instead, not value plays:`],picks:likely.map(c=>({...c,text:describeLeg(c)}))};
  }
  return {kind:'picks',scope,lines:[],picks:list.map(c=>({...c,text:describeLeg(c)}))};
}

export const NOT_A_FORECAST='This compares prices only. It is not a prediction that any leg will win, and parlay legs can all lose.';
export const parlaySummary=math=>`Combined price ${priceText(math.american)}. It needs to win ${pct(math.breakEven)} of the time to break even. If the legs were independent and the books\u2019 no-vig prices are right, it wins ${pct(math.fairChance)} (${math.edge>0?'+':'\u2212'}${pointsText(math.edge)} points).`;
