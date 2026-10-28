import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreSummary,filterTeamGames,headToHeadGames} from '../public/team-research.mjs';
const game=(id,a,b,more={})=>({id,sport:'NBA',team:'CHI',teamName:'Chicago Bulls',opponent:'BOS',opponentName:'Boston Celtics',scoreFor:a,scoreAgainst:b,total:a+b,result:a>b?'W':a<b?'L':'T',home:true,seasonType:2,startsAt:`2026-10-${id.padStart(2,'0')}T00:00:00Z`,...more});
test('team and combined score lines give distinct O/U counts; pushes never enter decided percentages',()=>{
  const games=[game('1',100,100),game('2',110,90),game('3',120,100)];
  const total=scoreSummary(games,{line:200,market:'total'});
  assert.equal(total.over,1);assert.equal(total.pushes,2);assert.equal(total.decided,1);assert.equal(total.overRate,1);
  const team=scoreSummary(games,{line:110,market:'team'});
  assert.equal(team.over,1);assert.equal(team.under,1);assert.equal(team.pushes,1);assert.equal(team.overRate,.5);
  assert.equal(team.scored,110);assert.equal(team.total,620/3);assert.equal(team.ties,1);
});
test('zero scores are retained, invalid lines and empty histories do not become invented rates',()=>{
  const zero=scoreSummary([game('1',0,3)],{line:0,market:'team'});
  assert.equal(zero.pushes,1);assert.equal(zero.overRate,null);assert.equal(zero.scored,0);
  for(const line of [NaN,null,undefined,-1]){const s=scoreSummary([game('1',10,10)],{line});assert.equal(s.lineValid,false);assert.equal(s.decided,0);}
  const empty=scoreSummary([],{line:10});assert.equal(empty.total,null);assert.equal(empty.overRate,null);
});
test('filters before taking recent games and keeps playoff/location samples explicit',()=>{
  const games=Array.from({length:12},(_,i)=>game(String(i+1),100,99,{home:i%2===0,seasonType:i===10?3:2}));
  const result=filterTeamGames(games,{location:'home',seasonType:'regular',window:'5'});
  assert.deepEqual(result.map(g=>g.id),['9','7','5','3','1']);
  assert.equal(filterTeamGames(games,{seasonType:'all',window:'all'}).length,12);
  assert.equal(filterTeamGames(games,{location:'away',window:'5'})[0].id,'12');
});
test('H2H only includes the selected pair, merges both schedules once and reverses opponent perspective',()=>{
  const own=game('1',110,100),other={...game('2',105,99),team:'BOS',teamName:'Boston Celtics',opponent:'CHI',opponentName:'Chicago Bulls'};
  const rows=headToHeadGames([own,game('3',100,90,{opponent:'NYK'})],[{...own,team:'BOS',opponent:'CHI'},other],'CHI','BOS');
  assert.equal(rows.length,2);assert.equal(rows[0].id,'2');assert.equal(rows[0].scoreFor,99);assert.equal(rows[0].scoreAgainst,105);
  assert.equal(rows[0].home,false);assert.equal(rows[0].result,'L');assert.equal(rows[0].total,204);
  assert.equal(rows[1].scoreFor,110);
  assert.deepEqual(headToHeadGames([],[],'CHI','BOS'),[]);
  const neutral={...other,home:null};
  assert.equal(headToHeadGames([],[neutral],'CHI','BOS')[0].home,null);
  assert.equal(filterTeamGames([neutral],{location:'home'}).length,0);
  assert.equal(filterTeamGames([neutral],{location:'away'}).length,0);
});
