import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const project=new URL('../',import.meta.url);
test('HTTP player workflows expose verified started games across four leagues while ordinary price pickers stay pregame',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-started-http-'));let child;
 try{
  for(const file of ['server.js','package.json','lib','public'])await fs.cp(new URL(file,project),path.join(root,file),{recursive:true});
  await fs.cp(new URL('tests/mock-provider.mjs',project),path.join(root,'mock-provider.mjs'));
  const socket=net.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
  child=spawn(process.execPath,['--import','./mock-provider.mjs','server.js'],{cwd:root,env:{...process.env,PORT:String(port),ODDS_API_KEY:'test_1234567890123456',REALTIME_SPORTS_API_KEY:'',POGEPICKS_STARTED_FIXTURE:'1',POGEPICKS_CONFIG_DIR:path.join(root,'private')},stdio:'ignore'});
  const base=`http://127.0.0.1:${port}`;let ready=false;
  for(let i=0;i<100;i++){try{ready=(await fetch(base+'/healthz')).ok;}catch{}if(ready)break;await new Promise(resolve=>setTimeout(resolve,50));}assert.equal(ready,true,'fixture server ready');
  for(const [sport,route,market] of [['basketball_nba','nba','player_points'],['americanfootball_nfl','football','player_pass_yds'],['baseball_mlb','mlb','batter_hits'],['icehockey_nhl','nhl','player_shots_on_goal']]){
   const ordinary=await fetch(base+`/api/events?sport=${sport}`).then(r=>r.json());assert.equal(ordinary.events.length,0);
   const response=await fetch(base+`/api/events?sport=${sport}&includeStarted=1`);assert.equal(response.status,200);const playing=await response.json();assert.equal(playing.events.length,1);assert.equal(playing.events[0].status,'In progress');
   const generated=await fetch(base+`/api/${route}-generator`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'live',eventId:playing.events[0].id,market,fallbackCommission:0})});const report=await generated.json();assert.equal(generated.status,200,JSON.stringify(report));assert.equal(report.researchOnly,true);assert.equal(report.shortlist.length,0);assert.ok(report.candidates.length>0,route);assert.ok(report.candidates.every(c=>!c.eligible));assert.equal(report.modelAsOf,playing.events[0].startsAt);
  }
 }finally{if(child&&child.exitCode===null){const done=once(child,'exit');child.kill();await done;}await fs.rm(root,{recursive:true,force:true});}
});
