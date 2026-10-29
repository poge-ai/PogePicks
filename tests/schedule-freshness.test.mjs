import test from 'node:test';
import assert from 'node:assert/strict';
import {getSchedule,clearScheduleCache} from '../lib/schedule.mjs';
const start=Date.parse('2026-10-29T12:00:00Z'),date='20261029';
function scoreboard(cancelled=false){return {events:[{date:'2026-10-29T20:00:00Z',status:{type:{state:'pre',name:cancelled?'STATUS_POSTPONED':'STATUS_SCHEDULED'}},competitions:[{competitors:[{homeAway:'home',team:{displayName:'Chicago Bulls'}},{homeAway:'away',team:{displayName:'Boston Celtics'}}]}]}]};}
test('minute-level schedule checks refresh near dates, reuse far dates and remove postponed games',async()=>{
 const original=globalThis.fetch;let cancelled=false;const calls=[];clearScheduleCache();globalThis.fetch=async url=>{const day=new URL(url).searchParams.get('dates');calls.push(day);return Response.json(day===date?scoreboard(cancelled):{events:[]});};
 try{const first=await getSchedule('NBA',{days:7,now:start});assert.equal(first.events.length,1);const count=calls.length;cancelled=true;const fresh=await getSchedule('NBA',{days:7,now:start+61000});assert.equal(fresh.events.length,0);assert.equal(calls.length,count+3);assert.ok(fresh.dayChecks.some(d=>d.cached));assert.equal(fresh.fetchedAt,first.fetchedAt);assert.equal(fresh.checkedAt,new Date(start+61000).toISOString());await getSchedule('NBA',{days:7,force:true,now:start+62000});assert.equal(calls.length,count*2+3);}finally{globalThis.fetch=original;clearScheduleCache();}
});
test('simultaneous schedule requests coalesce and all-date failures never reuse an offline fixture',async()=>{
 const original=globalThis.fetch;let calls=0,down=false;clearScheduleCache();globalThis.fetch=async()=>{calls++;if(down)throw Error('Outage');await new Promise(r=>setImmediate(r));return Response.json({events:[]});};
 try{await Promise.all(Array.from({length:5},()=>getSchedule('NBA',{days:7,now:start})));assert.equal(calls,10);down=true;await assert.rejects(getSchedule('NBA',{days:7,force:true,now:start+61000}),/all individual/);}finally{globalThis.fetch=original;clearScheduleCache();}
});
test('a backward wall-clock correction cannot reuse future-dated schedule checks',async()=>{
 const original=globalThis.fetch;let calls=0;clearScheduleCache();globalThis.fetch=async()=>{calls++;return Response.json({events:[]});};try{await getSchedule('NBA',{days:7,now:start});const got=await getSchedule('NBA',{days:7,now:start-30000});assert.equal(calls,20);assert.equal(got.fetchedAt,new Date(start-30000).toISOString());}finally{globalThis.fetch=original;clearScheduleCache();}
});
