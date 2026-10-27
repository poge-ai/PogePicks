import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyOddsKey, isConfigured, healthMessage} from '../lib/odds-health.mjs';

const makeResponse=(status, data, headers=null)=>({ok:status===200,status,headers:{get:key=>headers?.[key] ?? null},json:async()=>data});
test('missing/placeholder keys are not treated as configured',async()=>{
  assert.equal(isConfigured(''),false);
  assert.equal(isConfigured('PASTE_YOUR_API_KEY_HERE'),false);
  assert.equal(isConfigured('actual_secret'),true);
  const result=await verifyOddsKey('PASTE_YOUR_API_KEY_HERE',{fetchImpl:()=>{throw Error('should not fetch')}});
  assert.equal(result.status,'missing');assert.equal(result.verified,false);
});
test('a valid key is verified against the quota-free sports endpoint',async()=>{
  let called=0;
  const result=await verifyOddsKey('secret_123',{fetchImpl:async(url)=>{
    called++;
    assert.equal(url.host,'api.the-odds-api.com');assert.equal(url.pathname,'/v4/sports/');
    assert.equal(url.searchParams.get('apiKey'),'secret_123');
    return makeResponse(200,[{key:'basketball_nba'},{key:'icehockey_nhl'}],{'x-requests-remaining':'440'});
  }});
  assert.equal(called,1);assert.equal(result.verified,true);assert.equal(result.count,2);
  assert.deepEqual(result.sports,['basketball_nba','icehockey_nhl']);assert.equal(result.remaining,'440');
});
test('invalid key and quota errors do not expose provider tokens',async()=>{
  for(const status of [401,403,429]){
    const result=await verifyOddsKey('private_secret',{fetchImpl:async()=>makeResponse(status,{message:'private_secret'})});
    assert.equal(result.verified,false);assert.equal(result.httpStatus,status);
    assert.doesNotMatch(result.message,/private_secret/);
  }
  assert.match(healthMessage(429),/quota/i);
});
test('timeouts and network errors produce actionable responses',async()=>{
  const result=await verifyOddsKey('key',{fetchImpl:async()=>{throw new Error('blocked')}});
  assert.equal(result.status,'network-error');assert.equal(result.verified,false);
  const timeout=await verifyOddsKey('key',{fetchImpl:async()=>{throw Object.assign(new Error('aborted'),{name:'AbortError'});}});
  assert.equal(timeout.status,'timeout');
});
