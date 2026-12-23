import test from 'node:test';import assert from 'node:assert/strict';
import {altPrice} from '../public/alt-lines.mjs';
import {impliedProbability} from '../public/research.mjs';
const NOW=Date.parse('2026-12-23T18:00:00Z'),fresh=new Date(NOW-60000).toISOString(),old=new Date(NOW-3*3600000).toISOString();
const o=(market,participant,point,side,price,o2={})=>({market,participant,point,side,best:{price,implied:impliedProbability(price),bookmaker:o2.book||'Book',updatedAt:o2.at||fresh}});
test('a 3+ rung uses the Over 2.5 alternate price, best price wins',()=>{
  const pool=[o('player_threes_alternate','Stephen Curry',2.5,'over',-250),o('player_threes_alternate','Stephen Curry',2.5,'over',-200,{book:'FD'}),o('player_threes_alternate','Stephen Curry',3.5,'over',120),o('player_threes_alternate','Stephen Curry',2.5,'under',200)];
  const r=altPrice(pool,{player:'Stephen Curry',stat:'threes',threshold:3,now:NOW});assert.equal(r.price,-200);assert.equal(r.bookmaker,'FD');
  assert.equal(altPrice(pool,{player:'Stephen Curry',stat:'threes',threshold:4,now:NOW}).price,120);
});
test('the main market counts when its line is exactly N-0.5',()=>{
  const pool=[o('player_points','Jalen Brunson',24.5,'over',-110)];
  assert.equal(altPrice(pool,{player:'Jalen Brunson',stat:'points',threshold:25,now:NOW}).price,-110);
  assert.equal(altPrice(pool,{player:'Jalen Brunson',stat:'points',threshold:26,now:NOW}),null);
});
test('stale quotes, other players, other stats and bad input are ignored',()=>{
  const pool=[o('player_threes_alternate','Stephen Curry',2.5,'over',-200,{at:old}),o('player_threes_alternate','Klay Thompson',2.5,'over',-200),o('player_points_alternate','Stephen Curry',2.5,'over',-200)];
  assert.equal(altPrice(pool,{player:'Stephen Curry',stat:'threes',threshold:3,now:NOW}),null);
  assert.equal(altPrice(pool,{player:'Stephen Curry',stat:'steals',threshold:3,now:NOW}),null);
  assert.equal(altPrice(pool,{player:'',stat:'threes',threshold:3,now:NOW}),null);assert.equal(altPrice(null,{player:'x',stat:'threes',threshold:3}),null);
  assert.equal(altPrice([o('player_threes_alternate','Stéphen Curry',2.5,'over',150)],{player:'Stephen Curry',stat:'threes',threshold:3,now:NOW}).price,150,'accents ignored');
});
