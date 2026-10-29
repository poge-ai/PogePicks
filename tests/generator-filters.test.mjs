import test from 'node:test';
import assert from 'node:assert/strict';
import {assessedLines,lineProbability,lineExpired} from '../public/generator-filters.mjs';
const now=Date.parse('2026-10-29T18:00:00Z');
const candidate=(id,price,p,team='CHI',extra={})=>({id,player:{name:id,team},quote:{price,bookmaker:'Example Book',updatedAt:new Date(now).toISOString(),startsAt:new Date(now+86400000).toISOString()},model:{evidenceReady:p!==null,probability:p},eligible:true,...extra});
const rows=[candidate('A',-200,.75),candidate('B',-100,.55,'BOS'),candidate('C',100,.65),candidate('D',200,null,'BOS'),candidate('E',-110,.45,'CHI',{eligible:false})];
test('assessed filters combine player team, odds payout and available model probability without mutating the report',()=>{
 const original=structuredClone(rows),result=assessedLines(rows,{team:'CHI',minOdds:-150,maxOdds:150,minProbability:60},now);
 assert.deepEqual(result.map(c=>c.id),['C']);assert.deepEqual(rows,original);assert.equal(lineProbability(rows[3]),null);
});
test('American bounds compare equivalent even-money prices and reject invalid or reversed ranges',()=>{
 assert.deepEqual(assessedLines(rows,{minOdds:-100,maxOdds:100},now).map(c=>c.id),['B','C']);
 for(const filters of [{minOdds:0},{maxOdds:99},{minOdds:200,maxOdds:-110},{minProbability:80,maxProbability:40},{minProbability:-1},{maxProbability:101}])assert.throws(()=>assessedLines(rows,filters,now));
});
test('unknown probability stays unavailable even with a zero lower bound and sorts last in either direction',()=>{
 assert.equal(assessedLines(rows,{minProbability:0},now).length,4);
 assert.deepEqual(assessedLines(rows,{sort:'probability-desc'},now).map(c=>c.id),['A','C','B','E','D']);
 assert.deepEqual(assessedLines(rows,{sort:'probability-asc'},now).map(c=>c.id),['E','B','C','A','D']);
 assert.deepEqual(assessedLines(rows,{sort:'odds-desc'},now).map(c=>c.id),['D','B','C','E','A']);
 assert.equal(lineProbability({...rows[0],model:{evidenceReady:false,probability:.99}}),null);
});
test('expired prices leave the experimental-candidate filter while manual scenarios retain their supplied assumptions',()=>{
 const later=now+21*60000;
 assert.equal(assessedLines(rows,{status:'eligible'},later).length,0);assert.equal(assessedLines(rows,{status:'review'},later).length,5);
 assert.equal(lineExpired({...rows[0],manual:true},later),false);
 assert.equal(assessedLines(rows,{search:'example',status:'review'},now).length,1);
 assert.equal(lineExpired({...rows[0],quote:{...rows[0].quote,startsAt:new Date(now).toISOString()}},now),true);
});
