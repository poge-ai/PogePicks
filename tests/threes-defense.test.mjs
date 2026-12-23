import test from 'node:test';import assert from 'node:assert/strict';
import {TEAMS} from '../public/teams.mjs';
import {madeOf,parseGameSummary,tallyGame,buildRankings} from '../lib/defense-position.mjs';

const teams=TEAMS.NBA,idOf=code=>String(1000+teams.findIndex(t=>t.code===code));
const POS=['PG','SG','SF','PF','C'];
function side(code,threes,{cell=(m)=>`${m}-${m+4}`}={}){
  return POS.map((position,i)=>({athlete:{id:`${idOf(code)}${i}`,position:{abbreviation:position}},didNotPlay:false,stats:['30','20',threes===null?'--':cell(threes[i])]}));
}
function payload(homeThrees,awayThrees,opts){
  const home='BOS',away='NYK';
  return {header:{id:'9',competitions:[{id:'9',date:'2026-12-01T01:00:00Z',status:{type:{completed:true,state:'post',name:'STATUS_FINAL',description:'Final'}},competitors:[
    {homeAway:'home',score:'100',team:{id:idOf(home),displayName:'Boston Celtics'}},{homeAway:'away',score:'100',team:{id:idOf(away),displayName:'New York Knicks'}}]}]},
    boxscore:{players:[home,away].map((code,k)=>({team:{id:idOf(code)},statistics:[{keys:['minutes','points','threePointFieldGoalsMade-threePointFieldGoalsAttempted'],labels:['MIN','PTS','3PT'],athletes:side(code,k?awayThrees:homeThrees,opts)}]}))}};
}

test('madeOf reads made threes from a made-attempts cell and nothing else',()=>{
  assert.equal(madeOf('3-8'),3);assert.equal(madeOf('0-0'),0);assert.equal(madeOf(' 12 / 14 '),12);
  for(const bad of ['8-3','--','','3','a-b',null,undefined,'3-8-1'])assert.equal(madeOf(bad),null,String(bad));
});

test('a box score with a 3PT column yields threes by position, which tally into what each defense allowed',()=>{
  const game=parseGameSummary(payload([1,2,3,4,5],[0,1,0,2,6]),{id:'9'});
  assert.deepEqual(game.teams.BOS.players.map(p=>p.threes),[1,2,3,4,5]);
  const records=tallyGame(game),vsNyk=records.find(r=>r.defense==='NYK');
  assert.equal(vsNyk.t.PG,1);assert.equal(vsNyk.t.C,5);assert.equal(vsNyk.t.SG,2);
  assert.equal(records.find(r=>r.defense==='BOS').t.C,6);
});

test('unreadable 3PT cells drop the threes for that game but keep its points',()=>{
  const game=parseGameSummary(payload(null,[0,1,0,2,6]),{id:'9'});
  const records=tallyGame(game);
  assert.equal(records.find(r=>r.defense==='NYK').t,undefined,'BOS shooters had no readable 3PT cell');
  assert.ok(records.find(r=>r.defense==='NYK').allowed.PG>0);
  assert.ok(records.find(r=>r.defense==='BOS').t,'NYK side was readable');
});

test('threes rankings rank by threes allowed and ignore games without threes',()=>{
  const codes=teams.map(t=>t.code);
  const records=[];
  codes.forEach((code,i)=>{for(let g=0;g<10;g++){
    const zero=Object.fromEntries(['PG','SG','SF','PF','C','G','F','?'].map(l=>[l,0]));
    records.push({id:`${code}${g}`,date:`2026-12-${String(g+1).padStart(2,'0')}`,defense:code,offense:'X',allowed:{...zero,PG:10},t:{...zero,PG:i%10===0?1:i}});
  }});
  records.push({id:'old',date:'2026-12-30',defense:'ATL',offense:'X',allowed:{PG:99}}); // no threes: must not enter threes rankings
  const r=buildRankings(records,{stat:'threes',minGames:8});
  const pg=r.buckets.PG;
  assert.equal(pg.length,30);assert.equal(pg[0].allowed,Math.max(...pg.map(x=>x.allowed)));
  assert.ok(pg.every(row=>row.allowed<=29),'the 99-point record was not counted');
  assert.equal(pg.filter(x=>x.weak).length,10);
  const points=buildRankings(records,{minGames:8}).buckets.PG.find(x=>x.team==='ATL');
  assert.ok(points.allowed>10,'points rankings still use points records');
});
