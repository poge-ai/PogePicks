/**
 * Load prices for many games and markets in one go. Each (game, market) pair is one provider request, so the plan is
 * shown with its size before anything runs. Requests run a couple at a time; a run stops by itself after repeated
 * failures (for example, no credits left) instead of burning through the rest of the list.
 */
export const PREF_KEY='pogepicks_bulk_odds_v1';
export const MAX_REQUESTS=120;
export const STOP_AFTER_FAILURES=3;
export const AUTO_CHOICES=['off','open','10','20'];

export function defaultMarkets(sport,catalog){
  const props=Object.keys(catalog||{}).filter(k=>/^(player|batter|pitcher)_/.test(k)&&!/_alternate$/.test(k));
  const preferred=sport==='NBA'?['player_points','player_rebounds','player_assists','player_threes']:props.slice(0,3);
  return preferred.filter(k=>props.includes(k));
}

/** Games that can be priced right now: a price-feed id, not started, on the chosen day (or all days). */
export function planRequests(games,markets,{dayKey=null,dayOf=()=>null,now=Date.now()}={}){
  const plan=[],seen=new Set();
  const list=(Array.isArray(games)?games:[]).filter(g=>g&&typeof g.id==='string'&&g.id&&g.hasPrices!==false&&Date.parse(g.startsAt)>now&&(!dayKey||dayOf(g.startsAt)===dayKey))
    .sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt));
  for(const game of list){
    if(seen.has(game.id))continue;seen.add(game.id);
    for(const market of [...new Set(markets||[])])plan.push({eventId:game.id,market,label:`${game.awayTeam} @ ${game.homeTeam}`,startsAt:game.startsAt});
  }
  return plan;
}

export async function runBulk(plan,{fetchOne,ingest,concurrency=2,onProgress=()=>{},signal={cancelled:false}}={}){
  const out={done:0,failed:[],cancelled:false,stoppedEarly:false,total:plan.length};
  let next=0,streak=0,stop=false;
  const worker=async()=>{
    while(!stop){
      if(signal.cancelled){out.cancelled=true;return;}
      const i=next++;if(i>=plan.length)return;
      const item=plan[i];
      try{const response=await fetchOne(item);ingest(item,response);out.done++;streak=0;}
      catch(error){out.failed.push({item,error:String(error?.message||error).slice(0,160)});streak++;if(streak>=STOP_AFTER_FAILURES){stop=true;out.stoppedEarly=true;}}
      onProgress({finished:out.done+out.failed.length,total:plan.length,failed:out.failed.length,current:item});
    }
  };
  await Promise.all(Array.from({length:Math.max(1,Math.min(4,concurrency))},worker));
  return out;
}

export function readPref(storage,allowed=[]){
  try{const v=JSON.parse(storage.getItem(PREF_KEY)||'null');
    return {markets:Array.isArray(v?.markets)?v.markets.filter(m=>typeof m==='string'&&(!allowed.length||allowed.includes(m))).slice(0,12):null,auto:AUTO_CHOICES.includes(v?.auto)?v.auto:'off'};}
  catch{return {markets:null,auto:'off'};}
}
export function writePref(storage,pref){try{storage.setItem(PREF_KEY,JSON.stringify({markets:pref.markets,auto:pref.auto}));return true;}catch{return false;}}

export function summaryText(result){
  const {done,failed,total,cancelled,stoppedEarly}=result;
  const base=`Loaded ${done} of ${total} requests.`;
  if(stoppedEarly)return `${base} Stopped after ${STOP_AFTER_FAILURES} failures in a row (last: ${failed[failed.length-1]?.error||'unknown'}). Check your API credits, then try again.`;
  if(cancelled)return `${base} Cancelled.`;
  return failed.length?`${base} ${failed.length} failed (${[...new Set(failed.map(f=>f.error))].slice(0,2).join('; ')}).`:`${base}`;
}
