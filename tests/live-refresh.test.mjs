import test from 'node:test';
import assert from 'node:assert/strict';
import {createRefreshRunner} from '../public/live-refresh.mjs';
test('game updates honor visibility, pause and separate one/five-minute schedules',async()=>{
 let clock=1000,games=0,scores=0;const runner=createRefreshRunner({now:()=>clock,jobs:[{name:'games',interval:60000,isActive:()=>true,run:()=>games++},{name:'scores',interval:300000,isActive:()=>true,run:()=>scores++}]});
 clock+=60000;await runner.tick({visible:false});assert.equal(games,0);runner.setEnabled(false);await runner.tick();assert.equal(games,0);runner.setEnabled(true);await runner.tick();assert.equal(games,1);assert.equal(scores,0);await runner.tick();assert.equal(games,1);clock+=300000;await runner.tick();assert.equal(games,2);assert.equal(scores,1);
});
test('manual checks work while paused but overlapping checks and inactive workspaces never duplicate work',async()=>{
 let release,calls=0,active=false;const runner=createRefreshRunner({enabled:false,jobs:[{name:'game',interval:60000,isActive:()=>active,run:()=>{calls++;return new Promise(r=>release=r);}}]});
 await runner.tick({force:true});assert.equal(calls,0);active=true;const pending=runner.tick({force:true});await new Promise(r=>setImmediate(r));await runner.tick({force:true});assert.equal(calls,1);release(true);await pending;
});
test('failed automatic checks back off until their next interval and report source failure',async()=>{
 let clock=1000,calls=0;const states=[],runner=createRefreshRunner({now:()=>clock,onState:s=>states.push(s),jobs:[{name:'game',interval:60000,isActive:()=>true,run:()=>{calls++;throw Error('Fixture outage');}}]});
 clock+=60000;await runner.tick();assert.equal(states.at(-1).failed,true);await runner.tick();assert.equal(calls,1);clock+=60000;await runner.tick();assert.equal(calls,2);
});
