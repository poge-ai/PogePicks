import test from 'node:test';import assert from 'node:assert/strict';
import {getAutoPlayerLogs,parseMlbLogs,parseNhlLogs,parseNflverse,parseNbaStats,nflverseIdentity,resetAutoLogCache,seasons} from '../lib/auto-provider-logs.mjs';
const NOW=new Date('2026-10-27T13:00:00Z');
const json = v => Response.json(v);
const dates = (count,start='2026-06') => Array.from({length:count},(_,i)=>`${start}-${String(i+1).padStart(2,'0')}`);
const item = (rows) => ({stats:[{splits:rows.map((date,i)=>({date,opponent:{abbreviation:'NYM'},isHome:i%2===0,game:{gamePk:123456+i},stat:{hits:i%3,totalBases:i%4,rbi:i%2,strikeOuts:8+i}}))}]});
test('MLB interprets batting hits, total bases, RBIs and pitching strikeouts without mixing them',()=>{
 const batting=parseMlbLogs(item(['2026-06-01']),{name:'Player',id:'123',team:'LAD',season:2026,group:'hitting',now:NOW});
 assert.deepEqual(new Set(batting.map(r=>r.stat)),new Set(['hits','total_bases','rbis']));
 const pitching=parseMlbLogs(item(['2026-06-01']),{name:'Player',id:'123',team:'LAD',season:2026,group:'pitching',now:NOW});
 assert.equal(pitching.length,1);assert.equal(pitching[0].stat,'strikeouts');
 assert.equal(parseMlbLogs(item(['2026-12-01']),{name:'Player',id:'1',team:'LAD',season:2026,group:'hitting',now:NOW}).length,0);
});
test('NHL skater and goalie stats are separated and never fill missing cells with zero',()=>{
 const skater=parseNhlLogs({gameLog:[{gameDate:'2026-10-22',gameId:12,opponentAbbrev:'BOS',homeRoadFlag:'H',goals:1,assists:1,points:2,shots:6}]},{name:'Skater',id:'123',team:'CHI',season:20262027,now:NOW});
 assert.equal(skater.find(x=>x.stat==='shots_on_goal').value,6);
 assert.equal(skater.length,4);
 const goalie=parseNhlLogs({gameLog:[{gameDate:'2026-10-22',gameId:15,saves:30,shotsAgainst:32}]},{name:'Goalie',id:'999',team:'CHI',season:20262027,now:NOW});
 assert.equal(goalie.length,1);assert.equal(goalie[0].stat,'saves');
});
test('NBA Stats response maps the correct box score fields and ignores future games',()=>{
 const payload={resultSets:[{headers:['GAME_ID','GAME_DATE','MATCHUP','PTS','REB','AST','FG3M','STL','BLK','TOV'],rowSet:[['001','OCT 23, 2026','CHI @ MIL',26,8,7,4,1,0,2],['002','NOV 18, 2026','CHI vs. CLE',51,0,0,0,0,0,0]]}]};
 const rows=parseNbaStats(payload,{name:'Test Athlete',id:'19292',team:'CHI',season:'2026-27',now:NOW});
 assert.equal(rows.length,7);assert.equal(rows[0].home,false);assert.equal(rows.find(x=>x.stat==='points').value,26);
});
test('nflverse joins weekly statistics with actual fixture dates, not invented week dates',()=>{
 const stats='season,week,season_type,player_display_name,recent_team,opponent_team,passing_yards,passing_tds,rushing_yards,receiving_yards,receptions\n2026,7,REG,Sam Example,CHI,MIN,250,2,10,,\n2026,8,REG,Sam Example,CHI,NYG,300,3,20,,\n';
 const sched='season,week,away_team,home_team,gameday,game_id,home_score,away_score\n2026,7,MIN,CHI,2026-10-18,2026_07_MIN_CHI,24,21\n';
 const rows=parseNflverse(stats,sched,{name:'Sam Example',id:'123',team:'CHI',now:NOW});
 assert.equal(rows.find(x=>x.stat==='pass_yds').value,250);
 assert.equal(rows.filter(x=>x.date==='2026-10-18').length,3);
 assert.equal(rows.every(x=>x.date==='2026-10-18'),true);
});
test('MLB native source delivers more than 5 dates with no CSV upload',async()=>{
 resetAutoLogCache();const requestUrls=[];
 const fetchImpl=async u=>{requestUrls.push(String(u));let url=new URL(u);
 if(url.pathname.endsWith('/people/search'))return json({people:[{id:660271,fullName:'Shohei Ohtani'}]});
 if(url.searchParams.get('season')==='2025')return json({stats:[]});
 if(url.searchParams.get('group')==='pitching')return json({stats:[]});
 return json(item(dates(13)));
 };
 const got=await getAutoPlayerLogs({sport:'MLB',id:'8989',name:'Shohei Ohtani',team:'LAD',now:NOW,fetchImpl});
 assert.equal(got.games,13);assert.equal(got.rows.filter(r=>r.stat==='hits').length,13);
 assert.match(got.source,/MLB Stats API/);assert.equal(got.rows.every(r=>r.source==='MLB Stats API'),true);
 assert.equal(requestUrls.some(x=>x.includes('site.web.api.espn.com')),false);
 const again=await getAutoPlayerLogs({sport:'MLB',id:'8989',name:'Shohei Ohtani',team:'LAD',now:NOW,fetchImpl});assert.equal(again.cached,true);
});
test('NHL resolves a league-specific athlete ID by exact roster name',async()=>{
 resetAutoLogCache();const fetchImpl=async u=>{
 const url=String(u);
 if(url.includes('/roster/'))return json({forwards:[{id:8478402,firstName:{default:'Connor'},lastName:{default:'McDavid'}}],defensemen:[],goalies:[]});
 if(url.includes('/game-log/'))return json({gameLog:dates(10,'2026-10').map((date,i)=>({gameDate:date,gameId:100+i,opponentAbbrev:'LAK',goals:1,assists:1,points:2,shots:4}))});
 throw Error(`Unknown URL ${url}`);
 };
 const got=await getAutoPlayerLogs({sport:'NHL',id:'999999',name:'Connor McDavid',team:'EDM',now:NOW,fetchImpl});
 assert.equal(got.games,10);assert.match(got.source,/NHL Web API/);assert.equal(got.rows[0].playerId,'999999');
});
test('NBA refuses to assume ESPN ID equals NBA Stats ID; resolves exact name first',async()=>{
 resetAutoLogCache();let usedId='';const fetchImpl=async u=>{
 const url=String(u);
 if(url.includes('commonallplayers'))return json({resultSets:[{headers:['PERSON_ID','DISPLAY_FIRST_LAST'],rowSet:[[8888,'Example Player']]}]});
 if(url.includes('playergamelog')){usedId=new URL(url).searchParams.get('PlayerID');return json({resultSets:[{headers:['GAME_ID','GAME_DATE','MATCHUP','PTS'],rowSet:[['1','OCT 22, 2026','CHI @ MIL',22]]}]});}
 throw Error('No other provider expected');
 };
 const got=await getAutoPlayerLogs({sport:'NBA',id:'123456',name:'Example Player',team:'CHI',now:NOW,fetchImpl});
 assert.equal(usedId,'8888');assert.equal(got.games,1);assert.match(got.source,/NBA Stats API/);
});
test('dedicated source failures use actual ESPN rows, not demonstration data',async()=>{
 resetAutoLogCache();const actual=[{sport:'NFL',type:'player',name:'Alex Smith',playerId:'123',team:'WAS',date:'2026-10-20',opponent:'NYG',gameId:'22',stat:'pass_yds',value:250}];
 const got=await getAutoPlayerLogs({sport:'NFL',id:'123',name:'Alex Smith',team:'WAS',now:NOW,fetchImpl:async()=>new Response('service unavailable',{status:503}),espnFallback:async()=>({rows:actual,games:1,seasons:[2026],source:'ESPN'})});
 assert.match(got.source,/ESPN/);assert.equal(got.games,1);assert.match(got.warning,/Dedicated NFL source unavailable/);
});
test('failed sources do not invent results when neither provider returns logs',async()=>{
 resetAutoLogCache();await assert.rejects(getAutoPlayerLogs({sport:'NHL',id:'883883',name:'No Provider',team:'CHI',now:NOW,fetchImpl:async()=>new Response('{}',{status:403}),espnFallback:async()=>{throw Error('blocked');}}),/No simulated results substituted/);
});
test('season windows use actual season calendars',()=>{
 assert.deepEqual(seasons('NBA',NOW),[2026,2025]);assert.deepEqual(seasons('NHL',NOW),[2026,2025]);assert.deepEqual(seasons('NFL',NOW),[2026,2025]);
});
test('NFL release requests coalesce and an explicit refresh bypasses the shared bundle cache',async()=>{
 resetAutoLogCache();let calls=0,yards=250;
 const fetchImpl=async url=>{calls++;await new Promise(r=>setImmediate(r));const u=String(url);
  if(u.endsWith('/players.csv'))return new Response('gsis_id,espn_id,display_name\n00-0000001,1,Sam Example\n00-0000002,2,Sam Example\n');
  if(u.includes('stats_player_week_')){const year=u.includes('2026')?2026:2025;return new Response('player_id,season,week,season_type,player_display_name,team,opponent_team,passing_yards,attempts\n'+['00-0000001','00-0000002'].map(g=>`${g},${year},7,REG,Sam Example,CHI,MIN,${yards},30`).join('\n'));}
  return new Response('season,week,game_type,away_team,home_team,gameday,game_id,home_score,away_score\n2026,7,REG,MIN,CHI,2026-10-18,2026_07_MIN_CHI,24,21\n2025,7,REG,MIN,CHI,2025-10-18,2025_07_MIN_CHI,24,21\n');
 };
 try{const input={sport:'NFL',name:'Sam Example',team:'CHI',now:NOW,fetchImpl};const results=await Promise.all(['1','2'].map(id=>getAutoPlayerLogs({...input,id})));assert.equal(calls,4);assert.equal(results[0].rows[0].value,250);assert.equal(results[0].providerIds.nflverse,'00-0000001');yards=300;const fresh=await getAutoPlayerLogs({...input,id:'1',refresh:true});assert.equal(calls,8);assert.equal(fresh.rows[0].value,300);assert.ok(Number.isFinite(Date.parse(fresh.retrievedAt)));}finally{resetAutoLogCache();}
});

