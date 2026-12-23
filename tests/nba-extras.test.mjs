import test from 'node:test';import assert from 'node:assert/strict';
import {parseScoreboard,parseBoxScore,parseInjuries,createExtrasService,validDay,validEventId} from '../lib/nba-extras.mjs';

const done={type:{state:'post',completed:true,shortDetail:'Final'}},live={type:{state:'in',completed:false,shortDetail:'Q3 4:12'}};
const comp=(id,status,home='Boston Celtics',away='New York Knicks',hs='100',as='90')=>({id,date:'2026-12-22T01:00:00Z',status,competitors:[{homeAway:'home',score:hs,team:{id:'2',displayName:home}},{homeAway:'away',score:as,team:{id:'18',displayName:away}}]});
const athlete=(id,name,pos,stats,extra={})=>({athlete:{id,displayName:name,position:{abbreviation:pos}},starter:true,didNotPlay:false,stats,...extra});
const group=(rows)=>({keys:['minutes','points','rebounds','assists','threePointFieldGoalsMade-threePointFieldGoalsAttempted'],labels:['MIN','PTS','REB','AST','3PT'],athletes:rows});
const summary=(status,homeRows,awayRows,hs='100',as='90')=>({header:{id:'401',competitions:[comp('401',status,undefined,undefined,hs,as)]},boxscore:{players:[{team:{id:'2'},statistics:[group(homeRows)]},{team:{id:'18'},statistics:[group(awayRows)]}]}});
const home=[athlete('1','Jayson Tatum','F',['36','60','8','5','4-9']),athlete('2','Bench Guy','G',['12','40','2','1','1-3'],{starter:false}),athlete('3','Inactive Guy','C',[],{didNotPlay:true,reason:'Coach\u2019s decision',starter:false})];
const away=[athlete('10','Jalen Brunson','G',['38','90','3','9','3-8'])];

test('scoreboard: games with identified teams, sorted, with status',()=>{
  const games=parseScoreboard({events:[{id:'400002',date:'2026-12-22T03:00:00Z',competitions:[comp('400002',live)]},{id:'400001',date:'2026-12-22T01:00:00Z',competitions:[comp('400001',done)]},
    {id:'400003',competitions:[comp('400003',done,'Seattle SuperSonics')]},{id:'x',competitions:[comp('x',done)]}]});
  assert.deepEqual(games.map(g=>g.id),['400001','400002']);
  assert.equal(games[0].home.code,'BOS');assert.equal(games[0].away.code,'NYK');assert.equal(games[0].status.completed,true);assert.equal(games[1].status.state,'in');
  assert.throws(()=>parseScoreboard({}),/invalid/);
});

test('box score: players by team, starters first, DNP kept with the reason, points reconcile',()=>{
  const box=parseBoxScore(summary(done,home,away),{id:'401'});
  assert.deepEqual(box.teams.map(t=>t.code),['NYK','BOS'],'away first, then home');
  const bos=box.teams[1];
  assert.deepEqual(bos.players.map(p=>p.name),['Jayson Tatum','Bench Guy','Inactive Guy']);
  assert.equal(bos.players[0].stats.PTS,'60');assert.equal(bos.players[0].stats['3PT'],'4-9');assert.equal(bos.players[0].position,'F');
  assert.equal(bos.players[2].played,false);assert.match(bos.players[2].reason,/decision/);assert.equal(bos.players[2].stats.PTS,'');
});

test('box score: wrong game, unidentified team and non-adding points are rejected; live games are not reconciled',()=>{
  assert.throws(()=>parseBoxScore(summary(done,home,away),{id:'999'}),/does not match/);
  assert.throws(()=>parseBoxScore(summary(done,home,away,'101'),{id:'401'}),/do not match the final score/);
  assert.doesNotThrow(()=>parseBoxScore(summary(live,home,away,'55','40'),{id:'401'}));
  const bad=summary(done,home,away);bad.header.competitions[0].competitors[0].team.displayName='Seattle SuperSonics';
  assert.throws(()=>parseBoxScore(bad,{id:'401'}),/could not be identified/);
  const odd=summary(done,home,away);odd.boxscore.players[0].team.id='77';assert.throws(()=>parseBoxScore(odd,{id:'401'}),/team does not match/);
});

test('injuries: grouped by team with the status as reported; junk rows are dropped',()=>{
  const teams=parseInjuries({injuries:[
    {displayName:'New York Knicks',injuries:[{athlete:{displayName:'Mitchell Robinson',position:{abbreviation:'C'}},status:'Out',shortComment:'Ankle surgery. Out for the season.',date:'2026-12-01T00:00:00Z'},{athlete:{displayName:''},status:'Out'},{athlete:{displayName:'No Status'}}]},
    {displayName:'Boston Celtics',injuries:[{athlete:{displayName:'Jaylen Brown',position:{abbreviation:'G-F'}},status:'Day-To-Day',details:{type:'Knee'}}]},
    {displayName:'Seattle SuperSonics',injuries:[{athlete:{displayName:'X'},status:'Out'}]},{displayName:'Utah Jazz',injuries:[]}]});
  assert.deepEqual(teams.map(t=>t.code),['BOS','NYK']);
  assert.equal(teams[1].players.length,1);assert.equal(teams[1].players[0].status,'Out');assert.equal(teams[0].players[0].detail,'Knee');assert.equal(teams[0].players[0].position,'G');
  assert.throws(()=>parseInjuries({}),/invalid/);
});

test('inputs are validated',()=>{
  assert.equal(validDay('20261223'),true);for(const bad of ['2026-12-23','20261323','20260230','','abc',null])assert.equal(validDay(bad),false,String(bad));
  assert.equal(validEventId('401'),false);assert.equal(validEventId('401234567'),true);assert.equal(validEventId('4012; drop'),false);
});

test('the service caches, serves stale data when the source fails, and rejects bad input',async()=>{
  let calls=0,fail=false,time=0;
  const fetchImpl=async url=>{calls++;if(fail)return new Response('{}',{status:500});return Response.json({injuries:[{displayName:'Boston Celtics',injuries:[{athlete:{displayName:'Jaylen Brown'},status:'Out'}]}]});};
  const service=createExtrasService({fetchImpl,now:()=>time,wait:async()=>{}});
  const first=await service.injuries();assert.equal(first.teams.length,1);
  await service.injuries();assert.equal(calls,1,'second call inside 10 minutes uses the cache');
  time+=11*60*1000;fail=true;
  const stale=await service.injuries();assert.equal(stale.stale,true);assert.equal(stale.teams.length,1);
  await assert.rejects(()=>service.games('bad'),/date like/);await assert.rejects(()=>service.boxScore('1'),/numeric game id/);
  const empty=createExtrasService({fetchImpl:async()=>new Response('{}',{status:500}),wait:async()=>{}});
  await assert.rejects(()=>empty.injuries());
});
