import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {VERSION} from '../public/release.mjs';

const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function freePort(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const port=s.address().port;await new Promise(r=>s.close(r));return port;}

test('current release server serves valid ES modules, team history and safe in-app API setup',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-integration-'));
  let child;
  try {
    for (const item of ['package.json','server.js','public','lib']) await fs.cp(path.join(project,item),path.join(root,item),{recursive:true});
    await fs.cp(path.join(project,'tests/mock-provider.mjs'),path.join(root,'mock-provider.mjs'));
    const port=await freePort();const base=`http://127.0.0.1:${port}`;
    child=spawn(process.execPath,['--import','./mock-provider.mjs','server.js'],{cwd:root,env:{...process.env,PORT:String(port),ODDS_API_KEY:'',REALTIME_SPORTS_API_KEY:'',POGEPICKS_CONFIG_DIR:path.join(root,'private-config'),POGEPICKS_HISTORY_DIR:path.join(root,'.cache','market-history')},stdio:'pipe'});
    let alive=false;for(let i=0;i<70;i++){try{const r=await fetch(base+'/api/status');if(r.ok){alive=true;break;}}catch{}await sleep(100);}
    assert.equal(alive,true,'server did not start');
    const js=await fetch(base+'/analytics.mjs');
    assert.equal(js.status,200);
    assert.match(js.headers.get('content-type'),/^text\/javascript/);
    assert.match(js.headers.get('x-content-type-options'),/nosniff/);
    for(const name of ['demo.mjs','release.mjs','teams.mjs','comparison.mjs','projections.mjs']) assert.match((await fetch(base+'/'+name)).headers.get('content-type'),/^text\/javascript/);
    const status=await fetch(base+'/api/status').then(r=>r.json());
    assert.equal(status.version,VERSION);
    const teamResponse=await fetch(base+'/api/team-logs?sport=NBA&team=CHI');
    assert.equal(teamResponse.status,200);
    const history=await teamResponse.json();
    assert.equal(history.team,'CHI');assert.equal(history.games.length,2);
    assert.equal(history.games[0].scoreFor,118);assert.equal(history.games[0].total,228);
    assert.equal(history.partial,false);
    const moreHistory=await fetch(base+'/api/team-logs?sport=NBA&team=CHI&seasons=3').then(r=>r.json());assert.equal(moreHistory.seasons.length,3);
    assert.equal((await fetch(base+'/api/team-logs?sport=NBA&team=CHI&seasons=9')).status,400);
    assert.equal((await fetch(base+'/api/team-logs?sport=NBA&team=BAD')).status,400);
    assert.equal((await fetch(base+'/api/team-logs?sport=BAD&team=CHI')).status,400);
    const opponent=await fetch(base+'/api/team-logs?sport=NBA&team=BOS').then(r=>r.json());
    assert.equal(opponent.games.length,2);assert.equal(opponent.games[0].scoreFor,110);
    const page=await fetch(base).then(r=>r.text());
    assert.match(page,/id="team-research"/);
    assert.equal((await fetch(base+'/team-view.mjs')).status,200);
    assert.equal((await fetch(base+'/team-research.mjs')).status,200);
    for(const name of ['workspace.css','workspace.mjs','combo.mjs','combo-view.mjs','markets.mjs','market-intelligence.mjs','market-history-view.mjs','market.css','studio.css','workbench.css','workbench.mjs','workbench-audit.mjs','workbench-view.mjs','imported-history-view.mjs','polish.css','research-studio.mjs','studio-view.mjs'])assert.equal((await fetch(base+'/'+name)).status,200);
    assert.match(page,/id="combo-form"/);
    assert.match(page,/data-workspace="combo"/);
    assert.deepEqual(status.teamCounts,{NBA:30,NFL:32,MLB:30,NHL:32});
    const response=await fetch(base+'/api/roster?sport=NBA&team=CHI');
    assert.equal(response.status,200);
    const chicago=await response.json();
    assert.equal(chicago.team,'Chicago Bulls');
    assert.equal(chicago.players.length,2);
    assert.equal(chicago.players[0].name,'Example Athlete');
    const logs=await fetch(base+'/api/player-logs?sport=NBA&id=123456&name=Example%20Athlete&team=CHI').then(r=>r.json());
    assert.ok(logs.rows.length>=3);
    assert.equal(logs.source.includes('ESPN'),true);
    assert.ok(logs.health,'source coverage audit is present');
    assert.ok(logs.health.coverage.some(x=>x.stat==='points'&&x.games>0));
    assert.equal(logs.sourceState,'fresh');
    assert.equal(logs.nbaApi.apiVersion,'1');assert.equal(logs.gameRecords.length,logs.games);
    const nbaRoot=await fetch(base+'/api/v1/nba').then(r=>r.json());assert.equal(nbaRoot.league,'NBA');
    const nbaTeams=await fetch(base+'/api/v1/nba/teams').then(r=>r.json());assert.equal(nbaTeams.data.length,30);
    const nbaRoster=await fetch(base+'/api/v1/nba/teams/CHI/roster').then(r=>r.json());assert.equal(nbaRoster.data.players[0].nbaApiId,'espn:123456');
    const nbaForm=await fetch(base+'/api/v1/nba/players/espn:123456/form?team=CHI&stat=points&line=26.5&window=5').then(r=>r.json());assert.equal(nbaForm.data.sample,4);assert.equal(nbaForm.data.overRate,.5);assert.equal(nbaForm.meta.cache,'memory');
    const nbaH2h=await fetch(base+'/api/v1/nba/head-to-head?team=CHI&opponent=BOS&seasons=2').then(r=>r.json());assert.equal(nbaH2h.data.games.length,2);assert.equal(nbaH2h.data.conflictingGames,0);
    assert.equal((await fetch(base+'/api/v1/nba/players/espn:123456/form?team=CHI&stat=wrong')).status,400);
    assert.equal((await fetch(base+'/api/v1/nba/schedule?days=14&days=1')).status,400);
    const nbaPost=await fetch(base+'/api/v1/nba/teams',{method:'POST'});assert.equal(nbaPost.status,405);assert.equal(nbaPost.headers.get('allow'),'GET');assert.equal((await nbaPost.json()).error.code,'METHOD_NOT_ALLOWED');
    const nbaSpec=await fetch(base+'/api/v1/nba/openapi.json').then(r=>r.json());assert.equal(nbaSpec.openapi,'3.1.0');
    assert.ok((await fs.readdir(path.join(root,'private-config','nba-api'))).some(file=>/^[a-f0-9]{64}\.json$/.test(file)));
    for(const name of ['nba-api-view.mjs','nba-api.css'])assert.equal((await fetch(base+'/'+name)).status,200);
    assert.equal(logs.rows.some(r=>r.stat==='points'&&r.value===26),true);
    for(const league of ['NFL','MLB','NHL']) {const r=await fetch(base+`/api/player-logs?sport=${league}&id=123456&name=Example%20Athlete&team=${league==='MLB'?'CHC':'CHI'}`);assert.equal(r.status,200);const data=await r.json();assert.equal(data.sport,league);assert.ok(data.rows.length>0);}
    assert.equal((await fetch(base+'/api/player-logs?sport=NBA&id=abc&name=Example')).status,400);
    assert.equal((await fetch(base+'/api/roster?sport=NBA&team=FAKE')).status,400);
    assert.equal((await fetch(base+'/api/roster?sport=NHL&team=CHI')).status,200);
    for(const [api,league] of [['football','NFL'],['soccer','SOCCER']]){const response=await fetch(base+'/api/v1/'+api+'/status');assert.equal((await response.json()).league,league);const post=await fetch(base+'/api/v1/'+api+'/teams',{method:'POST'});assert.equal(post.status,405);assert.equal((await post.json()).league,league);}
    assert.equal((await fetch(base+'/api/v1/football/teams').then(r=>r.json())).data.length,32);assert.equal((await fetch(base+'/api/v1/soccer/leagues').then(r=>r.json())).data.length,8);
    assert.equal((await fetch(base+'/api/player-logs?sport=NFL&id=123456&name=Wrong&team=CHI')).status,409);
    for(const endpoint of ['/api/football-generator','/api/soccer-research']){
     const send=(body,headers={})=>fetch(base+endpoint,{method:'POST',headers:{'Content-Type':'application/json',...headers},body});
     assert.equal((await send('{}',{Origin:'https://evil.example'})).status,403);assert.equal((await send('no json')).status,400);assert.equal((await send('x'.repeat(16001))).status,413);assert.equal((await send('{}',{'Content-Type':'text/plain'})).status,415);assert.equal((await send('{}')).status,400);
    }
    const head=await fetch(base+'/api/diagnostics').then(r=>r.json());
    assert.equal(head.configured,false);
    const setup = (body,origin=base)=>fetch(base+'/api/configure',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});
    const generate=(body,origin=base)=>fetch(base+'/api/nba-generator',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});
    const manual={mode:'manual',team:'CHI',playerId:'espn:654321',market:'player_points',line:24.5,side:'over',price:-110,commission:0,basis:'full_game_including_overtime'};
    assert.equal((await generate(manual,'https://evil.example')).status,403);
    assert.equal((await generate({...manual,records:[]})).status,400);
    const manualScan=await generate(manual);assert.equal(manualScan.status,200);const manualReport=await manualScan.json();assert.equal(manualReport.calibrated,false);assert.equal(manualReport.shortlist.length,1);assert.equal(manualReport.shortlist[0].model.training.games,40);assert.equal(manualReport.budget.oddsRequests,0);
    const missingKey=await generate({mode:'live',eventId:'exampleevent123456',market:'player_points',fallbackCommission:0});assert.equal(missingKey.status,503);
    assert.equal((await setup({key:'short'})).status,400);
    assert.equal((await setup({key:'test_1234567890123456'},'https://evil.example')).status,403);
    const result=await (await setup({key:'test_1234567890123456'})).json();
    assert.equal(result.verified,true);
    assert.equal(result.messageSaved,true);
    assert.equal((await fetch(base+'/api/status').then(r=>r.json())).configured,true);
    const liveScan=await generate({mode:'live',eventId:'exampleevent123456',market:'player_points',fallbackCommission:0});assert.equal(liveScan.status,200);const liveReport=await liveScan.json();assert.equal(liveReport.shortlist.length,1);assert.equal(liveReport.shortlist[0].player.id,'espn:654321');assert.equal(liveReport.budget.oddsRequests,1);assert.ok(liveReport.candidates.some(c=>c.player.id==='espn:123456'&&!c.eligible));assert.equal(JSON.stringify(liveReport).includes('test_1234567890123456'),false);
    const realtimeSetup=(body,origin=base)=>fetch(base+'/api/realtime-configure',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});
    assert.equal((await realtimeSetup({key:'short'})).status,400);
    assert.equal((await realtimeSetup({key:'test_realtime_1234567890'},'https://evil.example')).status,403);
    const added=await (await realtimeSetup({key:'rtsp_live.abc+231=='})).json();
    assert.equal(added.configured,true);assert.equal(added.verified,true);
    const rstatus=await fetch(base+'/api/status').then(r=>r.json());
    assert.equal(rstatus.realtimeConfigured,true);assert.equal(rstatus.dataService.premium,'not_tested');
    // Dedicated key verification is separate from athlete game-log coverage.
    const rejected=await realtimeSetup({key:'wrong.key+12345678'});
    assert.equal(rejected.status,401);
    assert.equal((await rejected.json()).code,'AUTH_REJECTED');
    assert.equal((await fetch(base+'/api/status').then(r=>r.json())).realtimeConfigured,true); // old fixture key saved earlier
    const accepted=await realtimeSetup({key:'rtsp_live.abc+231=='});
    assert.equal(accepted.status,200);
    assert.equal((await accepted.json()).verified,true);
    const provider=await fetch(base+'/api/realtime-verify').then(r=>r.json());
    assert.equal(provider.verified,true);
    assert.equal(provider.remaining,124);
    assert.equal(JSON.stringify(provider).includes('rtsp_live.abc+231=='),false);
    assert.equal((await realtimeSetup({action:'clear'})).status,200);
    assert.equal((await fetch(base+'/api/status').then(r=>r.json())).realtimeConfigured,false);
    const saved=JSON.parse(await fs.readFile(path.join(root,'private-config','credentials.json'),'utf8'));
    assert.equal(saved.ODDS_API_KEY,'test_1234567890123456');
    assert.equal((await fetch(base+'/private-config/credentials.json')).status,404);
    const diag=await fetch(base+'/api/diagnostics').then(r=>r.json());
    assert.equal(diag.verified,true);
    assert.equal(JSON.stringify(diag).includes('test_1234567890123456'),false);
    const schedule=await fetch(base+'/api/schedule?sport=basketball_nba').then(r=>r.json());
    assert.equal(schedule.events.length,1);
    assert.equal(schedule.events[0].homeTeam,'Chicago Bulls');
    assert.equal(schedule.partial,false);
    const football=await fetch(base+'/api/schedule?sport=americanfootball_nfl').then(r=>r.json());
    assert.equal(football.events.length,1,'daily fallback after rejected NFL monthly query must load a game');
    assert.equal(football.events[0].homeTeam,'Chicago Bears');
    assert.ok(football.checkedDays>=1,'individual-day schedule verification should be exercised');
    const baseball=await fetch(base+'/api/schedule?sport=baseball_mlb').then(r=>r.json());
    assert.equal(baseball.events.length,1);
    const hockey=await fetch(base+'/api/schedule?sport=icehockey_nhl').then(r=>r.json());
    assert.equal(hockey.events.length,1);
    const events=await fetch(base+'/api/events?sport=basketball_nba').then(r=>r.json());
    assert.equal(events.events.length,1);assert.equal(events.windowDays,7);assert.equal(events.scheduleEvents.length,1);
    for(const route of ['schedule','events'])for(const days of ['0','15','bad','1.5','1&days=14'])assert.equal((await fetch(base+`/api/${route}?sport=basketball_nba&days=${days}`)).status,400);
    assert.equal((await fetch(base+'/api/schedule?sport=basketball_nba&days=1').then(r=>r.json())).events.length,0);
    assert.equal((await fetch(base+'/api/schedule?sport=basketball_nba&days=7').then(r=>r.json())).windowDays,7);
    assert.equal(events.unverifiedCount,1);
    assert.equal(events.events[0].homeTeam,'Chicago Bulls');
    const odds=await fetch(base+'/api/event-odds?sport=basketball_nba&eventId=exampleevent123456&market=player_rebounds_assists').then(r=>r.json());
    assert.equal(odds.outcomes.length,2);
    assert.equal(odds.market,'player_rebounds_assists');
    assert.equal(odds.outcomes[0].participant,'Example Player');
    const moneyline=await fetch(base+'/api/event-odds?sport=basketball_nba&eventId=exampleevent123456&market=h2h').then(r=>r.json());
    assert.equal(moneyline.outcomes.length,8);
    assert.equal(moneyline.outcomes[0].participant,'Chicago Bulls');assert.equal(moneyline.outcomes[0].point,null);
    assert.equal(moneyline.outcomes[0].side,'win');assert.equal(moneyline.outcomes[0].price,-120);
    const historyUrl=base+'/api/odds-history?sport=basketball_nba&eventId=exampleevent123456&market=h2h';
    const before=await fetch(historyUrl).then(r=>r.json());assert.equal(before.quotes.length,8);
    await fetch(base+'/api/event-odds?sport=basketball_nba&eventId=exampleevent123456&market=h2h');
    assert.equal((await fetch(historyUrl).then(r=>r.json())).quotes.length,8,'cached fetch is not a new historical observation');
    const refreshed=await fetch(base+'/api/event-odds?sport=basketball_nba&eventId=exampleevent123456&market=h2h&refresh=1').then(r=>r.json());
    assert.equal(refreshed.outcomes[0].price,-130);
    assert.equal((await fetch(historyUrl).then(r=>r.json())).quotes.length,16);
    const totals=await fetch(base+'/api/event-odds?sport=basketball_nba&eventId=exampleevent123456&market=totals').then(r=>r.json());
    assert.equal(totals.outcomes[0].participant,'Game total');assert.equal(totals.outcomes[0].point,224.5);
    for(const [sport,eventId] of [['americanfootball_nfl','eventnfl12345678'],['baseball_mlb','eventmlb12345678'],['icehockey_nhl','eventnhl12345678']]){
      const r=await fetch(base+`/api/event-odds?sport=${sport}&eventId=${eventId}&market=h2h`);assert.equal(r.status,200);
      assert.equal((await r.json()).outcomes[0].side,'win');
    }
    assert.equal((await fetch(base+'/api/odds-history?sport=bad&eventId=exampleevent123456&market=h2h')).status,400);
    assert.ok(!JSON.stringify(before).includes('test_1234567890123456'));
    for(const site of ['polymarket','polymarket_us']){
      const response=await fetch(base+`/api/event-odds?sport=basketball_nba&eventId=exampleevent123456&market=h2h&books=custom:${site}`);assert.equal(response.status,200);const named=await response.json();assert.deepEqual([...new Set(named.outcomes.map(q=>q.bookmakerKey))],[site]);
      const props=await fetch(base+`/api/event-odds?sport=basketball_nba&eventId=exampleevent123456&market=player_points&books=custom:${site}`).then(r=>r.json());assert.equal(props.outcomes.length,0);
    }
    const custom=await fetch(base+'/api/event-odds?sport=basketball_nba&eventId=exampleevent123456&market=h2h&books=custom:draftkings').then(r=>r.json());
    assert.equal(custom.outcomes.length,0,'unexpected books are not included in a custom selection');assert.ok(custom.rejected>0);
    assert.equal((await setup({action:'clear'})).status,200);
    assert.equal((await fetch(base+'/api/status').then(r=>r.json())).configured,false);
    assert.equal(JSON.parse(await fs.readFile(path.join(root,'private-config','credentials.json'),'utf8')).ODDS_API_KEY,'');
  } finally {
    if(child){child.kill('SIGTERM');await sleep(100);if(child.exitCode===null)child.kill('SIGKILL');}
    await fs.rm(root,{recursive:true,force:true});
  }
});

