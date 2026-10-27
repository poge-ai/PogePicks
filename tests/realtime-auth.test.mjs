import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeRealtimeKey,verifyRealtimeKey,explainRealtimeStatus,REALTIME_BASE} from '../lib/realtime-auth.mjs';
import {dataFreshness} from '../lib/data-freshness.mjs';
const key='rtsp_live.abc+231==';
test('Opaque API tokens are accepted including provider-allowed punctuation and optional Bearer prefix',()=>{
 assert.equal(normalizeRealtimeKey('  '+key+' '),key);
 assert.equal(normalizeRealtimeKey('Bearer '+key),key);
 for(const input of ['too','hello world','a\nb',''])assert.throws(()=>normalizeRealtimeKey(input));
});
test('Realtime authentication independently probes the documented sports endpoint',async()=>{
 let seen;
 const result=await verifyRealtimeKey(key,{fetchImpl:async (url,options)=>{
  seen={url,auth:options.headers.Authorization};
  return Response.json({success:true,data:[{slug:'basketball'}],meta:{rateLimit:{limit:125,remaining:124}}});
 }});
 assert.equal(seen.url,`${REALTIME_BASE}/sports`);
 assert.equal(seen.auth,'Bearer '+key);
 assert.equal(result.verified,true);
 assert.equal(result.remaining,124);
 assert.equal(JSON.stringify(result).includes(key),false);
});
test('401, 403, 429 and 5xx give distinct actionable responses without leaking secrets',async()=>{
 for(const [status,code] of [[401,'AUTH_REJECTED'],[403,'ACCESS_DENIED'],[429,'RATE_LIMITED'],[503,'PROVIDER_DOWN']]){
  const result=await verifyRealtimeKey(key,{fetchImpl:async()=>new Response(JSON.stringify({error:'problem'}),{status,headers:{'Content-Type':'application/json','Retry-After':'33'}})});
  assert.equal(result.verified,false);
  assert.equal(result.code,code);
  assert.equal(JSON.stringify(result).includes(key),false);
 }
 assert.match(explainRealtimeStatus(429,{},new Headers({'Retry-After':'33'})).message,/33 seconds/);
});
test('Network failure or schema mismatch must not be shown as invalid credentials',async()=>{
 const down=await verifyRealtimeKey(key,{fetchImpl:async()=>{throw Error('connection refused');}});
 assert.equal(down.code,'NETWORK_ERROR');
 assert.doesNotMatch(down.message,/invalid key/i);
 const bad=await verifyRealtimeKey(key,{fetchImpl:async()=>Response.json({success:true,data:{items:[]}})});
 assert.equal(bad.code,'UNEXPECTED_RESPONSE');
});
test('Download time and last completed game are distinct freshness concepts',()=>{
 const result=dataFreshness({latestGame:'2026-10-15',retrievedAt:'2026-10-27T16:00:00Z',now:Date.parse('2026-10-27T16:05:00Z'),sport:'NBA'});
 assert.equal(result.state,'recent-fetch');
 assert.match(result.warning,/12 days/);
 assert.equal(dataFreshness({...result,stale:true}).state,'cached-offline');
});

test('Completed same-day player stats retain final confirmation for downstream validation',async()=>{
 const {normalizeRealtimeLogs}=await import('../lib/realtime-sports.mjs');
 const {withDataReliability}=await import('../lib/data-reliability.mjs');
 const game={data:[{id:'today-game',date:'2026-10-27',status:{state:'post'},statistics:{points:32}}]};
 const rows=normalizeRealtimeLogs(game,{sport:'NBA',name:'Example Athlete',team:'CHI',playerId:'123',season:2026,now:new Date('2026-10-27T17:00:00Z')});
 assert.equal(rows.length,1);
 assert.equal(rows[0].final,true);
 const data=withDataReliability({rows,source:'Realtime Sports API'},{sport:'NBA',id:'123',name:'Example Athlete',team:'CHI'},{now:new Date('2026-10-27T17:00:00Z')});
 assert.equal(data.games,1);
});

test('Rate limit on game-log lookup is preserved instead of being called invalid credentials',async()=>{
 const {getRealtimePlayerLogs}=await import('../lib/realtime-sports.mjs');
 const fetchImpl=async url=>String(url).includes('/search?')?Response.json({data:[{id:'123',displayName:'Example Athlete',team:{abbreviation:'CHI'}}]}):new Response(JSON.stringify({message:'Too many requests'}),{status:429,headers:{'Content-Type':'application/json'}});
 await assert.rejects(()=>getRealtimePlayerLogs({sport:'NBA',id:'123',name:'Example Athlete',team:'CHI',key:'rtsp_live.abc+231==',fetchImpl,now:new Date('2026-10-27T17:00:00Z'),delay:async()=>{}}),error=>error.status===429);
});
