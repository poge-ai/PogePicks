import test from 'node:test';
import assert from 'node:assert/strict';
import {teamAnalysisData} from '../public/team-analysis.mjs';
const game={id:'a',sport:'NBA',team:'CHI',opponent:'BOS',date:'2026-10-28',startsAt:'2026-10-28T18:00:00Z',home:true,scoreFor:118};
test('team charts use actual scoring records and preserve zero scores without inventing other team stats',()=>{
 const data=teamAnalysisData({sport:'NBA',team:'CHI',source:'ESPN fixture',fetchedAt:'2026-10-29T18:00:00Z',games:[game,{...game,id:'b',scoreFor:0}]},{sport:'NBA',team:'CHI',name:'Chicago Bulls'});
 assert.equal(data.games,2);assert.deepEqual(data.rows.map(r=>r.value),[118,0]);assert.ok(data.rows.every(r=>r.type==='team'&&r.stat==='points'));assert.equal(data.health.latestGame,'2026-10-28');assert.equal(data.retrievedAt,'2026-10-29T18:00:00Z');
});
test('team charts reject mismatched identities and numeric strings instead of turning missing data into zero',()=>{
 assert.throws(()=>teamAnalysisData({sport:'NBA',team:'BOS',games:[]},{sport:'NBA',team:'CHI',name:'Chicago Bulls'}),/identity/);
 const data=teamAnalysisData({sport:'NBA',team:'CHI',games:[{...game,scoreFor:'118'}]},{sport:'NBA',team:'CHI',name:'Chicago Bulls'});assert.equal(data.rows.length,0);
});
test('baseball and hockey score histories use their native units',()=>{
 for(const [sport,team,stat] of [['MLB','CHC','runs'],['NHL','CHI','goals']]){const data=teamAnalysisData({sport,team,games:[{...game,sport,team,scoreFor:3}]},{sport,team,name:'Selected team'});assert.equal(data.rows[0].stat,stat);}
});
test('team chart duplicates do not inflate hit rates and conflicting IDs are excluded',()=>{
 const data=teamAnalysisData({sport:'NBA',team:'CHI',games:[game,game,{...game,scoreFor:99},{...game,id:'b',scoreFor:101},{...game,id:'bad',date:'2026-02-31'}]},{sport:'NBA',team:'CHI',name:'Chicago Bulls'});assert.deepEqual(data.rows.map(r=>r.gameId),['b']);assert.equal(data.health.rejectedRows,2);
});
