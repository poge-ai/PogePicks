import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function freePort(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const port=s.address().port;await new Promise(r=>s.close(r));return port;}

test('v1.9.0 server serves valid ES modules, team history and safe in-app API setup',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-integration-'));
  let child;
  try {
    for (const item of ['server.js','public','lib']) await fs.cp(path.join(project,item),path.join(root,item),{recursive:true});
    await fs.cp(path.join(project,'tests/mock-provider.mjs'),path.join(root,'mock-provider.mjs'));
    const port=await freePort();const base=`http://127.0.0.1:${port}`;
    child=spawn(process.execPath,['--import','./mock-provider.mjs','server.js'],{cwd:root,env:{...process.env,PORT:String(port),ODDS_API_KEY:''},stdio:'pipe'});
    let alive=false;for(let i=0;i<70;i++){try{const r=await fetch(base+'/api/status');if(r.ok){alive=true;break;}}catch{}await sleep(100);}
    assert.equal(alive,true,'server did not start');
    const js=await fetch(base+'/analytics.mjs');
    assert.equal(js.status,200);
    assert.match(js.headers.get('content-type'),/^text\/javascript/);
    assert.match(js.headers.get('x-content-type-options'),/nosniff/);
    for(const name of ['demo.mjs','release.mjs','teams.mjs','comparison.mjs','projections.mjs']) assert.match((await fetch(base+'/'+name)).headers.get('content-type'),/^text\/javascript/);
    const status=await fetch(base+'/api/status').then(r=>r.json());
    assert.equal(status.version,'1.9.0');
    const teamResponse=await fetch(base+'/api/team-logs?sport=NBA&team=CHI');
    assert.equal(teamResponse.status,200);
    const history=await teamResponse.json();
    assert.equal(history.team,'CHI');assert.equal(history.games.length,2);
    assert.equal(history.games[0].scoreFor,118);assert.equal(history.games[0].total,228);
    assert.equal(history.partial,false);
    assert.equal((await fetch(base+'/api/team-logs?sport=NBA&team=BAD')).status,400);
    assert.equal((await fetch(base+'/api/team-logs?sport=BAD&team=CHI')).status,400);
    const opponent=await fetch(base+'/api/team-logs?sport=NBA&team=BOS').then(r=>r.json());
    assert.equal(opponent.games.length,2);assert.equal(opponent.games[0].scoreFor,110);
    const page=await fetch(base).then(r=>r.text());
    assert.match(page,/id="team-research"/);
    assert.equal((await fetch(base+'/team-view.mjs')).status,200);
    assert.equal((await fetch(base+'/team-research.mjs')).status,200);
    for(const name of ['workspace.css','workspace.mjs','combo.mjs','combo-view.mjs'])assert.equal((await fetch(base+'/'+name)).status,200);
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
    assert.equal(logs.rows.some(r=>r.stat==='points'&&r.value===26),true);
    for(const league of ['NFL','MLB','NHL']) {const r=await fetch(base+`/api/player-logs?sport=${league}&id=123456&name=Example&team=CHI`);assert.equal(r.status,200);const data=await r.json();assert.equal(data.sport,league);assert.ok(data.rows.length>0);}
    assert.equal((await fetch(base+'/api/player-logs?sport=NBA&id=abc&name=Example')).status,400);
    assert.equal((await fetch(base+'/api/roster?sport=NBA&team=FAKE')).status,400);
    assert.equal((await fetch(base+'/api/roster?sport=NHL&team=CHI')).status,200);
    const head=await fetch(base+'/api/diagnostics').then(r=>r.json());
    assert.equal(head.configured,false);
    const setup = (body,origin=base)=>fetch(base+'/api/configure',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});
    assert.equal((await setup({key:'short'})).status,400);
    assert.equal((await setup({key:'test_1234567890123456'},'https://evil.example')).status,403);
    const result=await (await setup({key:'test_1234567890123456'})).json();
    assert.equal(result.verified,true);
    assert.equal(result.messageSaved,true);
    assert.equal((await fetch(base+'/api/status').then(r=>r.json())).configured,true);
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
    const saved=await fs.readFile(path.join(root,'.env'),'utf8');
    assert.match(saved,/ODDS_API_KEY=test_1234567890123456/);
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
    assert.equal(events.events.length,1);
    assert.equal(events.unverifiedCount,1);
    assert.equal(events.events[0].homeTeam,'Chicago Bulls');
    const odds=await fetch(base+'/api/event-odds?sport=basketball_nba&eventId=exampleevent123456&market=player_rebounds_assists').then(r=>r.json());
    assert.equal(odds.outcomes.length,2);
    assert.equal(odds.market,'player_rebounds_assists');
    assert.equal(odds.outcomes[0].participant,'Example Player');
    assert.equal((await setup({action:'clear'})).status,200);
    assert.equal((await fetch(base+'/api/status').then(r=>r.json())).configured,false);
    assert.doesNotMatch(await fs.readFile(path.join(root,'.env'),'utf8'),/test_1234567890123456/);
  } finally {
    if(child){child.kill('SIGTERM');await sleep(100);if(child.exitCode===null)child.kill('SIGKILL');}
    await fs.rm(root,{recursive:true,force:true});
  }
});
