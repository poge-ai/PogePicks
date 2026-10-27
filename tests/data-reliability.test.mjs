import test from 'node:test';
import assert from 'node:assert/strict';
import {auditPlayerLogs,withDataReliability} from '../lib/data-reliability.mjs';
const athlete={sport:'NBA',id:'101',name:'Alex Example',team:'CHI'};
const base={sport:'NBA',type:'player',playerId:'101',name:'Alex Example',team:'CHI',season:2026,opponent:'BOS',stat:'points',value:22,date:'2026-10-20',gameId:'g1'};
const now=new Date('2026-10-27T14:00:00Z');
const record=(field)=>({...base,...field});
test('rejects incorrect athlete, values, unsupported stats, future and non-final current-day rows',()=>{
 const cases=[record({}),record({stat:'assists',value:5}),record({gameId:'g2',date:'2026-10-21',value:30}),record({gameId:'g2',date:'2026-10-21',stat:'rebounds',value:null}),record({gameId:'g3',date:'2026-10-27'}),record({gameId:'g4',date:'2026-11-04'}),record({gameId:'g5',value:-8}),record({gameId:'g6',stat:'injury_count'}),record({gameId:'g7',name:'Another Athlete'}),record({})];
 const {rows,report}=auditPlayerLogs({rows:cases},{...athlete,now});
 assert.equal(rows.length,3);assert.equal(report.games,2);assert.equal(report.rejectedRows,7);
 assert.equal(report.issues.duplicate,1);assert.equal(report.issues.unverifiedSameDay,1);
 assert.equal(report.coverage.find(v=>v.stat==='points').games,2);
 assert.equal(report.coverage.find(v=>v.stat==='assists').percent,50);
 assert.equal(report.missingStatCategories.includes('blocks'),true);
 assert.equal(report.latestGame,'2026-10-21');
});
test('allows current date only with explicit final status; does not turn missing values to zero',()=>{
 const rows=[record({date:'2026-10-27',status:'final'}),record({date:'2026-10-27',gameId:'g3',stat:'assists',value:'',status:'final'})];
 const result=withDataReliability({rows,source:'Example',cached:true},athlete,{now});
 assert.equal(result.rows.length,1);assert.equal(result.sourceState,'cached');
 assert.equal(result.health.issues.invalidValue,1);assert.equal(result.health.games,1);
});
test('empty or inconsistent history fails closed',()=>{
 assert.throws(()=>withDataReliability({rows:[record({name:'Wrong'})]},athlete,{now}),/no safely verifiable/i);
});