test('saved HTTP credentials survive a new release folder and remain cleared when an old .env is present',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-upgrade-'));let child;
 const stop=async()=>{if(!child)return;const old=child;child=null;await new Promise(resolve=>{old.once('exit',resolve);old.kill('SIGTERM');});};
 try{
  const releases=[path.join(root,'a'),path.join(root,'b')];
  for(const release of releases){await fs.mkdir(release);for(const item of ['package.json','server.js','lib','public'])await fs.cp(path.join(project,item),path.join(release,item),{recursive:true});await fs.cp(path.join(project,'tests/mock-provider.mjs'),path.join(release,'mock-provider.mjs'));}
  await fs.writeFile(path.join(releases[0],'.env'),'ODDS_API_KEY=test_legacy_1234567890\n');
  async function start(release){const port=await freePort(),base=`http://127.0.0.1:${port}`;child=spawn(process.execPath,['--import','./mock-provider.mjs','server.js'],{cwd:release,env:{...process.env,PORT:String(port),ODDS_API_KEY:'',REALTIME_SPORTS_API_KEY:'',POGEPICKS_CONFIG_DIR:path.join(root,'private')},stdio:'pipe'});for(let i=0;i<70;i++){try{if((await fetch(base+'/api/status')).ok)return base;}catch{}await sleep(100);}throw Error('Upgrade test server did not start');}
  let base=await start(releases[0]);
  const configure=body=>fetch(base+'/api/configure',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify(body)});
  assert.equal((await configure({key:'test_1234567890123456'})).status,200);await stop();
  base=await start(releases[1]);const status=await fetch(base+'/api/status').then(r=>r.json());assert.equal(status.configured,true);assert.equal(JSON.stringify(status).includes('test_1234567890123456'),false);assert.equal((await fetch(base+'/api/diagnostics').then(r=>r.json())).verified,true);
  await assert.rejects(fs.access(path.join(releases[1],'.env')));
  assert.equal((await configure({action:'clear'})).status,200);await stop();
  base=await start(releases[0]);assert.equal((await fetch(base+'/api/status').then(r=>r.json())).configured,false);
 }finally{await stop();await fs.rm(root,{recursive:true,force:true});}
});

