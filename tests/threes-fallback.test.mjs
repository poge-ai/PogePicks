import test from 'node:test';import assert from 'node:assert/strict';
import {getAutoPlayerLogs,resetAutoLogCache} from '../lib/auto-provider-logs.mjs';
const NOW=new Date('2026-12-23T18:00:00Z');
const row=(stat,value,i=0)=>({sport:'NBA',type:'player',name:'Test Player',playerId:'11',team:'NYK',opponent:'BOS',date:`2026-12-${String(20-i).padStart(2,'0')}`,gameId:'g'+i,stat,value,home:true,season:2026,source:'x'});
const noNba=async()=>{throw Error('HTTP 403 from stats.nba.com');};
const espnWithout={rows:[row('points',20),row('points',22,1)],seasons:[2026],partial:false};
const base={sport:'NBA',name:'Test Player',team:'NYK',fetchImpl:noNba,now:NOW,refresh:true};

test('without a key nothing changes: ESPN rows are used as they are',async()=>{
  resetAutoLogCache();let calls=0;
  const r=await getAutoPlayerLogs({...base,id:'11',espnFallback:async()=>espnWithout,thirdSource:async()=>{calls++;return {};},thirdKey:''});
  assert.equal(calls,0);assert.equal(r.rows.some(x=>x.stat==='threes'),false);assert.match(r.source,/ESPN/);
});
test('with a key, a history with no 3-pointers is replaced whole by the keyed source',async()=>{
  resetAutoLogCache();
  const third={rows:[row('points',20),row('threes',3),row('points',22,1),row('threes',5,1)],seasons:[2026],source:'balldontlie API (your key)'};
  const r=await getAutoPlayerLogs({...base,id:'12',espnFallback:async()=>espnWithout,thirdSource:async()=>third,thirdKey:'k'});
  assert.equal(r.rows.filter(x=>x.stat==='threes').length,2);assert.match(r.source,/balldontlie/);assert.match(r.warning,/no 3-pointer values/);
});
test('with a key, ESPN histories that already have 3-pointers are left alone',async()=>{
  resetAutoLogCache();let calls=0;
  const r=await getAutoPlayerLogs({...base,id:'13',espnFallback:async()=>({...espnWithout,rows:[row('points',20),row('threes',2)]}),thirdSource:async()=>{calls++;return {};},thirdKey:'k'});
  assert.equal(calls,0);assert.match(r.source,/ESPN/);
});
test('if the keyed source fails, the free history stays and the warning says why',async()=>{
  resetAutoLogCache();
  const r=await getAutoPlayerLogs({...base,id:'14',espnFallback:async()=>espnWithout,thirdSource:async()=>{throw Error('balldontlie refused the key (HTTP 401); the stats endpoint needs a paid tier.');},thirdKey:'k'});
  assert.equal(r.rows.length,2);assert.match(r.warning,/3-pointers missing.*refused the key/);
});
test('when both free sources fail, the keyed source can still supply the history',async()=>{
  resetAutoLogCache();
  const r=await getAutoPlayerLogs({...base,id:'15',espnFallback:async()=>{throw Error('HTTP 503');},thirdSource:async()=>({rows:[row('threes',4)],seasons:[2026],source:'balldontlie API (your key)'}),thirdKey:'k'});
  assert.equal(r.rows[0].stat,'threes');assert.match(r.warning,/ESPN game logs were unavailable/);
  resetAutoLogCache();
  await assert.rejects(()=>getAutoPlayerLogs({...base,id:'16',espnFallback:async()=>{throw Error('HTTP 503');},thirdSource:async()=>{throw Error('no key');},thirdKey:'k'}),/Fallback also failed/);
});
