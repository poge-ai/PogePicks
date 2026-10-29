import test from 'node:test';
import assert from 'node:assert/strict';
import {createNbaApi} from '../lib/nba-api.mjs';
import {parseNbaStats} from '../lib/auto-provider-logs.mjs';
import {parseLeagueGamelog} from '../lib/multi-game-logs.mjs';
import {flattenPlayers,findProviderTeam} from '../lib/rosters.mjs';
import {teamFor} from '../public/teams.mjs';
const now=new Date('2026-10-29T18:00:00Z');
const identity={name:'Fixture Guard',id:'123',team:'CHI',season:'2026-27',providerPlayerId:'999',now};
const payload=rows=>({resultSets:[{headers:['GAME_ID','PLAYER_ID','GAME_DATE','MATCHUP','WL','MIN','PTS','REB'],rowSet:rows}]});
test('NBA source rejects invalid dates, mismatched league IDs and DNP zero rows',()=>{
 const rows=parseNbaStats(payload([['1','999','FEB 30, 2026','CHI @ BOS','W',30,20,2],['2','888','OCT 28, 2026','CHI @ BOS','W',30,20,2],['3','999','OCT 28, 2026','CHI @ BOS','W',0,0,0]]),identity);
 assert.equal(rows.length,0);
});
test('NBA native source retains explicit same-day final status, minutes and actual historical team',()=>{
 const rows=parseNbaStats(payload([['1','999','OCT 29, 2026','LAL @ BOS','W','31:30',20,0]]),identity);
 assert.equal(rows.length,2);assert.equal(rows[0].final,true);assert.equal(rows[0].gameTeam,'LAL');assert.equal(rows[0].minutes,31.5);assert.equal(rows[0].team,'CHI');
});
test('NBA ESPN source skips DNP and preserves a completed same-day game',()=>{
 const value={events:{'1':{date:'2026-10-29',completed:true,opponent:{abbreviation:'BOS'},atVs:'@'},'2':{date:'2026-10-28',didNotPlay:true,opponent:{abbreviation:'BOS'}}},seasonTypes:[{id:'2',categories:[{labels:['PTS'],events:[{eventId:'1',stats:['20']},{eventId:'2',stats:['0']}]}]}]};
 const rows=parseLeagueGamelog(value,{sport:'NBA',playerId:'123',name:'Fixture Guard',team:'CHI',season:2027,now});assert.equal(rows.length,1);assert.equal(rows[0].final,true);
});
test('ambiguous NBA roster identities never silently select the last matching entry',()=>{
 assert.equal(flattenPlayers({athletes:[{id:'1',displayName:'One'},{id:'1',displayName:'Different'}]}).length,0);
 assert.equal(findProviderTeam([{id:'1',displayName:'Chicago Bulls'},{id:'2',displayName:'Chicago Bulls'}],teamFor('NBA','CHI')),null);
});
test('NBA service excludes an entire conflicting player game and identifies missing historical-team context',async()=>{
 const row=(gameId,value)=>({sport:'NBA',type:'player',playerId:'123',name:'Fixture Guard',team:'CHI',gameId,opponent:'BOS',date:'2026-10-28',home:true,stat:'points',value,source:'ESPN'});
 const api=createNbaApi({now:()=>+now,roster:async()=>({sport:'NBA',code:'CHI',team:'Chicago Bulls',players:[{id:'123',name:'Fixture Guard'}]}),playerLogs:async()=>({sport:'NBA',playerId:'123',source:'ESPN',rows:[row('1',20),row('1',30),row('2',0)]})});
 const got=await api.playerGames('espn:123','CHI');assert.equal(got.data.games,1);assert.equal(got.data.gameRecords[0].stats.points,0);assert.equal(got.data.gameRecords[0].teamId,null);assert.equal(got.data.integrity.conflictingGames,1);
});
test('opposing team schedules with conflicting final scores do not produce a head-to-head claim',async()=>{
 const api=createNbaApi({now:()=>+now,teamLogs:async({team})=>({sport:'NBA',team,source:'ESPN',games:[{id:'1',sport:'NBA',team,opponent:team==='CHI'?'BOS':'CHI',scoreFor:team==='CHI'?110:101,scoreAgainst:team==='CHI'?100:110,total:210,result:'W',home:team==='CHI',date:'2026-10-28',startsAt:'2026-10-28T18:00:00Z',season:2027,seasonType:2}]})});
 const got=await api.headToHead('CHI','BOS');assert.equal(got.data.games.length,0);assert.equal(got.data.conflictingGames,1);assert.equal(got.meta.partial,true);
});
test('NBA source parsers exclude conflicting duplicate game values before deduplication',()=>{
 const native=payload([['1','999','OCT 28, 2026','CHI @ BOS','W',30,20,2],['1','999','OCT 28, 2026','CHI @ BOS','W',30,40,2]]);assert.equal(parseNbaStats(native,identity).length,0);
 const espn={events:{'1':{date:'2026-10-28',opponent:{abbreviation:'BOS'}}},seasonTypes:[{id:'2',categories:[{labels:['PTS'],events:[{eventId:'1',stats:['20']},{eventId:'1',stats:['40']}]}]}]};
 assert.equal(parseLeagueGamelog(espn,{sport:'NBA',playerId:'123',name:'Fixture Guard',team:'CHI',season:2027,now}).length,0);
});
test('NBA ESPN game logs reject a mismatched athlete ID or season before stamping selected identity',()=>{
 assert.throws(()=>parseLeagueGamelog({athlete:{id:'999'}},{sport:'NBA',playerId:'123',season:2027,now}),/athlete ID/);
 assert.throws(()=>parseLeagueGamelog({athlete:{id:'123'},season:{year:2025}},{sport:'NBA',playerId:'123',season:2027,now}),/season/);
});
