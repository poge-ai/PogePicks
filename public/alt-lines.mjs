/**
 * Finds the best loaded "Over" price for a ladder rung. A rung "N+" is the same bet as Over N-0.5, so it can use
 * the alternate-line market (e.g. player_threes_alternate) or the main market when its line is exactly N-0.5.
 * Only fresh quotes count, and a player is matched by name only when exactly one spelling matches.
 */
import {quoteAge} from './freshness.mjs';
import {looseKey} from './player-name.mjs';

export const ALT_MARKET={points:'player_points_alternate',rebounds:'player_rebounds_alternate',assists:'player_assists_alternate',threes:'player_threes_alternate'};

export function altPrice(pool,{player,stat,threshold,now=Date.now()}={}){
  const alt=ALT_MARKET[stat];
  if(!alt||!player||!Number.isInteger(threshold)||threshold<1)return null;
  const wanted=looseKey(player),point=threshold-0.5,main=alt.replace('_alternate','');
  let best=null;
  for(const offer of Array.isArray(pool)?pool:[]){
    if(offer?.side!=='over'||(offer.market!==alt&&offer.market!==main)||Number(offer.point)!==point)continue;
    if(looseKey(offer.participant)!==wanted)continue;
    const b=offer.best;if(!b||!Number.isFinite(b.price)||b.price===0||!Number.isFinite(b.implied))continue;
    if(!['recent','aging'].includes(quoteAge(b.updatedAt||offer.updatedAt,now).status))continue;
    if(!best||b.implied<best.implied)best={price:b.price,implied:b.implied,bookmaker:b.bookmaker||b.bookmakerKey||'',updatedAt:b.updatedAt||offer.updatedAt,market:offer.market,eventLabel:offer.eventLabel||''};
  }
  return best;
}
