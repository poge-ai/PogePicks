/** Realtime Sports API credential checks. Credentials never leave the server. */
export const REALTIME_BASE='https://www.realtimesportsapi.com/api/v1';
export function normalizeRealtimeKey(value){
  const raw=String(value??'').trim().replace(/^Bearer\s+/i,'').trim();
  // The provider documents an opaque key, not a restricted alphabet. Reject only unsafe
  // controls/whitespace; never reject a legitimate token for containing punctuation.
  if(raw.length<8||raw.length>512||/[\s\x00-\x1f\x7f]/.test(raw))throw Object.assign(new Error('Enter the developer key from Realtime Sports API (no spaces or line breaks).'),{status:400});
  return raw;
}
export function explainRealtimeStatus(status,body,headers){
  const detail=String(body?.error?.message||body?.message||body?.error||'').slice(0,140);
  if(status===401)return {code:'AUTH_REJECTED',message:'The provider rejected this key (HTTP 401). Check that it came from realtimesportsapi.com, not realsports.io; copy a fresh key from your developer dashboard.'};
  if(status===403)return {code:'ACCESS_DENIED',message:'This key reached the provider but access was refused (HTTP 403). Check account activation and permissions.'};
  if(status===429)return {code:'RATE_LIMITED',message:`Provider request limit reached (HTTP 429). Try again after the provider reset${headers?.get?.('retry-after')?` / ${headers.get('retry-after')} seconds`:''}.`};
  if(status>=500)return {code:'PROVIDER_DOWN',message:`Realtime Sports API has a server error (HTTP ${status}). The key is not necessarily invalid.`};
  if(status>=400)return {code:'PROVIDER_ERROR',message:`Realtime Sports API returned HTTP ${status}${detail?`: ${detail}`:''}. The key may still be valid.`};
  return {code:'OK',message:'Realtime Sports API accepted your key.'};
}
export async function verifyRealtimeKey(input,{fetchImpl=fetch,timeoutMs=9500}={}){
  let key;
  try{key=normalizeRealtimeKey(input);}catch(error){return {configured:false,verified:false,code:'KEY_FORMAT',message:error.message};}
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),timeoutMs);
  try{
    const response=await fetchImpl(`${REALTIME_BASE}/sports`,{method:'GET',headers:{Authorization:`Bearer ${key}`,Accept:'application/json'},signal:controller.signal});
    const payload=await response.json().catch(()=>null);
    if(!response.ok){const error=explainRealtimeStatus(response.status,payload,response.headers);return {configured:true,verified:false,httpStatus:response.status,...error};}
    if(payload?.success===false)return {configured:true,verified:false,code:'PROVIDER_REJECTED',message:'Provider responded but rejected the request. Check your account dashboard.'};
    if(!Array.isArray(payload?.data))return {configured:true,verified:false,code:'UNEXPECTED_RESPONSE',message:'Provider responded but its sports list format changed. This does not establish that your key is invalid.'};
    const quota=payload?.meta?.rateLimit||{};
    return {configured:true,verified:true,code:'OK',message:'Key accepted by Realtime Sports API. Player game-log coverage is checked separately.',checkedAt:new Date().toISOString(),remaining:Number.isFinite(Number(quota.remaining))?Number(quota.remaining):null,limit:Number.isFinite(Number(quota.limit))?Number(quota.limit):null};
  }catch(error){return {configured:true,verified:false,code:error.name==='AbortError'?'TIMEOUT':'NETWORK_ERROR',message:`Could not reach Realtime Sports API (${error.name==='AbortError'?'request timed out':'network or DNS error'}). The key was not proven invalid.`};}
  finally{clearTimeout(timeout);}
}
