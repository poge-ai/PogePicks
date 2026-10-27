import test from 'node:test';import assert from 'node:assert/strict';
import {parseLeagueGamelog,getPlayerGameLogs,clearMultiLogsCache,seasonsFor,statFor} from '../lib/multi-game-logs.mjs';
const make=(cats)=>({events:{'101':{gameDate:'2026-10-20T20:00:00Z',opponent:{abbreviation:'BOS'},atVs:'@',gameResult:'W'},'102':{gameDate:'2026-10-21',opponent:{abbreviation:'CHI'},atVs:'vs',gameResult:'L'}},seasonTypes:[{id:'2',categories:cats}]});
const c=(displayName,labels,stats)=>({displayName,labels,events:[{eventId:'101',stats}]});
const get=(sport,payload)=>parseLeagueGamelog(payload,{sport,playerId:'123',name:'Example Athlete',team:'CHI',season:2026,now:new Date('2026-10-27')});
test('NFL yards are disambiguated using passing/rushing/receiving categories',()=>{
 const rows=get('NFL',make([c('Passing',['YDS','TD','CMP/ATT'],['251','2','19-29']),c('Rushing',['YDS'],['34']),c('Receiving',['REC','YDS'],['4','48'])]));
 assert.deepEqual(Object.fromEntries(rows.map(r=>[r.stat,r.value])),{pass_yds:251,pass_tds:2,rush_yds:34,receptions:4,rec_yds:48});
 assert.equal(rows.every(r=>r.home===false),true);
});
test('MLB batter hits and pitcher Ks do not confuse hits allowed or hitter strikeouts',()=>{
 const rows=get('MLB',make([c('Batting',['H','TB','RBI','SO'],['2','4','3','1']),c('Pitching',['SO','H'],['8','5'])]));
 assert.deepEqual(Object.fromEntries(rows.map(r=>[r.stat,r.value])),{hits:2,total_bases:4,rbis:3,strikeouts:8});
});
test('NHL captures skater stats, goalie saves and omits missing values',()=>{
 const rows=get('NHL',make([c('Skating',['G','A','SOG','PTS'],['1','2','5','3']),c('Goaltending',['SV','SA'],['29','33'])]));
 assert.deepEqual(Object.fromEntries(rows.map(r=>[r.stat,r.value])),{goals:1,assists:2,shots_on_goal:5,points:3,saves:29});
 assert.equal(statFor('NHL','SA','goaltending'),null);
});
test('No invented 0s or future and playoff games',()=>{
 const data=make([c('Passing',['YDS','TD'],['--','DNP'])]);data.seasonTypes.push({id:'3',categories:[c('Passing',['YDS'],['500'])]});
 assert.equal(get('NFL',data).length,0);
 const future=make([c('Passing',['YDS'],['300'])]);future.events['101'].gameDate='2026-12-01';assert.equal(get('NFL',future).length,0);
});
test('Season calendars align with league conventions',()=>{
 assert.deepEqual(seasonsFor('NFL',new Date('2026-10-27')),[2026,2025]);
 assert.deepEqual(seasonsFor('MLB',new Date('2026-10-27')),[2026,2025]);
 assert.deepEqual(seasonsFor('NHL',new Date('2026-10-27')),[2027,2026]);
});
test('Live loader isolates sport cache and reports incomplete seasons',async()=>{
 clearMultiLogsCache();let count=0;
 const fetchImpl=async url=>{
  count++;const u=new URL(url);
  if(u.searchParams.get('season')==='2025')return new Response('{}',{status:404});
  return Response.json(make([c('Passing',['YDS'],['311'])]));
 };
 const a=await getPlayerGameLogs({sport:'NFL',id:'123',name:'Example',now:new Date('2026-10-27'),fetchImpl});
 assert.equal(a.partial,true);assert.equal(a.games,1);assert.equal(a.rows[0].value,311);assert.equal(a.rows[0].stat,'pass_yds');
 const cached=await getPlayerGameLogs({sport:'NFL',id:'123',name:'Example',now:new Date('2026-10-27'),fetchImpl});
 assert.equal(cached.cached,true);assert.equal(count,2);
 await getPlayerGameLogs({sport:'MLB',id:'123',name:'Example',now:new Date('2026-10-27'),fetchImpl});assert.equal(count,4);
});
