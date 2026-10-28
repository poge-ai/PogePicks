import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTeamSchedule,getTeamLogs,clearTeamLogsCache} from '../lib/team-logs.mjs';

const now=new Date('2026-10-28T12:00:00Z');
const defaults={sport:'NBA',team:'CHI',providerId:'4',season:2027,now};
function event({id='100',date='2026-10-25T22:00:00Z',a='118',b={value:110},home='home',type=2}={}){
  return {id,date,seasonType:{type},competitions:[{date,status:{type:{state:'post',completed:true,description:'Final',shortDetail:'Final/OT'}},competitors:[
    {homeAway:home,team:{id:'4',displayName:'Chicago Bulls'},score:a},
    {homeAway:home==='home'?'away':'home',team:{id:'2',displayName:'Boston Celtics'},score:b}
  ]}]};
}
const parse=(events,options={})=>parseTeamSchedule({events},{...defaults,...options});
test('completed scores normalize both score shapes, team perspective, overtime and duplicate IDs',()=>{
  const first=event(),second=event({id:'101',date:'2026-10-26T23:00:00Z',a:{displayValue:'0'},b:'3',home:'away'});
  const result=parse([first,first,second]);
  assert.equal(result.games.length,2);
  assert.deepEqual(result.games.map(g=>[g.id,g.scoreFor,g.scoreAgainst,g.total,g.result,g.home]),[['101',0,3,3,'L',false],['100',118,110,228,'W',true]]);
  assert.equal(result.games[1].finalLabel,'Final/OT');
});
test('rejects non-final, future, invalid date, missing score, wrong identity and exhibition records',()=>{
  const cases=[];
  const change=fn=>{const e=event({id:String(cases.length)});fn(e);cases.push(e);};
  change(e=>e.competitions[0].status.type.completed=false);
  change(e=>e.competitions[0].status.type.state='in');
  change(e=>e.competitions[0].status.type.description='Canceled');
  change(e=>e.competitions[0].date='2030-01-01T00:00:00Z');
  change(e=>e.competitions[0].date='2026-02-30T00:00:00Z');
  change(e=>e.competitions[0].date='2026-13-30T00:00:00Z');
  for(const bad of [null,undefined,'','--',true,-1,1.5,{},'NaN'])change(e=>e.competitions[0].competitors[0].score=bad);
  change(e=>e.competitions[0].competitors[0].team.id='999');
  change(e=>e.competitions[0].competitors[0].team.displayName='Chicago Bears');
  change(e=>e.competitions[0].competitors[1].team.displayName='Boston Bruins');
  change(e=>e.seasonType.type=1);
  change(e=>e.seasonType.type=3);
  change(e=>e.competitions[0].competitors[0].homeAway='unknown');
  const result=parse(cases);
  assert.equal(result.games.length,0);assert.equal(result.excluded,cases.length);
  assert.throws(()=>parseTeamSchedule({events:[],team:{id:'999'}},defaults),/identity/);
  assert.throws(()=>parseTeamSchedule({events:[],season:{year:2010}},defaults),/season/);
  assert.throws(()=>parseTeamSchedule({},defaults),/invalid event list/);
});
test('preserves explicit final same-day games, playoff tags, ties and same-day doubleheaders',()=>{
  const games=parse([event({id:'1',date:'2026-10-28T01:00:00Z',a:0,b:0}),event({id:'2',date:'2026-10-28T04:00:00Z'})]).games;
  assert.equal(games.length,2);assert.equal(games[1].result,'T');
  assert.equal(parse([event({type:3})],{seasonType:3}).games[0].seasonType,3);
});
test('neutral-site games never become evidence of home or away performance',()=>{
  const e=event();e.competitions[0].neutralSite=true;
  assert.equal(parse([e]).games[0].home,null);
});
test('parses final scores for NFL, MLB and NHL without turning unavailable values into zeros',()=>{
  for(const [sport,team,name,opponent] of [['NFL','CHI','Chicago Bears','Green Bay Packers'],['MLB','CHC','Chicago Cubs','Chicago White Sox'],['NHL','CHI','Chicago Blackhawks','Boston Bruins']]){
    const e=event({a:3,b:2});e.competitions[0].competitors[0].team.displayName=name;e.competitions[0].competitors[1].team.displayName=opponent;
    const games=parse([e],{sport,team}).games;
    assert.equal(games.length,1);assert.equal(games[0].total,5);assert.equal(games[0].teamName,name);
  }
});
function fixture({fail=()=>false}={}){
  const calls=[];
  const fetchImpl=async url=>{
    const target=new URL(url);calls.push(target);
    if(target.pathname.endsWith('/teams'))return Response.json({sports:[{leagues:[{teams:[{team:{id:'4',displayName:'Chicago Bulls'}}]}]}]});
    if(fail(target))return Response.json({error:'unavailable'},{status:503});
    const season=Number(target.searchParams.get('season')),stage=Number(target.searchParams.get('seasontype'));
    return Response.json({team:{id:'4'},season:{year:season},events:season===2027&&stage===2?[event()]:[]});
  };
  return {calls,fetchImpl};
}
test('fetches two seasons and both stages, exposes incomplete coverage and never invents missing games',async()=>{
  const {calls,fetchImpl}=fixture({fail:t=>t.searchParams.get('season')==='2026'});
  const result=await getTeamLogs({sport:'NBA',team:'CHI',now,fetchImpl});
  assert.equal(calls.length,5);assert.equal(result.games.length,1);
  assert.deepEqual(result.seasons,[2027,2026]);assert.equal(result.partial,true);assert.equal(result.failed.length,2);
  assert.equal(result.latestGame,'2026-10-25');assert.equal(result.fetchedAt,now.toISOString());
  const empty=await getTeamLogs({sport:'NBA',team:'CHI',now,fetchImpl:async url=>String(url).includes('/schedule')?Response.json({events:[]}):fetchImpl(url)});
  assert.equal(empty.games.length,0);assert.equal(empty.latestGame,null);
  const failed=fixture({fail:()=>true});
  await assert.rejects(()=>getTeamLogs({sport:'NBA',team:'CHI',now,fetchImpl:failed.fetchImpl}),/unavailable/);
  await assert.rejects(()=>getTeamLogs({sport:'NBA',team:'BAD',fetchImpl}),e=>e.status===400);
});
test('ambiguous team directories are rejected instead of selecting a potentially wrong team',async()=>{
  const fetchImpl=async()=>Response.json({sports:[{leagues:[{teams:[{team:{id:'1',displayName:'Chicago Bulls'}},{team:{id:'2',displayName:'Chicago Bulls'}}]}]}]});
  await assert.rejects(()=>getTeamLogs({sport:'NBA',team:'CHI',now,fetchImpl}),/uniquely/);
});
test('optional 3/5-season coverage is explicit, bounded in flight, and validates requested depth',async()=>{
  const {fetchImpl,calls}=fixture();let active=0,maximum=0;
  const limited=async url=>{active++;maximum=Math.max(maximum,active);await new Promise(r=>setTimeout(r,1));try{return await fetchImpl(url);}finally{active--;}};
  const result=await getTeamLogs({sport:'NBA',team:'CHI',seasonCount:5,now,fetchImpl:limited});
  assert.deepEqual(result.seasons,[2027,2026,2025,2024,2023]);assert.equal(calls.length,11);assert.ok(maximum<=4);
  assert.equal(result.checked.length,10);assert.equal(result.games.length,1);
  await assert.rejects(()=>getTeamLogs({sport:'NBA',team:'CHI',seasonCount:1,fetchImpl}),e=>e.status===400);
});
test('coalesces concurrent requests, caches scores and honors explicit refresh',async()=>{
  const original=globalThis.fetch,{fetchImpl,calls}=fixture();
  globalThis.fetch=fetchImpl;clearTeamLogsCache();
  try{
    const [a,b]=await Promise.all([getTeamLogs({sport:'NBA',team:'CHI',now}),getTeamLogs({sport:'NBA',team:'CHI',now})]);
    assert.deepEqual(a,b);assert.equal(calls.length,5);
    assert.equal((await getTeamLogs({sport:'NBA',team:'CHI',now})).cached,true);assert.equal(calls.length,5);
    await getTeamLogs({sport:'NBA',team:'CHI',now,refresh:true});assert.equal(calls.length,10);
    const later=new Date(now.getTime()+16*60*1000);
    assert.equal((await getTeamLogs({sport:'NBA',team:'CHI',now:later})).cached,false);assert.equal(calls.length,15);
  }finally{globalThis.fetch=original;clearTeamLogsCache();}
});