test('weekly event API separates posted prices from verified unpriced games and excludes the eighth day',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-week-http-')),port=await freePort(),base=`http://127.0.0.1:${port}`;let child;
 try{
  child=spawn(process.execPath,['--import','./tests/mock-provider.mjs','server.js'],{cwd:project,env:{...process.env,PORT:String(port),POGEPICKS_WEEK_FIXTURE:'1',ODDS_API_KEY:'test_1234567890123456',REALTIME_SPORTS_API_KEY:'',POGEPICKS_CONFIG_DIR:path.join(root,'private'),POGEPICKS_HISTORY_DIR:path.join(root,'history')},stdio:'ignore'});
  let alive=false;for(let i=0;i<70;i++){try{if((await fetch(base+'/api/status')).ok){alive=true;break;}}catch{}await sleep(100);}assert.ok(alive);
  const week=await fetch(base+'/api/events?sport=basketball_nba&days=7').then(r=>r.json());assert.equal(week.windowDays,7);assert.equal(week.events.length,2);assert.equal(week.scheduleEvents.length,3);assert.ok(week.scheduleEvents.every(g=>Date.parse(g.startsAt)<=Date.now()+7*86400000));
  const longer=await fetch(base+'/api/schedule?sport=basketball_nba&days=14').then(r=>r.json());assert.equal(longer.events.length,4);
  const early=await fetch(base+'/api/events?sport=basketball_nba&days=1').then(r=>r.json());assert.equal(early.events.length,0);assert.equal(early.scheduleEvents.length,0);
 }finally{if(child){child.kill('SIGTERM');await sleep(100);if(child.exitCode===null)child.kill('SIGKILL');}await fs.rm(root,{recursive:true,force:true});}
});
