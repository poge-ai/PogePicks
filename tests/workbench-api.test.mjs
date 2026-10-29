import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {backupText,parseBackup} from '../public/workbench-audit.mjs';
import {fileURLToPath} from 'node:url';
const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
test('research-tools HTTP API isolates private state, validates mutations, persists paper receipts and bounds polling',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-tools-api-'));let child;
 try{
  for(const file of ['package.json','server.js','public','lib'])await fs.cp(path.join(project,file),path.join(root,file),{recursive:true});await fs.cp(path.join(project,'tests/mock-provider.mjs'),path.join(root,'mock-provider.mjs'));
  const socket=net.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(r=>socket.close(r));const base=`http://127.0.0.1:${port}`;
  child=spawn(process.execPath,['--import','./mock-provider.mjs','server.js'],{cwd:root,env:{...process.env,PORT:String(port),ODDS_API_KEY:'test_1234567890123456',REALTIME_SPORTS_API_KEY:'',POGEPICKS_CONFIG_DIR:path.join(root,'private'),POGEPICKS_HISTORY_DIR:path.join(root,'history')},stdio:'ignore'});
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/status')).ok)break;}catch{}await sleep(50);}
  const send=(type,payload={},origin=base)=>fetch(base+'/api/tools',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({type,payload})});
  assert.equal((await fetch(base+'/api/tools').then(r=>r.json())).state.schema,1);
  assert.equal((await send('profile.save',{id:'p',name:'Fixture'},'https://evil.example')).status,403);
  assert.equal((await send('profile.save',{id:'p',name:'Fixture',books:['examplebook'],fees:{examplebook:2}})).status,200);
  assert.equal((await send('profile.save',{id:'p',name:'Fixture',fees:{examplebook:-1}})).status,400);
  assert.equal((await fetch(base+'/private/research-tools.json')).status,404);
  const timestamp=new Date().toISOString(),quote={sport:'NBA',eventId:'paper-event',market:'h2h',participant:'Fixture',bookmakerKey:'examplebook',price:120,side:'win',point:null,updatedAt:timestamp,settlement:'h2h:2-way'};
  const preview=await send('paper.preview',{clientId:'paper',quote,stake:10}).then(r=>r.json());assert.equal(preview.result.status,'preview');
  assert.equal((await send('paper.queue',{id:'paper'})).status,200);
  assert.equal((await send('paper.fill',{id:'paper',quote,fillId:'fill'})).status,200);
  const settled=await send('paper.settle',{id:'paper',outcome:'win'}).then(r=>r.json());assert.equal(settled.result.settlement.returnCents,2176);
  assert.equal((await send('alert.observe',{quotes:[quote]})).status,400,'internal observations cannot be injected through the generic action endpoint');
  const context={sport:'basketball_nba',eventId:'exampleevent123456',market:'h2h',books:'us'};
  await fetch(base+'/api/event-odds?'+new URLSearchParams(context));
  const armed=await send('budget.start',{context,limit:1,intervalSeconds:60}).then(r=>r.json());assert.equal(armed.alerts.active,true);assert.equal(armed.alerts.budget.used,0);
  const polled=await send('budget.poll',{sessionId:armed.alerts.sessionId}).then(r=>r.json());assert.equal(polled.alerts.budget.used,1);
  assert.equal((await send('budget.poll',{sessionId:armed.alerts.sessionId})).status,429);
  assert.equal((await send('budget.pause')).status,200);assert.equal((await fetch(base+'/api/tools').then(r=>r.json())).alerts.active,false);
  const snapshot=await fetch(base+'/api/tools').then(r=>r.json()),backup=backupText(snapshot.state,'1.10.5');
  assert.equal((await send('backup.preview',{text:backup})).status,200);assert.equal((await send('backup.restore',{text:backup})).status,400);
  const restored=await send('backup.restore',{text:backup,confirm:true}).then(r=>r.json());assert.equal(restored.state.budget.used,1);assert.equal(restored.alerts.active,false);assert.equal(restored.state.paper.length,1);
  assert.equal(parseBackup(await fs.readFile(path.join(root,'private',restored.result.recoveryFile),'utf8')).state.paper.length,1);
  const reconciled=await send('paper.reconcile').then(r=>r.json());assert.equal(reconciled.result.valid,true);assert.equal(reconciled.result.totals.profitCents,1176);
  assert.equal((await fetch(base+'/api/status').then(r=>r.json())).configured,true,'restoring research does not remove API credentials');
  const persisted=JSON.parse(await fs.readFile(path.join(root,'private','research-tools.json'),'utf8'));assert.equal(persisted.paper[0].status,'settled');assert.equal(persisted.budget.used,1);assert.equal(JSON.stringify(persisted).includes('test_1234567890123456'),false);
 }finally{if(child&&child.exitCode===null){const done=once(child,'exit');child.kill('SIGTERM');await done;}await fs.rm(root,{recursive:true,force:true});}
});
