import test from 'node:test';
import assert from 'node:assert/strict';
import {createNbaApi} from '../lib/nba-api.mjs';
import {routeNbaApi} from '../lib/nba-http.mjs';
import {formSummary} from '../lib/nba-model.mjs';
const now=Date.parse('2026-10-29T18:00:00Z');
export function fixtureApi(overrides={}){
 return createNbaApi({now:()=>now,
  roster:async(sport,code)=>({sport,code,team:'Chicago Bulls',updatedAt:new Date(now).toISOString(),source:'Fixture ESPN roster',players:[{id:'123',name:'Fixture Guard',position:'PG'}]}),
  playerLogs:async()=>({sport:'NBA',playerId:'123',source:'Fixture ESPN',retrievedAt:new Date(now).toISOString(),rows:[0,1,2].flatMap((i)=>['points','rebounds'].map(stat=>({sport:'NBA',type:'player',playerId:'123',name:'Fixture Guard',team:'CHI',gameId:String(100+i),opponent:'BOS',date:`2026-10-${28-i}`,home:i===0,stat,value:stat==='points'?[25,27,23][i]:0,source:'ESPN'})))}),
  teamLogs:async({team})=>({sport:'NBA',team,source:'Fixture ESPN',fetchedAt:new Date(now).toISOString(),games:[{id:'1',sport:'NBA',team,opponent:team==='CHI'?'BOS':'CHI',scoreFor:team==='CHI'?110:100,scoreAgainst:team==='CHI'?100:110,total:210,result:team==='CHI'?'W':'L',home:team==='CHI',date:'2026-10-28',startsAt:'2026-10-28T18:00:00Z',season:2027,seasonType:2}]}),
  schedule:async()=>({sport:'NBA',verifiedSource:'Fixture ESPN',fetchedAt:new Date(now).toISOString(),events:[{homeTeam:'Chicago Bulls',awayTeam:'Boston Celtics',startsAt:'2026-10-30T18:00:00Z'}]}),...overrides});
}
test('NBA API publishes 30 team identities and derives roster identity before fetching player logs',async()=>{
 const api=fixtureApi();assert.equal(api.teams().data.length,30);assert.equal(api.teams().data[0].id,'nba:ATL');
 const roster=await api.roster('CHI');assert.equal(roster.data.players[0].nbaApiId,'espn:123');
 const logs=await api.playerGames('espn:123','CHI');assert.equal(logs.data.games,3);assert.equal(logs.data.gameRecords.length,3);assert.equal(logs.data.gameRecords[0].stats.rebounds,0);
 await assert.rejects(api.playerGames('nba:123','CHI'),/namespaced/);await assert.rejects(api.playerGames('espn:999','CHI'),/roster/);await assert.rejects(api.playerGames('espn:123','CHI',{name:'Wrong Athlete'}),/do not match/);
});
test('NBA recent form excludes pushes from decided rates and keeps missing data distinct',async()=>{
 const api=fixtureApi(),form=await api.form('espn:123','CHI',{stat:'points',line:25,window:5});
 assert.equal(form.data.sample,3);assert.equal(form.data.average,25);assert.equal(form.data.over,1);assert.equal(form.data.under,1);assert.equal(form.data.pushes,1);assert.equal(form.data.overRate,.5);
 assert.equal(formSummary([],{stat:'points'}).average,null);assert.equal(formSummary([],{stat:'points',line:25}).overRate,null);
});
test('NBA head-to-head merges the two team perspectives once per game',async()=>{
 const result=await fixtureApi().headToHead('CHI','BOS',{seasons:2,line:210});assert.equal(result.data.games.length,1);assert.equal(result.data.summary.pushes,1);assert.equal(result.data.summary.wins,1);
 assert.equal((await fixtureApi().headToHead('CHI','BOS',{line:''})).data.summary.lineValid,false,'a blank line is not a zero-point comparison');
});
test('versioned NBA routes expose structured errors without exposing upstream internals',async()=>{
 const api=fixtureApi(),route=path=>routeNbaApi(new URL('http://localhost/api/v1/nba'+path),api);
 assert.equal((await route('/teams')).body.apiVersion,'1');assert.equal((await route('/teams/FAKE/roster')).status,400);assert.equal((await route('/schedule?days=999')).status,400);assert.equal((await route('/teams/CHI/games?seasons=999')).status,400);assert.equal((await route('/missing')).body.error.code,'NOT_FOUND');
});
