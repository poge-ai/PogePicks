/** Pure, testable sportsbook quote freshness helper. Unavailable timestamps are never called fresh. */
export const STALE_AFTER_MS=20*60*1000;
export function quoteAge(timestamp,now=Date.now()){
 const parsed=typeof timestamp==='number'?timestamp:Date.parse(String(timestamp||''));
 if(!Number.isFinite(parsed)||parsed<=0)return {status:'unknown',label:'Update time unknown',minutes:null};
 const elapsed=now-parsed;
 if(!Number.isFinite(elapsed)||elapsed< -60_000)return {status:'unknown',label:'Invalid/future quote time',minutes:null};
 const minutes=Math.max(0,Math.floor(Math.max(0,elapsed)/60000));
 return {status:elapsed>STALE_AFTER_MS?'stale':elapsed>5*60_000?'aging':'recent',label:elapsed>STALE_AFTER_MS?`STALE · ${minutes} min old`:`${minutes} min old`,minutes};
}
export function hideStaleQuotes(items,hide,now=Date.now()){
 return hide?items.filter(item=>quoteAge(item?.best?.updatedAt,now).status!=='stale'):items;
}
export function quoteSummary(items,now=Date.now()){
 const out={recent:0,aging:0,stale:0,unknown:0};
 for(const item of items)out[quoteAge(item?.best?.updatedAt,now).status]++;
 return out;
}