test('NFL player matching uses ESPN-to-GSIS IDs, retains previous-team history and rejects non-final schedules',()=>{
 const players=[{espn_id:'10',gsis_id:'00-0000001'},{espn_id:'11',gsis_id:'00-0000002'}];assert.equal(nflverseIdentity(players,'10'),'00-0000001');assert.throws(()=>nflverseIdentity([...players,{espn_id:'10',gsis_id:'00-0000003'}],'10'));
 const stats=[{player_id:'00-0000001',player_display_name:'Same Name',season_type:'REG',season:'2026',week:'7',team:'GB',opponent_team:'MIN',passing_yards:'-2',attempts:'15'},{player_id:'00-0000002',player_display_name:'Same Name',season_type:'REG',season:'2026',week:'7',team:'GB',opponent_team:'MIN',passing_yards:'999'},{player_id:'00-0000001',player_display_name:'Same Name',season_type:'REG',season:'2026',week:'8',team:'CHI',opponent_team:'MIN',passing_yards:'500'}],games=[{season:'2026',week:'7',game_type:'REG',home_team:'GB',away_team:'MIN',gameday:'2026-10-18',game_id:'2026_07_MIN_GB',home_score:'21',away_score:'17'},{season:'2026',week:'8',game_type:'REG',home_team:'CHI',away_team:'MIN',gameday:'2026-10-26',game_id:'2026_08_MIN_CHI',home_score:'',away_score:''}];
 const rows=parseNflverse(stats,games,{name:'Same Name',id:'10',team:'CHI',gsisId:'00-0000001',now:NOW});assert.equal(rows.length,1);assert.equal(rows[0].value,-2);assert.equal(rows[0].gameTeam,'GB');assert.equal(rows[0].team,'CHI');assert.equal(rows[0].opportunity.attempts,15);assert.equal(rows[0].final,true);
});
