import test from 'node:test';import assert from 'node:assert/strict';
import {sampleFrom,simulateLine,simulateParlay,opponentFactor,phi,mulberry32,wilsonInterval} from '../public/simulator.mjs';

const games=(values,opp='BOS')=>values.map((value,i)=>({value,date:`2026-12-${String(30-i).padStart(2,'0')}`,opponent:opp,gameId:'g'+i}));
const near=(a,b,eps)=>assert.ok(Math.abs(a-b)<=eps,`${a} vs ${b} (+-${eps})`);

test('the generator is deterministic and the normal CDF is right',()=>{
  const a=mulberry32(5),b=mulberry32(5);assert.deepEqual([a(),a(),a()],[b(),b(),b()]);
  near(phi(0),0.5,1e-6);near(phi(1.96),0.975,1e-3);near(phi(-1.96),0.025,1e-3);
  assert.equal(wilsonInterval(0.5,0),null);
});

test('sampling uses recent unique games, newest weighted most, and needs real numbers',()=>{
  const s=sampleFrom([...games([20,22,18,25,19,21,24,23,20,22,21,19]),{value:'x',date:'2026-12-31'},{value:-3,date:'2026-12-31'},{value:5},{value:20,date:'2026-12-30',opponent:'BOS',gameId:'g0'}],{games:30});
  assert.equal(s.n,12,'junk, negative values, undated rows and the duplicate game are ignored');
  assert.ok(s.effective<12&&s.effective>5);near(s.cdf.at(-1).upTo,1,1e-9);
  assert.equal(sampleFrom([],{}),null);assert.equal(sampleFrom(null,{}),null);
  const recentHeavy=sampleFrom(games([40,40,40,10,10,10,10,10,10,10,10,10]),{games:12,halfLife:3});
  assert.ok(recentHeavy.mean>25,'the newest games dominate');
});

test('a player who always scores 25 clears 24.5 and never clears 25.5',()=>{
  const rows=games(Array(15).fill(25));
  const over=simulateLine(rows,{stat:'points',line:24.5,side:'over',options:{sims:4000}});
  assert.ok(over.pWin>0.9,String(over.pWin));
  assert.ok(simulateLine(rows,{stat:'points',line:30.5,side:'over',options:{sims:4000}}).pWin<0.05);
});

test('probabilities add up, a whole-number line can push, and the same seed repeats',()=>{
  const rows=games([20,22,18,25,19,21,24,23,20,22,21,19]);
  const r=simulateLine(rows,{stat:'points',line:21,side:'over',options:{sims:6000}});
  near(r.pWin+r.pPush+r.pLose,1,1e-9);assert.ok(r.pPush>0.03);
  assert.deepEqual(simulateLine(rows,{stat:'points',line:21,side:'over',options:{sims:6000}}),r);
  const under=simulateLine(rows,{stat:'points',line:21,side:'under',options:{sims:6000}});
  near(under.pWin+r.pWin+r.pPush,1,1e-9);
  assert.ok(r.interval.low<r.pDecided&&r.interval.high>r.pDecided);assert.equal(r.calibrated,false);
});

test('too few games, bad lines and bad sides give a clear refusal, not a number',()=>{
  assert.match(simulateLine(games([20,21,22]),{stat:'points',line:20.5}).reason,/at least 10/);
  assert.equal(simulateLine(games(Array(12).fill(20)),{stat:'points',line:NaN}).available,false);
  assert.equal(simulateLine(games(Array(12).fill(20)),{stat:'points',line:20.5,side:'sideways'}).available,false);
});

test('opponent adjustment: weak defenses raise the chance, strong ones lower it, shrunk and clamped',()=>{
  const teams=Array.from({length:30},(_,i)=>({team:'T'+i,allowed:20+i*0.5,rank:30-i}));teams.push({team:'WEAK',allowed:60,rank:1},{team:'STRONG',allowed:1,rank:31});
  const weak=opponentFactor(teams,'WEAK'),strong=opponentFactor(teams,'STRONG');
  assert.equal(weak.factor,1.15);assert.equal(strong.factor,0.85);
  assert.equal(opponentFactor(teams,'NONE').factor,1);assert.equal(opponentFactor([],'BOS').factor,1);
  const rows=games([20,22,18,25,19,21,24,23,20,22,21,19]);
  const base=simulateLine(rows,{stat:'points',line:21.5,options:{sims:6000}}).pWin;
  const up=simulateLine(rows,{stat:'points',line:21.5,factor:1.1,options:{sims:6000}}).pWin,down=simulateLine(rows,{stat:'points',line:21.5,factor:0.9,options:{sims:6000}}).pWin;
  assert.ok(up>base&&base>down);
});

test('parlays: independent games multiply; same-game legs are positively linked for two overs',()=>{
  const rows=games([20,22,18,25,19,21,24,23,20,22,21,19]);
  const mk=(key,gameId)=>({key,gameId,rows,stat:'points',line:20.5,side:'over'});
  const different=simulateParlay([mk('a','g1'),mk('b','g2')],{options:{sims:20000}});
  near(different.joint,different.independent,0.02);
  const same=simulateParlay([mk('a','g1'),mk('b','g1')],{rho:0.5,options:{sims:20000}});
  assert.ok(same.joint>same.independent+0.01,`${same.joint} vs ${same.independent}`);
  assert.equal(simulateParlay([mk('a','g1')]).available,false);
  assert.equal(simulateParlay([mk('a','g1'),{...mk('b','g2'),rows:games([1,2])}]).available,false);
});

import {minutesInfo} from '../public/simulator.mjs';
const mrows=(n,f)=>Array.from({length:n},(_,i)=>({value:20,minutes:f(i),date:`2026-12-${String(30-i).padStart(2,'0')}`,opponent:'CHA',stat:'points'}));
test('minutes trend is read from recent versus longer average and needs recorded minutes',()=>{
  const up=minutesInfo(mrows(20,i=>i<5?38:30));assert.equal(up.flag,'up');assert.match(up.note,/up/);
  const down=minutesInfo(mrows(20,i=>i<5?22:32));assert.equal(down.flag,'down');
  assert.equal(minutesInfo(mrows(20,()=>31)).flag,null);
  assert.equal(minutesInfo(mrows(20,()=>null)),null);assert.equal(minutesInfo(mrows(5,()=>30)),null);assert.equal(minutesInfo([]),null);
});
test('expected minutes scale the result, are bounded, and refuse to guess without minutes',()=>{
  const rows=mrows(25,()=>30).map((r,i)=>({...r,value:15+(i%11)}));
  const base=simulateLine(rows,{stat:'points',line:20.5,side:'over'});
  const more=simulateLine(rows,{stat:'points',line:20.5,side:'over',options:{minutes:36}});
  const less=simulateLine(rows,{stat:'points',line:20.5,side:'over',options:{minutes:22}});
  assert.ok(more.pDecided>base.pDecided&&base.pDecided>less.pDecided);assert.ok(Math.abs(more.minutes.factor-1.2)<1e-9);
  assert.equal(simulateLine(rows,{stat:'points',line:20.5,options:{minutes:2}}).available,false);
  assert.equal(simulateLine(rows,{stat:'points',line:20.5,options:{minutes:60}}).available,false);
  const nomin=rows.map(r=>({...r,minutes:null}));
  assert.match(simulateLine(nomin,{stat:'points',line:20.5,options:{minutes:30}}).reason,/do not include minutes/);
  assert.equal(simulateLine(nomin,{stat:'points',line:20.5}).available,true,'minutes are optional');
  assert.equal(base.minutes.flag,null);
});
