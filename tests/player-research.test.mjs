import test from 'node:test';
import assert from 'node:assert/strict';
import {researchGames,researchSummary} from '../public/player-research.mjs';

const candidate={model:{matchup:{opponentId:'nba:BOS'},evidence:[
 {id:'third',date:'2026-10-03',value:7,opponentId:'nba:BOS',home:null,minutes:null},
 {id:'first',date:'2026-10-01',value:0,opponentId:'nba:NYK',home:true,minutes:0},
 {id:'second',date:'2026-10-02',value:5,opponentId:'nba:BOS',home:false,minutes:32},
 {id:'fourth',date:'2026-10-04',value:null,opponentId:'nba:BOS',home:false,minutes:35},
],chart:[{id:'second',date:'2026-10-02',value:5,opponent:'BOS',stats:{points:5}}]}};

test('history filters before taking the recent window and preserves recorded zeroes',()=>{
 assert.deepEqual(researchGames(candidate,{window:'all'}).map(r=>r.value),[0,5,7]);
 assert.deepEqual(researchGames(candidate,{window:1,opponentOnly:true}).map(r=>r.id),['third']);
 assert.deepEqual(researchGames(candidate,{window:1,venue:'home'}).map(r=>r.id),['first']);
 assert.deepEqual(researchGames(candidate,{venue:'away'}).map(r=>r.id),['second']);
 assert.equal(researchGames(candidate,{window:'all'})[0].opponent,'NYK');
 assert.equal(researchGames(candidate,{venue:'away'})[0].stats.points,5);
});
test('unknown minutes and unknown venues never qualify for a requested split',()=>{
 assert.deepEqual(researchGames(candidate,{minMinutes:30}).map(r=>r.id),['second']);
 assert.deepEqual(researchGames(candidate,{minMinutes:0}).map(r=>r.id),['first','second']);
 assert.deepEqual(researchGames(candidate,{venue:'home',minMinutes:30}),[]);
});
test('summary snapshots work without full evidence and filters never mutate the report',()=>{
 const before=JSON.stringify(candidate);researchGames(candidate,{window:'all'});
 assert.equal(JSON.stringify(candidate),before);
 const snapshot={model:{chart:[{id:'a',date:'2026-10-01',value:1,opponentId:'unresolved'}]}};
 assert.equal(researchGames(snapshot)[0].opponent,'Unknown');
 assert.deepEqual(researchGames(snapshot,{opponentOnly:true}),[]);
});
test('historical hit rate excludes pushes while the outcome distribution retains them',()=>{
 const rows=researchGames(candidate,{window:'all'});
 assert.deepEqual(researchSummary(rows,5,'over'),{games:3,hits:1,pushes:1,misses:1,decided:2,hitRate:.5,average:4,median:5});
 assert.equal(researchSummary(rows,6,'under').hits,2);
 assert.equal(researchSummary([{value:5},{value:5}],5,'over').hitRate,null);
});
test('empty samples stay unavailable, even samples have the actual median',()=>{
 assert.deepEqual(researchSummary([],5,'over'),{games:0,hits:0,pushes:0,misses:0,decided:0,hitRate:null,average:null,median:null});
 assert.equal(researchSummary([{value:1},{value:9},{value:2},{value:4}],3,'under').median,3);
});
