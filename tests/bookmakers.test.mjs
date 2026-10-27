import test from 'node:test';
import assert from 'node:assert/strict';
import {BOOKMAKERS,resolveBookSelection,customSelection} from '../public/bookmakers.mjs';
test('supported sportsbook choices include Polymarket and Polymarket US as distinct sources',()=>{
 const names=new Set(BOOKMAKERS.map(b=>b.key));
 assert.equal(names.size,BOOKMAKERS.length);
 assert.ok(names.has('polymarket'));assert.ok(names.has('polymarket_us'));
});
test('bookmaker region presets and custom normalization preserve costs and validate ids',()=>{
 assert.deepEqual([resolveBookSelection(),resolveBookSelection('us_ex'),resolveBookSelection('all_us')].map(s=>s.value),['us','us_ex','us,us2,us_ex']);
 assert.deepEqual(customSelection(['polymarket','draftkings']).keys,['draftkings','polymarket']);
 assert.throws(()=>resolveBookSelection('custom:fake'));
 assert.throws(()=>resolveBookSelection('custom:'));
 assert.throws(()=>resolveBookSelection('custom:polymarket,polymarket'));
 assert.throws(()=>resolveBookSelection('custom:'+Array(11).fill('draftkings').join(',')));
 assert.throws(()=>resolveBookSelection('all'));assert.throws(()=>resolveBookSelection('custom:draftkings&apiKey=bad'));
});
