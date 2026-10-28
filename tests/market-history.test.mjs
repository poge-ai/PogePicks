import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createMarketHistory,validateHistoryQuery} from '../lib/market-history.mjs';
const sport='basketball_nba',id='exampleevent123456',market='h2h';
const row={sport:'NBA',eventId:id,market,participant:'Chicago Bulls',side:'win',point:null,price:-120,bookmakerKey:'a',bookmaker:'Book A',settlement:'h2h:2-way',updatedAt:'2026-10-27T12:00:00Z'};
const first='2026-10-27T12:00:00Z',second='2026-10-27T12:01:00Z';
test('local quote history survives a restart, deduplicates cached observations and stores no extra credential fields',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-market-'));
 try{
  const store=createMarketHistory({dir});
  await store.append(sport,id,market,[{...row,apiKey:'not-a-real-key'}],first);
  await store.append(sport,id,market,[row],first);
  await store.append(sport,id,market,[{...row,price:-130}],second);
  const restored=await createMarketHistory({dir}).read(sport,id,market,{now:Date.parse(second)});
  assert.equal(restored.length,2);assert.deepEqual(restored.map(q=>q.price),[-120,-130]);
  const names=await fs.readdir(dir);assert.match(names[0],/^[0-9a-f]{64}\.json$/);
  const text=await fs.readFile(path.join(dir,names[0]),'utf8');assert.ok(!text.includes('apiKey'));assert.ok(!text.includes('not-a-real-key'));
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('concurrent requests do not lose observations; event isolation, retention and row/file bounds are enforced',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-market-'));
 try{
  const store=createMarketHistory({dir,maxRows:2,maxFiles:1,retentionMs:86400000});
  await Promise.all([store.append(sport,id,market,[row],first),store.append(sport,id,market,[{...row,price:-130}],second)]);
  assert.equal((await store.read(sport,id,market,{now:Date.parse(second)})).length,2);
  await store.append(sport,id,market,[{...row,price:-140}],'2026-10-27T12:02:00Z');
  assert.deepEqual((await store.read(sport,id,market,{now:Date.parse('2026-10-27T12:02:00Z')})).map(q=>q.price),[-130,-140]);
  assert.equal((await store.read(sport,id,market,{now:Date.parse('2026-10-29T12:00:00Z')})).length,0);
  await store.append(sport,'otherevent12345',market,[{...row,eventId:'otherevent12345'}],second);
  assert.equal((await fs.readdir(dir)).length,1);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('invalid queries and mismatched or invalid quote rows never enter an event history',async()=>{
 for(const args of [['wrong',id,market],[sport,'../passwd',market],[sport,id,'unsupported']])assert.throws(()=>validateHistoryQuery(...args),e=>e.status===400);
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-market-'));
 try{
  const store=createMarketHistory({dir});
  const result=await store.append(sport,id,market,[{...row,eventId:'wrong'},{...row,price:0},{...row,sport:'NHL'}],first);
  assert.equal(result.length,0);
  assert.deepEqual(await store.read(sport,id,market,{now:Date.parse(first)}),[]);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
