import test from 'node:test';
import assert from 'node:assert/strict';
import {selectAthlete, normalizeRealtimeLogs, getRealtimePlayerLogs, seasonsFor} from '../lib/realtime-sports.mjs';
const NOW=new Date('2026-10-27T12:00:00Z');
const user={name:'Example Athlete',team:'CHI',sport:'NBA',id:'123456'};
const searched={success:true,data:[{id:'77',displayName:'Example Athlete',team:{abbreviation:'CHI'}},{id:'98',displayName:'Example Athlete',team:{abbreviation:'BOS'}}]};
const dataset={success:true,data:{games:[
 {id:'game1',date:'2026-10-21',status:{state:'post'},opponent:{abbreviation:'BOS'},home:true,stats:{points:27,rebounds:8,assists:6}},
 {id:'game2',date:'2026-10-22',status:{state:'post'},stats:{PTS:26,REB:7,AST:8}},
 {id:'game3',date:'2026-11-05',stats:{PTS:99}},
 {id:'game4',date:'2026-10-20',status:'scheduled',stats:{PTS:55}},
 {id:'game5',date:'2026-10-19',status:'final',stats:{PTS:null,REB:0}}
]}};
test('athlete matching requires exact name and matching team, never a same-name opponent',()=>{
 assert.equal(selectAthlete(searched,user).id,'77');
 assert.throws(()=>selectAthlete(searched,{name:'Example Athlete',team:'NYK'}),/No unique athlete/);
 assert.throws(()=>selectAthlete({data:[searched.data[0],searched.data[0]]},user),/No unique athlete/);
});
test('normalized stats reject future/scheduled games and do not make missing stats into zero',()=>{
 const rows=normalizeRealtimeLogs(dataset,{...user,playerId:user.id,season:2026,now:NOW});
 assert.equal(new Set(rows.map(r=>r.gameId)).size,3);
 assert.equal(rows.find(r=>r.gameId==='game1'&&r.stat==='points').value,27);
 assert.equal(rows.find(r=>r.gameId==='game2'&&r.stat==='rebounds').value,7);
 assert.equal(rows.find(r=>r.gameId==='game5'&&r.stat==='rebounds').value,0);
 assert.equal(rows.some(r=>r.gameId==='game5'&&r.stat==='points'),false);
 assert.equal(rows.some(r=>r.gameId==='game3'||r.gameId==='game4'),false);
 assert.ok(rows.every(r=>r.source==='Realtime Sports API'));
});
test('correct season year for NBA and NFL research windows',()=>{
 assert.deepEqual(seasonsFor('NBA',NOW),[2026,2025]);
 assert.deepEqual(seasonsFor('NFL',NOW),[2026,2025]);
});
test('authenticated provider uses documented endpoints, never realsports.io, and aggregates verified logs',async()=>{
 const calls=[];const fetchImpl=async(u,init)=>{
  calls.push({url:String(u),auth:init.headers.Authorization});
  if(String(u).includes('/search?'))return Response.json(searched);
  if(String(u).includes('season=2025'))return Response.json({success:true,data:{games:[]}});
  return Response.json(dataset);
 };
 const got=await getRealtimePlayerLogs({...user,key:'testing_API_1234567890',fetchImpl,now:NOW,delay:async()=>{}});
 assert.equal(got.source.includes('Realtime Sports API'),true);
 assert.equal(got.games,3);
 assert.ok(got.rows.length>=6);
 assert.equal(got.partial,true);
 assert.equal(calls.length,3);
 assert.equal(calls[0].url.includes('/sports/basketball/leagues/nba/athletes/search?'),true);
 assert.equal(calls[1].url.includes('/athletes/77/gamelog?season=2026&seasonType=2'),true);
 assert.ok(calls.every(x=>x.auth==='Bearer testing_API_1234567890'));
 assert.ok(calls.every(x=>x.url.startsWith('https://www.realtimesportsapi.com/api/v1/')));
});
test('provider outage fails cleanly; no fabricated result rows',async()=>{
 const fail=async u=>String(u).includes('/search?')?Response.json(searched):new Response('Too many requests',{status:429});
 await assert.rejects(()=>getRealtimePlayerLogs({...user,key:'testing_API_1234567890',fetchImpl:fail,now:NOW,delay:async()=>{}}),error=>error.status===429);
});
test('NFL, MLB, NHL only map their own supported prop statistics',()=>{
 for(const [sport,stat,raw] of [['NFL','pass_yds','passingYards'],['MLB','hits','hits'],['NHL','shots_on_goal','shotsOnGoal']]){
  const logs=normalizeRealtimeLogs({data:[{id:'22',date:'2026-10-23',stats:{[raw]:5}}]},{sport,name:'Test',team:'CHI',playerId:'1',season:2026,now:NOW});
  assert.equal(logs.length,1);assert.equal(logs[0].stat,stat);
 }
});
