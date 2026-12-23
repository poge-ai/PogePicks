import test from 'node:test';import assert from 'node:assert/strict';
import {planRequests,runBulk,defaultMarkets,readPref,writePref,summaryText,PREF_KEY} from '../public/bulk-odds.mjs';
const NOW=Date.parse('2026-12-23T18:00:00Z'),at=h=>new Date(NOW+h*3600000).toISOString();
const games=[{id:'g2aaaaaa',awayTeam:'B',homeTeam:'A',startsAt:at(5),hasPrices:true},{id:'g1aaaaaa',awayTeam:'D',homeTeam:'C',startsAt:at(2),hasPrices:true},{id:'',awayTeam:'X',homeTeam:'Y',startsAt:at(3)},
  {id:'gstarted',awayTeam:'E',homeTeam:'F',startsAt:at(-1),hasPrices:true},{id:'gnoprice',awayTeam:'G',homeTeam:'H',startsAt:at(4),hasPrices:false},{id:'g1aaaaaa',awayTeam:'D',homeTeam:'C',startsAt:at(2),hasPrices:true},{id:'gtmrw0000',awayTeam:'I',homeTeam:'J',startsAt:at(30),hasPrices:true}];

test('plan covers each priced, unstarted game once per market, earliest first',()=>{
  const plan=planRequests(games,['player_points','player_threes','player_points'],{now:NOW});
  assert.deepEqual(plan.map(p=>`${p.eventId}:${p.market}`),['g1aaaaaa:player_points','g1aaaaaa:player_threes','g2aaaaaa:player_points','g2aaaaaa:player_threes','gtmrw0000:player_points','gtmrw0000:player_threes']);
  const day=planRequests(games,['player_points'],{now:NOW,dayKey:'d1',dayOf:t=>Date.parse(t)<NOW+10*3600000?'d1':'d2'});assert.equal(day.length,2);
  assert.deepEqual(planRequests(null,['x']),[]);assert.deepEqual(planRequests(games,[],{now:NOW}),[]);
});

test('runs every request with limited concurrency and reports progress',async()=>{
  const plan=planRequests(games,['player_points','player_threes'],{now:NOW});let active=0,peak=0;const seen=[],progress=[];
  const r=await runBulk(plan,{concurrency:2,fetchOne:async i=>{active++;peak=Math.max(peak,active);await new Promise(x=>setTimeout(x,3));active--;return {id:i.eventId};},ingest:(i,res)=>seen.push(res.id),onProgress:p=>progress.push(p.finished)});
  assert.equal(r.done,6);assert.equal(seen.length,6);assert.ok(peak<=2);assert.equal(progress.at(-1),6);assert.equal(summaryText(r),'Loaded 6 of 6 requests.');
});

test('stops by itself after repeated failures, and keeps going after a single one',async()=>{
  const plan=Array.from({length:10},(_,i)=>({eventId:'e'+i,market:'m'}));let calls=0;
  const bad=await runBulk(plan,{concurrency:1,fetchOne:async()=>{calls++;throw Error('quota exhausted');},ingest(){}});
  assert.equal(bad.stoppedEarly,true);assert.equal(calls,3);assert.match(summaryText(bad),/Stopped after 3 failures.*quota exhausted/);
  const mixed=await runBulk(plan,{concurrency:1,fetchOne:async i=>{if(i.eventId==='e3')throw Error('boom');return 1;},ingest(){}});
  assert.equal(mixed.done,9);assert.equal(mixed.failed.length,1);assert.equal(mixed.stoppedEarly,false);assert.match(summaryText(mixed),/1 failed \(boom\)/);
});

test('cancel stops new requests; ingest errors count as failures',async()=>{
  const plan=Array.from({length:8},(_,i)=>({eventId:'e'+i,market:'m'})),signal={cancelled:false};let n=0;
  const r=await runBulk(plan,{concurrency:1,signal,fetchOne:async()=>{if(++n===2)signal.cancelled=true;return 1;},ingest(){}});
  assert.equal(r.cancelled,true);assert.equal(r.done,2);assert.match(summaryText(r),/Cancelled/);
  const f=await runBulk([{eventId:'a',market:'m'}],{fetchOne:async()=>1,ingest(){throw Error('bad data');}});assert.equal(f.failed[0].error,'bad data');
});

test('default markets and saved preferences are validated',()=>{
  const cat={player_points:1,player_rebounds:1,player_assists:1,player_threes:1,player_threes_alternate:1,totals:1};
  assert.deepEqual(defaultMarkets('NBA',cat),['player_points','player_rebounds','player_assists','player_threes']);
  assert.deepEqual(defaultMarkets('MLB',{batter_hits:1,batter_rbis:1,pitcher_outs:1,pitcher_strikeouts:1,h2h:1}),['batter_hits','batter_rbis','pitcher_outs']);
  const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
  assert.deepEqual(readPref(storage),{markets:null,auto:'off'});
  writePref(storage,{markets:['player_points','evil'],auto:'10'});assert.deepEqual(readPref(storage,['player_points']),{markets:['player_points'],auto:'10'});
  store.set(PREF_KEY,JSON.stringify({markets:'x',auto:'every-second'}));assert.deepEqual(readPref(storage),{markets:null,auto:'off'});
  store.set(PREF_KEY,'{bad');assert.deepEqual(readPref(storage),{markets:null,auto:'off'});assert.equal(writePref({setItem(){throw Error('x');}},{markets:[],auto:'off'}),false);
});
