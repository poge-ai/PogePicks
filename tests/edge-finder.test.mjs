import test from 'node:test';import assert from 'node:assert/strict';
import {plusEv,arbitrage,cheatSheet} from '../public/edge-finder.mjs';
import {impliedProbability} from '../public/research.mjs';

const NOW=Date.parse('2026-12-23T18:00:00Z'),fresh=new Date(NOW-30000).toISOString(),stale=new Date(NOW-4*3600000).toISOString();
function offer(participant,market,point,side,price,{book='caesars',fair=null,eventId='g1',updatedAt=fresh,settlement='full_game'}={}){
  const best={price,bookmaker:book,bookmakerKey:book,implied:impliedProbability(price),updatedAt};
  return {key:`${market}|${participant}|${point}|${side}`,market,participant,point,side,settlement,best,providers:3,noVigConsensus:fair,noVigBooks:fair?3:0,updatedAt,eventId,eventLabel:'A @ B'};
}

test('+EV lists only fresh lines whose best price beats the fair price, biggest EV first',()=>{
  const rows=plusEv([
    offer('A One','player_points',20.5,'over',110,{fair:0.47}),    // slightly negative
    offer('B Two','player_threes',2.5,'over',120,{fair:0.55}),     // good edge
    offer('C Three','player_assists',5.5,'over',-130,{fair:0.5}),  // negative
    offer('D Four','player_points',22.5,'over',130,{fair:0.6,updatedAt:stale}), // stale
    offer('E Five','player_points',22.5,'over',130,{fair:null}),   // no fair price
  ],{now:NOW,minEdge:0.0001});
  assert.deepEqual(rows.map(r=>r.participant),['B Two']);
  assert.ok(rows[0].ev>0&&rows[0].edge>0);
  assert.equal(rows[0].marketLabel,'3-pointers');
});

test('arbitrage needs opposite sides at different books, fresh, with break-evens under 100%',()=>{
  const rows=arbitrage([
    offer('P One','player_points',20.5,'over',110,{book:'bookA'}),
    offer('P One','player_points',20.5,'under',110,{book:'bookB'}),   // 0.476+0.476 = 0.952 -> arb
    offer('P Two','player_points',20.5,'over',-110,{book:'bookA'}),
    offer('P Two','player_points',20.5,'under',-110,{book:'bookB'}),  // no arb
    offer('P Three','player_points',20.5,'over',120,{book:'bookA'}),
    offer('P Three','player_points',20.5,'under',120,{book:'bookA'}), // same book: ignored
    offer('P Four','player_points',20.5,'over',120,{book:'bookA',updatedAt:stale}),
    offer('P Four','player_points',20.5,'under',120,{book:'bookB'}),  // stale leg: ignored
    offer('P Five','player_points',20.5,'over',120,{book:'bookA'}),
    offer('P Five','player_points',21.5,'under',120,{book:'bookB'}),  // different lines: not a pair
  ],{now:NOW,stake:100});
  assert.deepEqual(rows.map(r=>r.participant),['P One']);
  const [r]=rows;
  assert.ok(Math.abs(r.legs[0].stake+r.legs[1].stake-100)<1e-9);
  const payoutA=r.legs[0].stake*2.1,payoutB=r.legs[1].stake*2.1;assert.ok(Math.abs(payoutA-payoutB)<1e-9);
  assert.ok(r.profit>0&&Math.abs(r.profit-(payoutA-100))<1e-9);
});

test('moneyline arbitrage pairs the two teams of one game',()=>{
  const rows=arbitrage([offer('Boston','h2h',null,'win',150,{book:'a'}),offer('New York','h2h',null,'win',-105,{book:'b'})],{now:NOW});
  assert.equal(rows.length,1);assert.match(rows[0].participant,/Boston \/ New York|New York \/ Boston/);
  assert.equal(arbitrage([offer('Boston','h2h',null,'win',150,{book:'a'}),offer('New York','h2h',null,'win',-200,{book:'b'})],{now:NOW}).length,0);
  assert.equal(arbitrage([offer('Boston','h2h',null,'win',500,{book:'a'})],{now:NOW}).length,0,'one side alone is not a pair');
});

test('the cheat sheet groups the best lines by market, capped per market',()=>{
  const offers=Array.from({length:8},(_,i)=>offer(`Pl ${i}`,'player_points',20.5,'over',110+i*5,{fair:0.55,eventId:'g'+i})).concat([offer('Th One','player_threes',2.5,'over',120,{fair:0.55,eventId:'gx'})]);
  const sheet=cheatSheet(offers,{now:NOW,perMarket:5});
  assert.deepEqual(sheet.map(s=>s.label),['3-pointers','points']);
  assert.equal(sheet.find(s=>s.market==='player_points').rows.length,5);
  assert.deepEqual(cheatSheet([],{now:NOW}),[]);assert.deepEqual(plusEv(null,{now:NOW}),[]);assert.deepEqual(arbitrage(undefined,{now:NOW}),[]);
});
