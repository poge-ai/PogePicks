import test from 'node:test';import assert from 'node:assert/strict';
import {bestOddsComparison,filterBestOdds,comparisonCsv,usPrice} from '../public/comparison.mjs';
const q=(player,side,point,price,book,market='player_points',updatedAt='2026-10-27T09:00:00Z')=>({participant:player,side,point,price,bookmaker:book,bookmakerKey:book.toLowerCase(),market,updatedAt});
test('best odds groups exclusively by exact player, market, line and side',()=>{
 const data=[q('John Doe','Over',24.5,-105,'Book A'),q('john   doe','Over',24.5,-115,'Book B'),q('John Doe','Under',24.5,-110,'Book A'),q('john doe','Under',24.5,+105,'Book B'),q('John Doe','Over',25.5,+110,'Book C'),q('Jane Doe','Over',24.5,+140,'Book D'),q('John Doe','Over',24.5,+500,'Other market','player_assists')];
 const rows=bestOddsComparison(data,'player_points');assert.equal(rows.length,4);
 const over=rows.find(r=>r.participant==='John Doe'&&r.point===24.5&&r.side==='over');assert.equal(over.providers,2);assert.equal(over.best.bookmaker,'Book A');assert.ok(over.advantage>0);assert.ok(over.advantage<.1);assert.equal(over.noVigBooks,2);
 assert.ok(!rows.some(r=>r.best.bookmaker==='Other market'));
});
test('one bookmaker means no spread, missing opposite side means no no-vig',()=>{
 const [r]=bestOddsComparison([q('One','over',10.5,-110,'A')],'player_points');assert.equal(r.advantage,null);assert.equal(r.noVigConsensus,null);assert.equal(r.providers,1);
});
test('newer updates win against older, even if worse price',()=>{
 const rows=bestOddsComparison([q('One','over',10.5,+130,'A','player_points','2026-10-26T01:00:00Z'),q('One','over',10.5,+105,'A','player_points','2026-10-27T09:00:00Z')],'player_points');assert.equal(rows[0].best.price,105);
});
test('sort, filter and CSV respect displayed figures',()=>{
 const result=bestOddsComparison([q('John, Jr','Over',24.5,+100,'A'),q('John, Jr','Over',24.5,-110,'B')],'player_points');assert.equal(filterBestOdds(result,{search:'john',side:'over'}).length,1);
 const csv=comparisonCsv(result,{sport:'NBA'});assert.match(csv,/"John, Jr"/);assert.match(csv,/improvement_vs_worst_pp/);assert.equal(usPrice(-105),'-105');assert.equal(usPrice(+105),'+105');
});
test('invalid lines or prices excluded',()=>{assert.equal(bestOddsComparison([q('A','over',2,0,'B'),q('A','over',2,99,'B'),q('A','over',null,-110,'B')]).length,0)});
test('display preserves the offered price rather than rounding a fractional quote',()=>{assert.equal(usPrice(125.5),'+125.5');assert.equal(usPrice(-110.25),'-110.25');});

test('CSV does not permit spreadsheet formula injection from provider labels',()=>{const [item]=bestOddsComparison([q('=CMD()','over',20.5,-110,'@badbook')],'player_points');const csv=comparisonCsv([item]);assert.match(csv,/\'=CMD\(\)/);assert.match(csv,/\'@badbook/);});
