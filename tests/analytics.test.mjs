import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize,outcome,americanFairOdds,parseCSV,importGameLogs,PROP_MARKETS,MARKET_TO_STAT} from '../public/analytics.mjs';
import {demoRowsFor} from '../public/demo.mjs';
import {TEAMS, TEAM_COUNTS} from '../public/teams.mjs';

test('strict line semantics and exact pushes',()=>{
  assert.equal(outcome(24.5,24.5,'over'),'push');
  assert.equal(outcome(24,24.5,'over'),'miss');
  assert.equal(outcome(25,24.5,'over'),'hit');
  assert.equal(outcome(24,24.5,'under'),'hit');
});
test('smoothed probability excludes pushes; fair American odds',()=>{
  const rows=[25,24,25,24.5].map(value=>({value}));
  const summary=summarize(rows,24.5,'over');
  assert.equal(summary.count,4);assert.equal(summary.hits,2);
  assert.equal(summary.misses,1);assert.equal(summary.pushes,1);
  assert.equal(summary.decided,3);assert.equal(summary.hitRate,2/3);
  assert.equal(summary.estimate,4/7);
  assert.equal(summary.fairOdds,'−133');
  assert.equal(americanFairOdds(.4),'+150');
  assert.equal(americanFairOdds(.5),'−100');
});
test('safe empty sample',()=>{
  const s=summarize([],24.5);assert.equal(s.hitRate,null);assert.equal(s.estimate,null);
});
test('CSV imports 0, quoted names, CRLF, and multiple sports',()=>{
  const csv='sport,type,name,team,opponent,date,stat,value\r\nNBA,player,"Eva, Jr.",CHI,BOS,2026-10-25,points,0\r\nNFL,team,Example,CHI,GB,2026-10-24,points,21\r\n';
  const parsed=importGameLogs(csv);assert.equal(parsed.length,2);assert.equal(parsed[0].name,'Eva, Jr.');assert.equal(parsed[0].value,0);assert.equal(parsed[1].sport,'NFL');
});
test('CSV validation rejects malformed rows',()=>{
  assert.throws(()=>importGameLogs('sport,type\nNBA,player'),/Missing required columns/);
  assert.throws(()=>importGameLogs('sport,type,name,team,opponent,date,stat,value\nNBA,player,X,CHI,BOS,2026-02-30,points,1'),/valid YYYY-MM-DD/);
  assert.throws(()=>parseCSV('"a,b\nc'),/unclosed quoted field/);
});
test('real franchises are complete, unique, and isolated by sport',()=>{
 assert.deepEqual(TEAM_COUNTS,{NBA:30,NFL:32,MLB:30,NHL:32});
 for(const [sport,teams] of Object.entries(TEAMS)){
  assert.equal(new Set(teams.map(t=>t.code)).size,teams.length);
  assert.equal(new Set(teams.map(t=>t.name)).size,teams.length);
  assert(teams.every(t=>t.sport===sport));
  assert(!teams.some(t=>/Comets|Stags|Meteors|Glaciers|Firebirds|Wranglers|Harbor|North/.test(t.name)));
 }
 assert(TEAMS.NBA.some(t=>t.name==='Chicago Bulls'));
 assert(!TEAMS.NBA.some(t=>t.name==='Chicago Bears'));
 assert(TEAMS.NFL.some(t=>t.name==='Chicago Bears'));
 assert(TEAMS.MLB.some(t=>t.name==='Chicago White Sox'));
 assert(TEAMS.NHL.some(t=>t.name==='Chicago Blackhawks'));
});
test('illustrative series reference real team opponents and are deterministic',()=>{
 for(const sport of ['NBA','NFL','MLB','NHL']) {
  const first=TEAMS[sport][0];
  const stat={NBA:'points',NFL:'rush_yds',MLB:'hits',NHL:'shots_on_goal'}[sport];
  const rows=demoRowsFor(sport,'player','Example Sample Athlete',first.code,stat);
  assert.equal(rows.length,25);
  assert(rows.every(r=>r.sport===sport && r.type==='player'));
  assert(rows.every(r=>TEAMS[sport].some(t=>t.code===r.opponent)));
  assert.deepEqual(rows,demoRowsFor(sport,'player','Example Sample Athlete',first.code,stat));
 }
});
test('all configured sportsbook markets map to importable metrics',()=>{
  for(const groups of Object.values(PROP_MARKETS))for(const market of Object.keys(groups))assert(MARKET_TO_STAT[market]);
});

import {availableImportedStats,derivedGameRows,COMPOSITES} from '../public/analytics.mjs';
test('combination stats combine same game only; missing component is excluded',()=>{
 const rows=[
  {sport:'NBA',type:'player',name:'Sample',team:'CHI',opponent:'BOS',date:'2026-10-20',stat:'rebounds',value:9},
  {sport:'NBA',type:'player',name:'Sample',team:'CHI',opponent:'BOS',date:'2026-10-20',stat:'assists',value:6},
  {sport:'NBA',type:'player',name:'Sample',team:'CHI',opponent:'BOS',date:'2026-10-20',stat:'points',value:22},
  {sport:'NBA',type:'player',name:'Sample',team:'CHI',opponent:'NYK',date:'2026-10-21',stat:'rebounds',value:12},
  {sport:'NBA',type:'player',name:'Sample',team:'CHI',opponent:'BOS',date:'2026-10-22',stat:'assists',value:5},
 ];
 assert.deepEqual(derivedGameRows(rows,'NBA','player','Sample','rebounds_assists').map(r=>r.value),[15]);
 assert.deepEqual(derivedGameRows(rows,'NBA','player','Sample','points_rebounds_assists').map(r=>r.value),[37]);
 assert(availableImportedStats(rows,'NBA','player','Sample').includes('rebounds_assists'));
 assert.deepEqual(COMPOSITES.NBA.rebounds_assists,['rebounds','assists']);
});
test('explicit composite import takes precedence over derived and duplicate parts are ignored',()=>{
 const r={sport:'NBA',type:'player',name:'X',team:'CHI',opponent:'BOS',date:'2026-10-22'};
 const rows=[{...r,stat:'points',value:12},{...r,stat:'rebounds',value:6},{...r,stat:'rebounds',value:10},{...r,stat:'assists',value:3}];
 assert.deepEqual(derivedGameRows(rows,'NBA','player','X','rebounds_assists'),[]);
 rows.push({...r,stat:'rebounds_assists',value:9});
 assert.deepEqual(derivedGameRows(rows,'NBA','player','X','rebounds_assists').map(x=>x.value),[9]);
});
