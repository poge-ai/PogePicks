/** The Odds API v4 keys; retain period/market/outcome-set distinctions. */
import {PROP_MARKETS} from './analytics.mjs';
export const GAME_MARKETS={h2h:'Team moneyline',totals:'Game total · Over/Under',spreads:'Team spread'};
export const MARKET_CATALOG=Object.fromEntries(Object.entries(PROP_MARKETS).map(([sport,props])=>[sport,{...GAME_MARKETS,
  totals:`Game total ${({NBA:'points',NFL:'points',MLB:'runs',NHL:'goals'})[sport]} · Over/Under`,
  spreads:({NBA:'Point spread',NFL:'Point spread',MLB:'Run line',NHL:'Puck line'})[sport],...props,...sport==='MLB'?{pitcher_outs:'Pitcher outs'}:{}}]));
MARKET_CATALOG.SOCCER={h2h:'Soccer result · 3-way',totals:'Full-time goals · Over/Under'};
export const norm=value=>String(value??'').trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US');
export const validPrice=value=>typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)>=100&&Math.abs(value)<=100000;
export const marketLabel=(sport,key)=>MARKET_CATALOG[sport]?.[key]||key;
export function quoteContract(q,{includeLine=true}={}){
  return JSON.stringify([q.sport||'',q.eventId||'',q.market,norm(q.participant),norm(q.side),includeLine?q.point:null,q.settlement||'provider-default']);
}
export function selectionLabel(q){return q.side==='win'?'To win':q.side==='spread'?`${q.point>0?'+':''}${q.point}`:`${q.side==='over'?'Over':'Under'} ${q.point}`;}
const finiteLine=value=>typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<10000;

export function normalizeMarketPayload(payload,{sport,sportKey=null,eventId,market}={}){
  if(!MARKET_CATALOG[sport]?.[market])throw Error('Unsupported league or market mapping.');
  if(payload?.id!==eventId||payload.sport_key&&payload.sport_key!==(sportKey||({NBA:'basketball_nba',NFL:'americanfootball_nfl',MLB:'baseball_mlb',NHL:'icehockey_nhl'}[sport])))throw Error('Odds response identity does not match the selected event.');
  const home=String(payload.home_team||'').trim(),away=String(payload.away_team||'').trim();
  if(!home||!away||norm(home)===norm(away)||!Array.isArray(payload.bookmakers))throw Error('Odds provider returned an invalid event or bookmaker list.');
  const event={id:eventId,homeTeam:home,awayTeam:away,startsAt:payload.commence_time||null};
  const outcomes=[];let rejected=0;
  for(const book of payload.bookmakers){
    if(!/^[a-zA-Z0-9_-]{1,80}$/.test(book.key||'')||typeof book.title!=='string')continue;
    for(const m of book.markets||[]){
      if(m.key!==market||!Array.isArray(m.outcomes))continue;
      const threeWay=market==='h2h'&&m.outcomes.some(o=>norm(o.name)==='draw');
      const expected=market==='h2h'?[home,away,...threeWay?['Draw']:[]].map(norm).sort():null;
      for(const o of m.outcomes){
        let participant,side,point=o.point??null;
        if(market==='h2h'){
          participant=String(o.name||'').trim();side='win';point=null;
          if(!expected.includes(norm(participant))){rejected++;continue;}
        }else if(market==='spreads'){
          participant=String(o.name||'').trim();side='spread';
          if(![norm(home),norm(away)].includes(norm(participant))||!finiteLine(point)){rejected++;continue;}
        }else{
          participant=market==='totals'?'Game total':String(o.description||'').trim();side=norm(o.name);
          if(!participant||!['over','under'].includes(side)||!finiteLine(point)||point<0){rejected++;continue;}
        }
        if(!validPrice(o.price)||participant.length>160){rejected++;continue;}
        const settlement=market==='h2h'?`h2h:${threeWay?'3-way':'2-way'}`:`${market}:provider-default`;
        const pairKey=market==='h2h'?settlement:market==='spreads'?`spreads:${Math.abs(point)}`:JSON.stringify([market,norm(participant),point]);
        outcomes.push({sport,eventId,bookmaker:book.title.slice(0,80),bookmakerKey:book.key,market,participant,side,point,price:o.price,
          settlement,pairKey,expectedSelections:expected,expectedCount:threeWay?3:2,
          updatedAt:m.last_update||book.last_update||null});
      }
    }
  }
  return {event,outcomes,rejected};
}
