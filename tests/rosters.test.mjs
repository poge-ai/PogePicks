import test from 'node:test';
import assert from 'node:assert/strict';
import {flattenPlayers,findProviderTeam} from '../lib/rosters.mjs';
test('flat, grouped and nested provider roster shapes',()=>{
 const raw=[{id:'123',displayName:'Athlete One',position:{abbreviation:'QB'}},{athlete:{id:'124',displayName:'Athlete Two',position:{abbreviation:'WR'}}}];
 assert.equal(flattenPlayers({athletes:raw}).length,2);
 assert.equal(flattenPlayers({athletes:[{items:raw},{items:raw}]}).length,2);
 assert.equal(flattenPlayers({team:{athletes:raw}}).length,2);
 assert.equal(flattenPlayers({athletes:[{displayName:'Fake ID'},{id:'abc',displayName:'invalid'}]}).length,0);
});
test('provider names match canonical franchise; legacy and alternate names normalized',()=>{
 const teams=[{team:{id:'1',displayName:'Los Angeles Clippers',abbreviation:'LAC'}},{team:{id:'2',displayName:'Oakland Athletics',abbreviation:'OAK'}}];
 assert.equal(findProviderTeam(teams,{name:'LA Clippers',code:'LAC'}).id,'1');
 assert.equal(findProviderTeam(teams,{name:'Athletics',code:'ATH'}).id,'2');
});
