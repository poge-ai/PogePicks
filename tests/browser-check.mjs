/** Optional end-to-end regression checks. Node 22+ and Chrome/Chromium; no npm packages. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {VERSION} from '../public/release.mjs';

if(typeof WebSocket!=='function')throw Error('Browser checks need Node 22+; the application still supports Node 18+.');
const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const root=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-browser-'));
const shots=process.env.BROWSER_ARTIFACT_DIR||path.join(os.tmpdir(),'pogepicks-browser-artifacts');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function freePort(){const server=net.createServer();server.listen(0,'127.0.0.1');await once(server,'listening');const port=server.address().port;await new Promise(resolve=>server.close(resolve));return port;}
async function poll(run,label){for(let i=0;i<100;i++){try{const value=await run();if(value)return value;}catch{}await sleep(100);}throw Error('Timed out: '+label);}
async function stop(child){if(!child||child.exitCode!==null||child.signalCode!==null)return;const done=once(child,'exit').catch(()=>{});child.kill('SIGTERM');const timer=setTimeout(()=>child.kill('SIGKILL'),3000);await done;clearTimeout(timer);}
let server,browser,ws,call,evaluate,next=0;const pending=new Map(),errors=[];
try{
 let chrome;
 for(const candidate of [process.env.CHROME_BIN,'/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/google-chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']){
  if(!candidate)continue;try{await fs.access(candidate);chrome=candidate;break;}catch{}
 }
 if(!chrome)throw Error('Chrome not found. Set CHROME_BIN to the Chrome or Chromium executable.');
 const appRoot=path.join(root,'app');await fs.mkdir(appRoot);await fs.mkdir(shots,{recursive:true});
 for(const item of ['package.json','server.js','public','lib'])await fs.cp(path.join(project,item),path.join(appRoot,item),{recursive:true});
 await fs.cp(path.join(project,'tests/mock-provider.mjs'),path.join(appRoot,'mock-provider.mjs'));
 const port=await freePort(),debugPort=await freePort(),base=`http://127.0.0.1:${port}`;
 server=spawn(process.execPath,['--import','./mock-provider.mjs','server.js'],{cwd:appRoot,env:{...process.env,PORT:String(port),POGEPICKS_WEEK_FIXTURE:'1',ODDS_API_KEY:'test_1234567890123456',REALTIME_SPORTS_API_KEY:'',POGEPICKS_CONFIG_DIR:path.join(root,'private'),POGEPICKS_HISTORY_DIR:path.join(root,'history')},stdio:'ignore'});
 server.on('error',error=>errors.push(error.message));
 await poll(async()=>{const r=await fetch(base+'/api/status');return r.ok;},'fixture server');
 browser=spawn(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check',`--remote-debugging-port=${debugPort}`,'--remote-debugging-address=127.0.0.1',`--user-data-dir=${path.join(root,'chrome')}`,'about:blank'],{stdio:'ignore'});
 browser.on('error',error=>errors.push(error.message));
 const target=await poll(async()=>{const list=await fetch(`http://127.0.0.1:${debugPort}/json/list`).then(r=>r.json());return list.find(t=>t.type==='page');},'headless Chrome');
 ws=new WebSocket(target.webSocketDebuggerUrl);await once(ws,'open');
 ws.addEventListener('message',event=>{
  const packet=JSON.parse(event.data);
  if(packet.id){const task=pending.get(packet.id);pending.delete(packet.id);if(packet.error)task?.reject(Error(packet.error.message));else task?.resolve(packet.result);}
  if(packet.method==='Runtime.exceptionThrown')errors.push(packet.params.exceptionDetails.exception?.description||packet.params.exceptionDetails.text);
 });
 call=(method,params={})=>new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 evaluate=async function(expression){const result=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value;}
 const until=expression=>poll(()=>evaluate(expression),expression);
 const click=id=>evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);
 const set=(id,value,event='input')=>evaluate(`(()=>{const n=document.getElementById(${JSON.stringify(id)});n.value=${JSON.stringify(value)};n.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true}));})()`);
 const go=async target=>{await evaluate(`(()=>{const a=document.createElement('a');a.href='#'+${JSON.stringify(target)};document.body.append(a);a.click();a.remove();})()`);await until(`location.hash==='#'+${JSON.stringify(target)}`);};
 const text=id=>evaluate(`document.getElementById(${JSON.stringify(id)}).textContent`);
 const combo=()=>evaluate(`JSON.parse(localStorage.getItem('pogepicks_nba_combo_v1'))`);
 async function device(width,height=1000){await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});}
 async function screenshot(name){await sleep(100);const result=await call('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(shots,name+'.png'),Buffer.from(result.data,'base64'));}
 async function manual(name){await set('combo-participant',name);await set('combo-line','24.5');await set('combo-price','-110');await evaluate(`document.getElementById('combo-form').requestSubmit()`);}
 await call('Runtime.enable');await call('Page.enable');await call('Emulation.setTimezoneOverride',{timezoneId:'America/Chicago'});await device(1440,1100);
 await call('Page.navigate',{url:base});await until(`document.body?.dataset.activeWorkspace==='overview'`);
 assert.equal(await evaluate(`document.querySelectorAll('#release-changes>.release-group').length`),2);
 assert.equal(await evaluate(`document.querySelectorAll('#overview-release-notes details').length`),2);
 assert.match(await text('release-changes'),new RegExp(VERSION.replaceAll('.','\\.')));
 await click('release-dismiss');await go('analyzer');
 await evaluate(`document.querySelector('[data-mode="player"]').click()`);await until(`!document.getElementById('pin-research').disabled`);
 assert.match(await text('live-logs-status'),/PogePicks NBA API/);
 await evaluate(`document.querySelector('#performance-chart [data-chart-index="0"]').focus();document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))`);assert.equal(await evaluate(`document.activeElement.dataset.chartIndex`),'1');assert.ok(await evaluate(`document.querySelector('#performance-chart + .chart-detail').textContent.includes(' at over ')`));
 await set('target-input','31.5');await set('line-step','5','change');await click('refresh-roster');await until(`!document.getElementById('refresh-roster').disabled`);
 await screenshot('analysis-chart-desktop');
 assert.equal(await evaluate(`document.getElementById('target-input').value`),'31.5','roster refresh must preserve custom line');
 assert.equal(await evaluate(`document.getElementById('target-input').step`),'5','roster refresh must preserve line increment');
 await click('pin-research');await set('target-input','25.5');await click('pin-research');
 await click('compose-research');await set('writeup-text','My edited research note.');await evaluate(`document.querySelector('#writeup-angles input[value="l20"]').click()`);
 assert.equal(await evaluate(`document.getElementById('writeup-text').value`),'My edited research note.','angles cannot erase edits');
 assert.equal(await evaluate(`document.getElementById('writeup-rebuild').hidden`),false);
 await click('writeup-rebuild');assert.match(await evaluate(`document.getElementById('writeup-text').value`),/Last 20:/);
 await click('writeup-close');
 await go('combo');await manual('Fixture A');await manual('Fixture B');await set('combo-stake','');await click('combo-clear');
 assert.equal((await combo()).legs.length,0,'blank stake cannot keep old saved legs');
 await call('Page.reload');await until(`document.body?.dataset.activeWorkspace==='combo'`);assert.equal(await evaluate(`document.querySelectorAll('#combo-legs .combo-leg').length`),0);
 await manual('Fixture A');await manual('Fixture B');await set('combo-stake','-1');await evaluate(`document.querySelector('#combo-legs .subtle-btn').click()`);
 assert.equal((await combo()).legs.length,1,'invalid stake cannot resurrect removed play');await click('combo-clear');
 await go('import');
 const csv=['sport,type,name,team,opponent,date,stat,value','NBA,player,Example Athlete,CHI,NYK,2026-10-24,points,99',...Array.from({length:12},(_,i)=>`NBA,player,Fixture Guard,CHI,${i%2?'BOS':'NYK'},2026-10-${String(24-i).padStart(2,'0')},points,${[26,18,31,22,14,28,20,23,32,17,24,21][i]}`)].join('\n');
 await evaluate(`(()=>{const transfer=new DataTransfer();transfer.items.add(new File([${JSON.stringify(csv)}],'fixture.csv',{type:'text/csv'}));const n=document.getElementById('csv-file');n.files=transfer.files;n.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await until(`document.getElementById('import-result').textContent.includes('Imported')`);await sleep(200);
 assert.equal(await text('current-source'),'Your imported game logs');assert.equal(await text('kpi-avg'),'99');
 assert.ok(await evaluate(`Boolean(document.querySelector('#research-opponent option[value="NYK"]'))`),'imported opponents must be selectable');
 await go('research');await set('research-opponent','NYK','change');await go('analyzer');await click('pin-research');
 await set('entity-select','Fixture Guard','change');await set('target-input','23.5');await evaluate(`document.querySelector('[data-direction="under"]').click()`);await click('pin-research');
 await go('research-board');assert.equal(await evaluate(`document.querySelectorAll('#board-rows tr').length`),4);
 assert.match(await evaluate(`document.querySelector('#board-rows tr .board-context').textContent`),/NYK/);
 assert.equal(await evaluate(`getComputedStyle(document.getElementById('board-items')).display`),'none');
 await screenshot('research-rows-desktop');
 await evaluate(`document.querySelector('[data-board-view="cards"]').click()`);assert.equal(await evaluate(`getComputedStyle(document.getElementById('board-table-wrap')).display`),'none');
 await call('Page.reload');await until(`document.querySelectorAll('.board-card').length===4`);assert.equal(await evaluate(`document.getElementById('research-board').dataset.view`),'cards');
 await evaluate(`document.querySelector('[data-board-view="rows"]').click()`);
 await set('board-search','Fixture Guard');assert.equal(await evaluate(`document.querySelectorAll('#board-rows tr').length`),1);await set('board-league','NFL','change');assert.equal(await evaluate(`document.querySelectorAll('#board-rows tr').length`),0);await set('board-league','all','change');await set('board-search','');
 await go('odds');await until(`document.getElementById('event-select').value==='exampleevent123456'`);await click('fetch-odds');await until(`document.querySelectorAll('.price-shopping-card').length===2`);
 assert.match(await text('best-odds-summary'),/exact selection/);await screenshot('line-shopping-desktop');
 for(const [league,eventId] of [['NFL','eventnfl12345678'],['MLB','eventmlb12345678'],['NHL','eventnhl12345678']]){
  await evaluate(`document.querySelector('#sport-tabs [data-sport="${league}"]').click()`);
  await until(`document.getElementById('event-select').value===${JSON.stringify(eventId)}`);await click('fetch-odds');await until(`document.querySelectorAll('.price-shopping-card').length===2`);
  assert.equal(await evaluate(`document.querySelectorAll('#price-cards .combo-quote-add').length`),0,'NBA combo actions stay limited to NBA');
 }
 await evaluate(`document.querySelector('#sport-tabs [data-sport="NBA"]').click()`);await until(`document.getElementById('event-select').value==='exampleevent123456'`);await click('fetch-odds');await until(`document.querySelectorAll('.price-shopping-card').length===2`);
 for(const width of [768,390,320]){
  await device(width,900);
  for(const route of ['research-board','analyzer','odds','combo','compare','research','team-research','settings','roadmap','import']){
   await go(route);const size=await evaluate(`({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`);assert.ok(size.scroll<=size.viewport+1,`${width}px ${route}: ${JSON.stringify(size)}`);
  }
  await go('research-board');assert.notEqual(await evaluate(`getComputedStyle(document.getElementById('board-items')).display`),'none');
 }
 await device(390,900);await go('research-board');
 assert.equal(await evaluate(`getComputedStyle(document.getElementById('board-refine-options')).display`),'none');
 await click('board-refine-toggle');assert.equal(await evaluate(`document.getElementById('board-refine-toggle').getAttribute('aria-expanded')`),'true');
 await set('board-league','NFL','change');assert.match(await text('board-refine-toggle'),/1/);await set('board-league','all','change');await click('board-refine-toggle');
 assert.equal(await evaluate(`document.querySelector('.board-heading-actions>a').getClientRects().length>0`),true);
 await screenshot('research-cards-mobile');
 await click('mobile-menu-toggle');assert.equal(await evaluate(`document.getElementById('mobile-menu-toggle').getAttribute('aria-expanded')`),'true');
 await evaluate(`document.querySelector('#mobile-nav a[href="#odds"]').click()`);assert.equal(await evaluate(`document.getElementById('mobile-nav').hidden`),true);assert.equal(await evaluate(`document.body.dataset.activeWorkspace`),'odds');
 await click('mobile-menu-toggle');await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});assert.equal(await evaluate(`document.getElementById('mobile-nav').hidden`),true);assert.equal(await evaluate(`document.activeElement.id`),'mobile-menu-toggle');
 await evaluate(`document.querySelector('.top-actions [data-show-release]').click()`);assert.equal(await evaluate(`document.getElementById('release-dialog').open`),true);
 await call('Input.dispatchKeyEvent',{type:'keyDown',key:'/',code:'Slash',text:'/'});assert.equal(await evaluate(`document.body.dataset.activeWorkspace`),'odds','global shortcuts must not navigate away from a dialog');await click('release-dismiss');
 await go('analyzer');const order=await evaluate(`({controls:document.querySelector('.builder-panel').getBoundingClientRect().top,history:document.querySelector('.left-content').getBoundingClientRect().top})`);assert.ok(order.controls<order.history,'mobile controls must precede chart');
 await device(1440,1100);await go('tools');await until(`document.getElementById('tools-message').textContent!=='Loading private research settings…' || document.querySelectorAll('#tools-quote option').length>1`);
 await until(`document.querySelectorAll('#tools-quote option').length>1`);
 await evaluate(`document.getElementById('tools-quote').value=[...document.getElementById('tools-quote').options].find(o=>o.value!=='manual').value`);
 const toolTab=name=>evaluate(`document.querySelector('[data-tool-tab="${name}"]').click()`);
 await set('profile-books','book1, book2');await set('profile-fees','book1=2');await evaluate(`document.getElementById('profile-form').requestSubmit()`);await until(`document.querySelectorAll('#profile-list tbody tr').length===1`);
 await toolTab('rules');await set('rule-source','Fixture official policy reference');await set('rule-void','Postponed games void');await evaluate(`document.getElementById('rule-form').requestSubmit()`);await until(`document.querySelectorAll('#rule-list tbody tr').length===1`);
 await toolTab('alerts');await set('alert-label','Fixture price alert');await set('alert-price','-200');await evaluate(`document.getElementById('alert-form').requestSubmit()`);await until(`document.querySelectorAll('#alert-list tbody tr').length===1`);
 await click('alert-check');await until(`document.querySelectorAll('#alert-notifications tbody tr').length===1`);
 await set('alert-limit','1');await click('alert-start');await until(`document.getElementById('alert-poll').disabled===false`);await click('alert-poll');await until(`document.getElementById('alert-budget-status').textContent.includes('1 / 1')`);await click('alert-pause');await until(`document.getElementById('alert-poll').disabled===true`);
 await toolTab('paper');await evaluate(`document.getElementById('paper-form').requestSubmit()`);await until(`document.querySelectorAll('#paper-orders tbody tr').length===1`);
 await evaluate(`[...document.querySelectorAll('#paper-orders button')].find(b=>b.textContent==='Queue simulation').click()`);await until(`document.getElementById('paper-orders').textContent.includes('queued')`);
 await evaluate(`[...document.querySelectorAll('#paper-orders button')].find(b=>b.textContent==='Simulate fill').click()`);await until(`document.querySelector('#paper-orders tbody tr')?.cells[1].textContent.startsWith('filled')`);
 await toolTab('exposure');assert.match(await text('exposure-total'),/10\.00/);await set('exposure-group','event','change');assert.equal(await evaluate(`document.getElementById('exposure-team').parentElement.hidden`),true);await set('exposure-group','all','change');
 await toolTab('profiles');assert.ok(await evaluate(`document.querySelectorAll('#profile-net-prices tbody tr').length>0`));
 await toolTab('history');
 const stamp=new Date().toISOString(),history=['sport,eventId,market,participant,side,point,price,bookmakerKey,updatedAt,observedAt',`NBA,history-event,h2h,Chicago Bulls,win,,120,examplebook,${stamp},${stamp}`].join('\n');
 await set('history-source','Fixture licensed export');await set('history-origin','backfill','change');await set('history-paste',history);await click('history-rights');await click('history-preview');await until(`document.getElementById('history-preview-status').textContent.includes('Valid:')`);await evaluate(`document.getElementById('history-form').requestSubmit()`);await until(`document.querySelectorAll('#history-datasets tbody tr').length===1`);assert.match(await text('history-imported'),/backfill/);
 await toolTab('paper');await evaluate(`document.querySelector('#paper-orders select').value='push'`);await evaluate(`[...document.querySelectorAll('#paper-orders button')].find(b=>b.textContent==='Settle paper').click()`);await until(`document.getElementById('paper-orders').textContent.includes('settled')`);
 await screenshot('research-tools-desktop');await call('Page.reload');await until(`document.body?.dataset.activeWorkspace==='tools'`);await until(`document.querySelectorAll('#paper-orders tbody tr').length===1`);
 assert.equal(await evaluate(`document.querySelectorAll('#rule-list tbody tr').length`),1);assert.equal(await evaluate(`document.querySelectorAll('#history-datasets tbody tr').length`),1);
 await toolTab('profiles');await set('profile-select','','change');await set('profile-name','Second profile');await set('profile-books','book2');await set('profile-fees','book2=1');await evaluate(`document.getElementById('profile-form').requestSubmit()`);await until(`document.querySelectorAll('#profile-list tbody tr').length===2`);
 await evaluate(`[...document.querySelectorAll('#profile-list tbody tr')].find(r=>r.cells[0].textContent==='My books').querySelector('button').click()`);await until(`document.getElementById('tools-active-profile').textContent.startsWith('My books')`);
 await go('odds');await until(`document.getElementById('event-select').value==='exampleevent123456'`);await click('fetch-odds');await until(`document.querySelectorAll('.price-shopping-card').length>=2`);await go('tools');await evaluate(`document.getElementById('tools-quote').value=[...document.getElementById('tools-quote').options].find(o=>o.value!=='manual').value`);
 await toolTab('rules');await click('strict-rules');await until(`document.getElementById('tools-message').textContent==='Comparison rule mode saved.'`);
 await toolTab('paper');await evaluate(`document.getElementById('paper-form').requestSubmit()`);await until(`document.querySelectorAll('#paper-orders tbody tr').length===2`);
 await evaluate(`document.querySelector('#paper-orders tbody tr button').click()`);await until(`document.querySelector('#paper-orders tbody tr').cells[1].textContent.startsWith('queued')`);
 await evaluate(`document.querySelector('#paper-orders tbody tr input').value='4';[...document.querySelectorAll('#paper-orders tbody tr:first-child button')].find(b=>b.textContent==='Simulate fill').click()`);await until(`document.querySelector('#paper-orders tbody tr').cells[1].textContent.startsWith('partial')`);
 await evaluate(`[...document.querySelectorAll('#paper-orders tbody tr:first-child button')].find(b=>b.textContent==='Cancel').click()`);await until(`document.querySelector('#paper-orders tbody tr').cells[1].textContent.startsWith('canceled')`);
 await toolTab('exposure');assert.match(await text('exposure-breakdown'),/Filled.*4\.00/);assert.match(await text('exposure-breakdown'),/Reserved.*0\.00/);
 await toolTab('paper');await evaluate(`[...document.querySelectorAll('#paper-orders tbody tr:first-child button')].find(b=>b.textContent==='Settle paper').click()`);await until(`document.querySelector('#paper-orders tbody tr').cells[1].textContent.startsWith('settled')`);
 await evaluate(`document.querySelector('#paper-orders tbody tr select').value='loss';document.querySelector('#paper-orders tbody tr input').value='Fixture stat correction';[...document.querySelectorAll('#paper-orders tbody tr:first-child button')].find(b=>b.textContent==='Correct paper result').click()`);await until(`document.querySelector('#paper-orders tbody tr').cells[3].textContent.includes('loss')`);
 await toolTab('history');await set('history-filter-event','missing');assert.equal(await evaluate(`document.querySelectorAll('#import-history-chart circle').length`),0);await set('history-filter-event','');assert.ok(await evaluate(`document.querySelectorAll('#import-history-chart circle').length>=1`));
 await toolTab('alerts');await set('alert-limit','2');await click('alert-auto');await click('alert-start');await until(`document.getElementById('alert-mode-status').textContent.includes('Automatic checks active')`);
 await evaluate(`Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))`);await until(`document.getElementById('alert-pause').disabled===true`);await evaluate(`delete document.hidden`);
 await toolTab('rules');await set('rule-review-days','30');await evaluate(`document.getElementById('rule-review-form').requestSubmit()`);await until(`document.getElementById('tools-message').textContent==='Review-age preference saved.'`);
 await toolTab('exposure');await set('exposure-limit','1');await set('exposure-share-limit','50');await evaluate(`document.getElementById('exposure-limits-form').requestSubmit()`);await until(`document.getElementById('tools-message').textContent==='Advisory exposure preferences saved.'`);
 await toolTab('paper');await evaluate(`document.getElementById('paper-form').requestSubmit()`);await until(`document.querySelectorAll('#paper-orders tbody tr').length===3`);await evaluate(`document.querySelector('#paper-orders tbody tr button').click()`);await until(`document.querySelector('#paper-orders tbody tr').cells[1].textContent.startsWith('queued')`);
 await evaluate(`document.querySelector('#paper-orders tbody tr input').value='4';window.__normalFetch=window.fetch;window.__dropPaperReply=true;window.fetch=async(input,init)=>{const response=await window.__normalFetch(input,init);if(window.__dropPaperReply&&String(input)==='/api/tools'&&init&&JSON.parse(init.body).type==='paper.fill'){window.__dropPaperReply=false;await response.clone().json();throw new TypeError('Fixture response lost after commit');}return response;}`);
 await evaluate(`[...document.querySelectorAll('#paper-orders tbody tr:first-child button')].find(b=>b.textContent==='Simulate fill').click()`);await until(`document.getElementById('tools-message').textContent.includes('Fixture response lost')`);
 await evaluate(`[...document.querySelectorAll('#paper-orders tbody tr:first-child button')].find(b=>b.textContent==='Simulate fill').click()`);await until(`document.querySelector('#paper-orders tbody tr').cells[1].textContent.startsWith('partial')`);
 assert.equal(await evaluate(`fetch('/api/tools').then(r=>r.json()).then(data=>data.state.paper[0].fills.length)`),1,'retrying a lost partial-fill response must not fill twice');await evaluate(`window.fetch=window.__normalFetch;delete window.__normalFetch`);
 await toolTab('exposure');assert.equal(await evaluate(`document.getElementById('exposure-warnings').hidden`),false);
 await toolTab('paper');await evaluate(`[...document.querySelectorAll('#paper-orders tbody tr:first-child button')].find(b=>b.textContent==='Cancel').click()`);await until(`document.querySelector('#paper-orders tbody tr').cells[1].textContent.startsWith('canceled')`);await evaluate(`document.querySelector('#paper-orders tbody tr select').value='push';[...document.querySelectorAll('#paper-orders tbody tr:first-child button')].find(b=>b.textContent==='Settle paper').click()`);await until(`document.querySelector('#paper-orders tbody tr').cells[1].textContent.startsWith('settled')`);
 await click('paper-reconcile');await until(`document.getElementById('paper-reconcile-status').textContent.startsWith('Reconciled 3')`);
 const downloads=path.join(root,'downloads');await fs.mkdir(downloads);await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});await evaluate(`document.getElementById('tools-backup-export').closest('details').open=true`);await click('tools-backup-export');
 const exported=await poll(async()=>{try{return JSON.parse(await fs.readFile(path.join(downloads,'pogepicks-research-tools-backup.json'),'utf8'));}catch{return null;}},'research backup download');assert.equal(exported.state.paper.length,3);assert.equal(JSON.stringify(exported).includes('test_1234567890123456'),false);
 await toolTab('profiles');const activeId=await evaluate(`fetch('/api/tools').then(r=>r.json()).then(data=>data.state.activeProfileId)`);await set('profile-select',activeId,'change');await set('profile-name','Changed after backup');await evaluate(`document.getElementById('profile-form').requestSubmit()`);await until(`document.getElementById('tools-active-profile').textContent.startsWith('Changed after backup')`);
 await evaluate(`(()=>{const transfer=new DataTransfer();transfer.items.add(new File([${JSON.stringify(JSON.stringify(exported))}],'research-backup.json',{type:'application/json'}));const n=document.getElementById('tools-backup-file');n.files=transfer.files;n.dispatchEvent(new Event('change',{bubbles:true}));})()`);await click('tools-backup-preview');await until(`document.getElementById('tools-backup-status').textContent.includes('paperOrders: 3')`);assert.equal(await evaluate(`document.getElementById('tools-backup-restore').disabled`),true);
 await click('tools-backup-confirm');await click('tools-backup-restore');await until(`document.getElementById('tools-message').textContent.startsWith('Research tools restored.')`);assert.match(await text('tools-active-profile'),/^My books/);
 const afterRestore=await evaluate(`fetch('/api/tools').then(r=>r.json())`);assert.equal(afterRestore.state.budget.used,exported.state.budget.used);assert.equal(afterRestore.alerts.active,false);assert.equal(afterRestore.state.paper.length,3);
 await toolTab('paper');await click('paper-prune');await until(`document.querySelectorAll('#paper-orders tbody tr').length===0`);await click('tools-backup-preview');await until(`document.getElementById('tools-backup-status').textContent.includes('paperOrders: 3')`);await click('tools-backup-confirm');await click('tools-backup-restore');await until(`document.querySelectorAll('#paper-orders tbody tr').length===3`);
 for(const width of [390,320]){await device(width,900);for(const tab of ['profiles','rules','alerts','exposure','history','paper']){await toolTab(tab);const size=await evaluate(`({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`);assert.ok(size.scroll<=size.viewport+1,`tools ${tab} ${width}: ${JSON.stringify(size)}`);}}
 await toolTab('alerts');await screenshot('research-tools-mobile');
 await device(1440,1100);await go('settings');await click('nba-api-check');await until(`document.getElementById('nba-api-status').textContent.startsWith('Local NBA API available')`);assert.ok(Number(await text('nba-api-resources'))>0);
 await evaluate(`document.getElementById('nba-api-test-form').requestSubmit()`);await until(`document.querySelectorAll('#nba-api-recent li').length===2`);assert.match(await text('nba-api-result'),/ESPN/);
 await click('nba-api-export');const nbaExport=await poll(async()=>{try{return JSON.parse(await fs.readFile(path.join(downloads,'pogepicks-nba-data.json'),'utf8'));}catch{return null;}},'NBA response export');assert.equal(nbaExport.league,'NBA');assert.equal(nbaExport.data.games.length,2);assert.equal(JSON.stringify(nbaExport).includes('test_1234567890123456'),false);
 await evaluate(`window.__nbaNormalFetch=window.fetch;window.fetch=(input,init)=>String(input).startsWith('/api/v1/nba/teams/')?Promise.resolve(Response.json({error:{message:'Fixture NBA source unavailable'}},{status:502})):window.__nbaNormalFetch(input,init);document.getElementById('nba-api-test-form').requestSubmit()`);await until(`document.getElementById('nba-api-result').textContent==='Fixture NBA source unavailable'`);assert.equal(await evaluate(`document.getElementById('nba-api-export').disabled`),true);assert.equal(await evaluate(`document.querySelectorAll('#nba-api-recent li').length`),0);
 await evaluate(`window.fetch=window.__nbaNormalFetch;delete window.__nbaNormalFetch;document.getElementById('nba-api-test-form').requestSubmit()`);await until(`document.querySelectorAll('#nba-api-recent li').length===2`);
 await evaluate(`document.getElementById('nba-api-resource-list').closest('details').open=true`);await screenshot('nba-api-desktop');
 for(const width of [768,390,320]){await device(width,1000);const size=await evaluate(`({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`);assert.ok(size.scroll<=size.viewport+1,`NBA API settings ${width}: ${JSON.stringify(size)}`);}
 await screenshot('nba-api-mobile');
 await set('reading-size','large','change');assert.equal(await evaluate(`getComputedStyle(document.body).fontSize`),'18px');await call('Page.reload');await until(`document.documentElement.dataset.reading==='large'`);await until(`document.body.dataset.activeWorkspace==='settings'`);const largeSize=await evaluate(`({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`);assert.ok(largeSize.scroll<=largeSize.viewport+1,`large reading layout: ${JSON.stringify(largeSize)}`);await set('reading-size','comfortable','change');
 await device(1440,1100);await go('generator');assert.equal(await evaluate(`document.body.dataset.activeWorkspace`),'generator');
 await evaluate(`document.querySelector('[data-generator-mode="manual"]').click()`);await until(`!document.getElementById('generator-manual-submit').disabled`);await set('generator-player','espn:654321','change');await evaluate(`document.getElementById('generator-manual-form').requestSubmit()`);await until(`document.getElementById('generator-status').textContent.startsWith('Experimental research candidates are ready')`);
 assert.match(await text('generator-summary'),/^1 experimental/);assert.match(await text('generator-cards'),/Second Athlete/);await evaluate(`document.querySelector('#generator-cards details').open=true`);await until(`document.querySelectorAll('#generator-cards [data-chart-index]').length===20`);await screenshot('generator-manual-desktop');
 await click('generator-export');const generatorExport=await poll(async()=>{try{return JSON.parse(await fs.readFile(path.join(downloads,'pogepicks-nba-research.json'),'utf8'));}catch{return null;}},'generator evidence export');assert.equal(generatorExport.calibrated,false);assert.equal(generatorExport.shortlist.length,1);assert.equal(generatorExport.shortlist[0].model.training.games,40);assert.equal(JSON.stringify(generatorExport).includes('test_1234567890123456'),false);
 await set('generator-line','999','change');await evaluate(`document.getElementById('generator-manual-form').requestSubmit()`);await until(`document.getElementById('generator-status').textContent.startsWith('No line passed')`);assert.match(await text('generator-summary'),/^0 experimental/);assert.match(await text('generator-cards'),/lower model-rate bound/);
 await evaluate(`document.querySelector('[data-generator-mode="live"]').click()`);await click('generator-load-events');await until(`!document.getElementById('generator-live-submit').disabled`);await set('generator-fee','0','change');await evaluate(`document.getElementById('generator-live-form').requestSubmit()`);await until(`!document.getElementById('generator-results').hidden`);assert.match(await text('generator-summary'),/^0 experimental/);assert.match(await text('generator-cards'),/Strict mode/);
 await go('tools');await toolTab('rules');await click('strict-rules');await until(`document.getElementById('tools-message').textContent==='Comparison rule mode saved.'`);await go('generator');await evaluate(`document.getElementById('generator-live-form').requestSubmit()`);await until(`document.getElementById('generator-status').textContent.startsWith('Experimental research candidates are ready')`);assert.match(await text('generator-summary'),/^1 experimental/);
 await evaluate(`document.querySelector('#generator-cards details').open=true`);await until(`document.querySelectorAll('#generator-cards [data-chart-index]').length===20`);await screenshot('generator-live-desktop');
 // Filters operate only on already assessed evidence; missing probabilities stay unavailable.
 await evaluate(`document.getElementById('generator-assessed').open=true;window.__filterFetch=window.fetch;window.__filterRequests=0;window.fetch=(...args)=>{window.__filterRequests++;return window.__filterFetch(...args);}`);
 const assessedCount=await evaluate(`document.querySelectorAll('#generator-other tbody tr').length`);assert.equal(assessedCount,6);
 assert.match(await text('generator-other'),/Experimental probability/);await set('line-team','BOS','change');assert.equal(await evaluate(`document.querySelectorAll('#generator-other tbody tr').length`),2);assert.match(await text('generator-other'),/Opponent Guard/);
 await click('line-reset');await set('line-min-odds','-105');await set('line-max-odds','-105');assert.equal(await evaluate(`document.querySelectorAll('#generator-other tbody tr').length`),3);
 await set('line-min-probability','50');assert.equal(await evaluate(`document.querySelectorAll('#generator-other tbody tr').length`),1);assert.match(await text('generator-other'),/Second Athlete/);assert.match(await text('line-filter-count'),/Showing 1 of 6/);
 await set('line-max-probability','20');assert.match(await text('line-filter-count'),/Minimum probability/);await click('line-reset');await set('line-min-probability','0');assert.equal(await evaluate(`document.querySelectorAll('#generator-other tbody tr').length`),2);
 await set('line-min-odds','99');assert.match(await text('line-filter-count'),/American odds/);await click('line-reset');await set('line-search','no such player');assert.equal(await evaluate(`document.querySelectorAll('#generator-other tbody tr').length`),0);assert.match(await text('line-filter-count'),/No lines match/);
 await click('line-reset');await set('line-sort','probability-desc','change');assert.match(await evaluate(`document.querySelector('#generator-other tbody tr').textContent`),/Second Athlete/);assert.match(await evaluate(`document.querySelector('#generator-other tbody tr:last-child').textContent`),/Limited data/);
 assert.equal(await evaluate(`window.__filterRequests`),0);await evaluate(`window.fetch=window.__filterFetch`);await evaluate(`document.getElementById('generator-assessed').scrollIntoView({block:'start',behavior:'instant'})`);await screenshot('assessed-filters-desktop');
 for(const width of [768,390,320]){await device(width,900);const size=await evaluate(`({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`);assert.ok(size.scroll<=size.viewport+1,`assessed filters ${width}: ${JSON.stringify(size)}`);}
 await evaluate(`document.getElementById('generator-line-filters').scrollIntoView({block:'start',behavior:'instant'})`);await screenshot('assessed-filters-mobile');await device(1440,1100);await click('line-reset');

 await evaluate(`window.__normalNow=Date.now;Date.now=()=>window.__normalNow()+21*60000;document.dispatchEvent(new Event('visibilitychange'))`);await until(`document.querySelector('#generator-cards [data-generator-badge]').textContent.includes('expired')`);assert.match(await text('generator-other'),/Quote expired/);await set('line-status','eligible','change');assert.equal(await evaluate(`document.querySelectorAll('#generator-other tbody tr').length`),0);await click('line-reset');await evaluate(`Date.now=window.__normalNow;delete window.__normalNow`);
 await evaluate(`document.getElementById('generator-live-form').requestSubmit()`);await until(`document.getElementById('generator-status').textContent.startsWith('Experimental research candidates are ready')`);
 for(const width of [768,390,320]){await device(width,1000);await evaluate(`document.querySelector('#generator-cards details').open=true`);const size=await evaluate(`({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`);assert.ok(size.scroll<=size.viewport+1,`generator ${width}: ${JSON.stringify(size)}`);}
 await screenshot('generator-mobile');
 // Named-site workflows: switching controls never spends a price request.
 await device(390,900);await go('getting-started');
 await evaluate(`window.__sourceFetch=window.fetch;window.__priceLookups=0;window.fetch=async(input,init)=>{if(String(input).startsWith('/api/event-odds')||String(input)==='/api/nba-generator')window.__priceLookups++;return window.__sourceFetch(input,init);}`);
 await evaluate(`document.getElementById('odds-key-settings').open=false;document.querySelector('[data-help-action="connect"]').click()`);
 assert.equal(await evaluate(`document.body.dataset.activeWorkspace`),'odds');assert.equal(await evaluate(`document.activeElement.id`),'api-key-input');assert.equal(await evaluate(`document.getElementById('odds-key-settings').open`),true);
 await go('generator');await set('generator-books','custom:polymarket','change');assert.equal(await evaluate(`document.getElementById('bookmaker-preset').value`),'custom:polymarket');assert.equal(await evaluate(`document.getElementById('generator-results').hidden`),true);assert.equal(await evaluate(`window.__priceLookups`),0);
 await evaluate(`document.getElementById('generator-live-form').requestSubmit()`);await until(`document.getElementById('generator-status').textContent.includes('excluded by your active Book profile')`);
 await go('tools');await toolTab('profiles');const sourceProfileId=await evaluate(`fetch('/api/tools').then(r=>r.json()).then(d=>d.state.activeProfileId)`);await set('profile-select',sourceProfileId,'change');
 await evaluate(`document.getElementById('profile-book-summary').click();document.querySelector('#profile-book-options input[value="polymarket"]').click()`);assert.equal(await evaluate(`document.activeElement.value`),'polymarket');assert.match(await evaluate(`document.getElementById('profile-books').value`),/book1/);assert.match(await evaluate(`document.getElementById('profile-books').value`),/polymarket/);
 await evaluate(`document.getElementById('profile-form').requestSubmit()`);await until(`document.querySelector('#profile-list').textContent.includes('Polymarket')`);
 await go('generator');await evaluate(`document.getElementById('generator-live-form').requestSubmit()`);await until(`!document.getElementById('generator-results').hidden`);assert.match(await text('generator-price-scope'),/Returned sites: none/);assert.match(await text('generator-warnings'),/No other source was substituted/);assert.equal(await evaluate(`document.querySelectorAll('#generator-cards .generator-card').length`),0);
 await evaluate(`document.querySelector('#generator-cards [data-help-action="moneylines"]').click()`);assert.equal(await evaluate(`document.getElementById('market-select').value`),'h2h');const lookupCount=await evaluate(`window.__priceLookups`);await click('fetch-odds');await until(`document.querySelectorAll('.price-shopping-card').length===2`);assert.equal(await evaluate(`window.__priceLookups`),lookupCount+1);assert.match(await text('odds-footer'),/Polymarket/);assert.ok(await evaluate(`document.getElementById('price-cards').textContent.includes('Polymarket')`));assert.equal(await evaluate(`document.getElementById('price-cards').textContent.includes('Example Book')`),false);
 await go('generator');await set('generator-books','custom','change');await evaluate(`document.querySelector('#generator-source-options input[value="polymarket"]').click()`);assert.equal(await evaluate(`document.getElementById('generator-live-submit').disabled`),true);assert.match(await text('generator-source-note'),/at least one site/);assert.equal(await evaluate(`document.getElementById('bookmaker-custom').hidden`),false);
 await evaluate(`document.querySelector('#generator-source-options input[value="polymarket_us"]').click();document.querySelector('#generator-source-options input[value="polymarket"]').click()`);
 assert.deepEqual(await evaluate(`JSON.parse(localStorage.getItem('statedge_bookmakers_v167')).keys.sort()`),['polymarket','polymarket_us']);assert.ok(await evaluate(`window.__priceLookups`)>0);
 await call('Page.reload');await until(`document.body?.dataset.activeWorkspace==='generator'`);await until(`document.querySelectorAll('#generator-source-options input:checked').length===2`);assert.equal(await evaluate(`document.getElementById('bookmaker-preset').value`),'custom');
 await set('generator-books','us','change');await click('generator-load-events');await until(`!document.getElementById('generator-live-submit').disabled`);
 // A profile change while a reply is pending invalidates that old report.
 await evaluate(`window.__pendingFetch=window.fetch;window.__scanWaiting=false;window.fetch=async(input,init)=>{const response=await window.__pendingFetch(input,init);if(String(input)==='/api/nba-generator'){window.__scanWaiting=true;await new Promise(resolve=>window.__releaseScan=resolve);}return response;};document.getElementById('generator-live-form').requestSubmit()`);
 await until(`window.__scanWaiting`);await evaluate(`document.dispatchEvent(new CustomEvent('pogepicks:researchsettingschange',{detail:{profile:{name:'Changed fixture profile'}}}));window.__releaseScan()`);await until(`document.getElementById('generator-status').textContent.includes('changed during the scan')`);assert.equal(await evaluate(`document.getElementById('generator-results').hidden`),true);await evaluate(`window.fetch=window.__pendingFetch`);
 for(const width of [1440,768,390,320]){await device(width,900);for(const route of ['getting-started','generator','odds','tools']){await go(route);if(route==='tools')await toolTab('profiles');const size=await evaluate(`({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`);assert.ok(size.scroll<=size.viewport+1,`named sources/help ${route} ${width}: ${JSON.stringify(size)}`);}}
 await device(390,700);await go('getting-started');await screenshot('getting-started-mobile');await set('reading-size','large','change');await device(320,650);const helpSize=await evaluate(`document.documentElement.scrollWidth`);assert.ok(helpSize<=321);await evaluate(`window.scrollTo(0,document.documentElement.scrollHeight)`);await click('mobile-more');
 const menuBox=await evaluate(`(()=>{const r=document.getElementById('mobile-nav').getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:innerHeight};})()`);assert.ok(menuBox.top>=0&&menuBox.bottom<menuBox.height,JSON.stringify(menuBox));assert.equal(await evaluate(`document.getElementById('mobile-more').getAttribute('aria-expanded')`),'true');await screenshot('mobile-navigation');await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});assert.equal(await evaluate(`document.activeElement.id`),'mobile-more');
 await evaluate(`document.querySelector('.mobile-tabs a[href="#odds"]').click()`);assert.equal(await evaluate(`document.querySelector('.mobile-tabs [aria-current="page"]').hash`),'#odds');await evaluate(`document.getElementById('bookmaker-preset').scrollIntoView({block:'start',behavior:'instant'})`);const sourceBox=await evaluate(`(()=>{const r=document.getElementById('bookmaker-preset').getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:innerHeight};})()`);assert.ok(sourceBox.top>=0&&sourceBox.bottom<sourceBox.height-65,JSON.stringify(sourceBox));await screenshot('named-sources-mobile');
 await set('reading-size','comfortable','change');await device(1440,1100);await go('getting-started');await screenshot('getting-started-desktop');

 // Full-week choices include verified games without posted price-feed events.
 await go('generator');await click('generator-load-events');await until(`!document.getElementById('generator-load-events').disabled`);
 assert.match(await text('generator-games-note'),/3 verified games/);assert.match(await evaluate(`document.getElementById('generator-event').selectedOptions[0].textContent`),/20\d{2}/);assert.equal(await evaluate(`document.querySelectorAll('#generator-event optgroup').length`),3);assert.equal(await evaluate(`document.querySelectorAll('#generator-event optgroup option:disabled').length`),1);
 const unpricedDay=await evaluate(`(()=>{const label=document.querySelector('#generator-event optgroup option:disabled').parentElement.label;return [...document.getElementById('generator-day').options].find(o=>o.textContent.startsWith(label)).value;})()`);
 await set('generator-day',unpricedDay,'change');assert.equal(await evaluate(`document.getElementById('generator-live-submit').disabled`),true);assert.equal(await evaluate(`document.getElementById('generator-event').value`),'');assert.match(await text('generator-event'),/prices not posted/);
 await set('generator-day','all','change');await set('generator-event','weekevent123456','change');await click('generator-load-events');await until(`!document.getElementById('generator-load-events').disabled`);assert.equal(await evaluate(`document.getElementById('generator-event').value`),'weekevent123456','refresh preserves the chosen matchup');
 await set('generator-day',await evaluate(`document.getElementById('generator-day').options[1].value`),'change');assert.equal(await evaluate(`document.getElementById('generator-live-submit').disabled`),true);await set('generator-day','all','change');
 await go('odds');await until(`document.querySelectorAll('#schedule-items .schedule-item').length===3`);assert.ok(await evaluate(`document.querySelectorAll('#schedule-items .schedule-day').length>=7`));assert.match(await text('schedule-state'),/next 7 days/);await set('event-day',unpricedDay,'change');assert.equal(await evaluate(`document.getElementById('event-select').value`),'');assert.match(await text('event-days-note'),/0 with price-feed events/);await set('event-day','all','change');
 for(const width of [768,390,320]){await device(width,900);const widthNow=await evaluate(`document.documentElement.scrollWidth`);assert.ok(widthNow<=width+1,`weekly schedule ${width}: ${widthNow}`);}
 await evaluate(`document.getElementById('schedule-items').scrollIntoView({block:'start',behavior:'instant'})`);await screenshot('weekly-schedule-mobile');
 // An older NBA refresh failure must not erase a newly loaded NFL game list.
 await device(1440,1100);await evaluate(`window.__eventFetch=window.fetch;window.fetch=(input,init)=>{if(String(input).startsWith('/api/events?sport=basketball_nba')&&String(input).includes('refresh=1'))return new Promise((resolve,reject)=>window.__rejectOldEvents=()=>reject(Error('Old NBA failure fixture')));return window.__eventFetch(input,init);};document.getElementById('fetch-events').click()`);await until(`typeof window.__rejectOldEvents==='function'`);
 await evaluate(`document.querySelector('#sport-tabs [data-sport="NFL"]').click()`);await until(`document.getElementById('event-select').value==='eventnfl12345678'`);await evaluate(`window.__rejectOldEvents();window.fetch=window.__eventFetch`);await sleep(100);assert.equal(await evaluate(`document.getElementById('event-select').value`),'eventnfl12345678');assert.equal((await text('api-message')).includes('Old NBA failure fixture'),false);
 // A late price failure has the same protection after switching back to NBA.
 await evaluate(`document.querySelector('#sport-tabs [data-sport="NBA"]').click()`);await until(`document.getElementById('event-select').value==='exampleevent123456'`);
 await evaluate(`window.__priceFetch=window.fetch;window.fetch=(input,init)=>String(input).startsWith('/api/event-odds')?new Promise((resolve,reject)=>window.__rejectOldPrice=()=>reject(Error('Old price failure fixture'))):window.__priceFetch(input,init);document.getElementById('fetch-odds').click()`);await until(`typeof window.__rejectOldPrice==='function'`);await evaluate(`document.querySelector('#sport-tabs [data-sport="NFL"]').click()`);await until(`document.getElementById('event-select').value==='eventnfl12345678'`);await evaluate(`window.__rejectOldPrice();window.fetch=window.__priceFetch`);await sleep(100);assert.equal((await text('api-message')).includes('Old price failure fixture'),false);
 await go('roadmap');assert.equal(await evaluate(`document.querySelectorAll('#roadmap-next-six .roadmap-card').length`),6);assert.match(await text('roadmap-next-six'),/Saved research views/);
 assert.deepEqual(errors,[]);console.log('PASS: named Polymarket sources, source/profile conflicts, persistence, empty coverage, stale report invalidation, guided steps, mobile tabs/menu, assessed-line filters, weekly day groups/unpriced fixtures, refresh preservation/races, plus existing research tools at 320/390/768/1440px.');
 console.log('Browser screenshots:',shots);
 }catch(error){
 if(ws?.readyState===1&&call){
  try{
   const screenshot=await call('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(shots,'failure.png'),Buffer.from(screenshot.data,'base64'));
   console.error('Layout details:',await evaluate(`(()=>{const w=document.documentElement.clientWidth;return [...document.querySelectorAll('body *')].filter(n=>n.getBoundingClientRect().right>w+1&&!n.closest('[hidden],.table-scroller,.board-table-wrap,.team-score-scroll,table')).map(n=>({tag:n.tagName,id:n.id,cls:String(n.className),right:n.getBoundingClientRect().right,width:n.getBoundingClientRect().width,text:n.textContent.slice(0,65)})).slice(0,15);})()`));
  }catch{}
 }
 throw error;
}finally{
 ws?.close();await stop(browser);await stop(server);await fs.rm(root,{recursive:true,force:true});
}
