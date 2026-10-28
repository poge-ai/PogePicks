import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {emptyWorkbench,applyWorkbench,reviewedRule,cleanQuote,feeComparisons,exposureMap,historyCsv,importHistory} from '../public/workbench.mjs';
import {auditPaper,canonicalWorkspace,backupText,parseBackup,paperLedgerCsv,exposureWarnings} from '../public/workbench-audit.mjs';
import {createWorkbenchStore} from '../lib/workbench-store.mjs';
import {createPriceAlerts} from '../lib/price-alerts.mjs';
const now=new Date().toISOString(),clock=Date.parse(now);
const quote={sport:'NBA',eventId:'fixture-event',market:'h2h',participant:'Chicago Bulls',side:'win',point:null,price:120,bookmakerKey:'examplebook',settlement:'h2h:2-way',updatedAt:now,observedAt:now};
const command=(state,type,payload,at=now)=>applyWorkbench(state,{type,payload},at).state;
function paperState(){let state=command(emptyWorkbench(),'profile.save',{id:'p',name:'Fees',fees:{examplebook:2}});state=command(state,'paper.preview',{clientId:'paper',quote,stake:10});state=command(state,'paper.queue',{id:'paper'});state=command(state,'paper.fill',{id:'paper',fillId:'fill',quote,fillStake:4});state=command(state,'paper.cancel',{id:'paper'});state=command(state,'paper.settle',{id:'paper',outcome:'win'});return state;}
test('crossing alerts require new observable crossings and respect cooldown without fabricating a crossing through a gap',()=>{
 let state=command(emptyWorkbench(),'alert.save',{id:'a',quote,minimumPrice:110,mode:'crossing',cooldownSeconds:60});
 const observe=(price,seconds,updated=true)=>{const at=new Date(clock+seconds*1000).toISOString();state=command(state,'alert.observe',{quotes:[{...quote,price,updatedAt:updated?at:null}]},at);};
 observe(120,0);assert.equal(state.notifications.length,1);observe(120,1);assert.equal(state.notifications.length,1);observe(100,10);observe(120,20);assert.equal(state.notifications.length,1,'crossing inside cooldown is suppressed');observe(100,65);observe(120,70);assert.equal(state.notifications.length,2);observe(100,80,false);observe(120,140);assert.equal(state.notifications.length,2,'unknown-time gap does not rearm a crossing');
});
test('review expiry and future review times cannot qualify as current policies',()=>{
 const rule={period:'full_game',overtime:'included',push:'refund',voids:'Postponed void',reviewedAt:new Date(clock-100*86400000).toISOString()};
 assert.equal(reviewedRule(rule,{now:clock,maxAgeDays:90}),false);assert.equal(reviewedRule(rule,{now:clock,maxAgeDays:120}),true);assert.equal(reviewedRule({...rule,reviewedAt:new Date(clock+3600000).toISOString()},{now:clock}),false);
});
test('advisory concentration warnings do not invent exposure for research-only lines or unknown team mappings',()=>{
 const report=exposureMap({orders:paperState().paper,research:[{entity:'Research'}],combo:{stake:20,legs:[{sport:'NBA',participant:'Bulls',market:'h2h',eventId:'game',line:null}]}});assert.equal(report.totalCents,2000);assert.equal(report.researchLines,1);
 const warnings=exposureWarnings(report,{exposureLimitCents:1000,groupSharePercent:50});assert.ok(warnings.some(w=>w.includes('total limit')));assert.ok(warnings.some(w=>w.includes('game')));assert.equal(exposureWarnings(report,{exposureLimitCents:0,groupSharePercent:100}).length,0);
});
test('canonical backups round-trip all six data areas, strip unrelated secret-like fields and reject changed paper arithmetic',()=>{
 let state=paperState();state=command(state,'rule.save',{id:'r',sport:'NBA',market:'h2h',bookmakerKey:'examplebook',period:'full_game',overtime:'included',push:'refund',voids:'Void policy',source:'Fixture policy'});state=command(state,'alert.save',{id:'a',quote,minimumPrice:110});state=command(state,'history.import',{id:'h',csv:historyCsv([quote]),rights:true,source:'Fixture licensed export'});
 state.privateKey='must-not-export';const backup=backupText(state,'1.10.5');assert.equal(backup.includes('must-not-export'),false);const parsed=parseBackup(backup);assert.equal(parsed.state.paper.length,1);assert.equal(parsed.state.rules.length,1);assert.equal(parsed.state.imports[0].rows.length,1);assert.equal(auditPaper(parsed.state.paper).valid,true);
 const bad=JSON.parse(backup);bad.state.paper[0].settlement.returnCents++;assert.throws(()=>parseBackup(JSON.stringify(bad)),/reconcile/);assert.throws(()=>parseBackup('{bad'),/JSON/);assert.throws(()=>parseBackup(JSON.stringify({ODDS_API_KEY:'not-a-backup'})),/not a PogePicks/);
});
test('paper reconciliation catches duplicate fills, overfills and changed returns; CSV has one monetary row per order',()=>{
 const state=paperState(),report=auditPaper(state.paper);assert.equal(report.valid,true);assert.equal(report.totals.settledStakeCents,400);assert.equal(report.totals.profitCents,470); // 4 * 1.2 * .98 = 4.704 profit, rounded to cents
 const duplicate=structuredClone(state.paper);duplicate[0].fills.push(duplicate[0].fills[0]);assert.equal(auditPaper(duplicate).valid,false);
 const altered=structuredClone(state.paper);altered[0].settlement.returnCents=999999;assert.equal(auditPaper(altered).valid,false);
 assert.equal(paperLedgerCsv(state.paper).split('\r\n').length,2);assert.match(paperLedgerCsv(state.paper),/paper_id/);
});
test('missing fee assumptions remain unranked rather than advertised as known zero fees',()=>{
 const rows=feeComparisons([{...quote,bookmaker:'Known',bookmakerKey:'known'},{...quote,bookmaker:'Unknown',bookmakerKey:'unknown',price:150}],{books:[],fees:{known:0}});
 assert.equal(rows.find(q=>q.bookmakerKey==='known').netRank,1);assert.equal(rows.find(q=>q.bookmakerKey==='unknown').netRank,null);assert.equal(rows.find(q=>q.bookmakerKey==='unknown').net.feeKnown,false);
});
test('historical exports retain source metadata and reimports keep the original reference',()=>{
 const csv=historyCsv([{...quote,sourceReference:'Licensed original',originKind:'backfill',importId:'h'}]);assert.match(csv,/sourceReference/);const imported=importHistory({csv,source:'Transferred export',rights:true},now);assert.equal(imported.rows[0].originalSourceReference,'Licensed original');assert.equal(imported.rows[0].originalOriginKind,'backfill');
});
test('identifiers and American prices reject silent truncation or ambiguous numeric notation',()=>{
 assert.equal(cleanQuote({...quote,eventId:'x'.repeat(95)}).eventId.length,95);assert.throws(()=>cleanQuote({...quote,eventId:'x'.repeat(101)}));assert.throws(()=>cleanQuote({...quote,price:'0x100'}));assert.throws(()=>cleanQuote({...quote,price:'1e3'}));assert.throws(()=>cleanQuote({...quote,updatedAt:'10/28/2026'}));
});
test('a retried paper preview cannot silently reuse its request ID for another book',()=>{
 const state=command(emptyWorkbench(),'paper.preview',{clientId:'preview',quote,stake:10});
 assert.equal(command(state,'paper.preview',{clientId:'preview',quote,stake:10}).paper.length,1);
 assert.throws(()=>command(state,'paper.preview',{clientId:'preview',quote:{...quote,bookmakerKey:'anotherbook'},stake:10}),/different contents/);
});
test('independent store instances serialize writes and restoring keeps request usage with a recovery copy',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-tools-lock-'));try{
  const a=createWorkbenchStore({dir}),b=createWorkbenchStore({dir});await Promise.all(Array.from({length:12},(_,i)=>(i%2?a:b).command({type:'alert.save',payload:{id:'a'+i,quote,minimumPrice:110}})));assert.equal((await a.read()).alerts.length,12);
  await a.transact(previous=>{const state=structuredClone(previous);state.budget={day:now.slice(0,10),used:4,limit:10,nextAt:now,epoch:0};state.revision++;return {state,result:null};});
  const backup=backupText(paperState(),'1.10.5'),restored=await a.restore(backup);assert.equal(restored.state.budget.used,4);assert.equal(restored.state.budget.epoch,1);assert.equal(restored.state.paper.length,1);assert.equal(parseBackup(await fs.readFile(path.join(dir,restored.recoveryFile),'utf8')).state.alerts.length,12);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('two alert controllers sharing storage cannot both consume a one-request budget',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-budget-lock-'));let calls=0;try{
  const context={sport:'basketball_nba',eventId:'fixture-event',market:'h2h',books:'us',startsAt:new Date(clock+86400000).toISOString(),outcomes:[quote]};const services=[0,1].map(()=>createPriceAlerts({store:createWorkbenchStore({dir}),resolveContext:()=>context,fetchQuotes:async()=>{calls++;return {outcomes:[quote]};}}));
  const sessions=await Promise.all(services.map(s=>s.start({context,limit:1})));await Promise.allSettled(services.map((s,i)=>s.poll(sessions[i].sessionId)));assert.equal(calls,1);assert.equal((await createWorkbenchStore({dir}).read()).budget.used,1);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('closed-paper pruning retains unsettled positions and repeated corrections are idempotent',()=>{
 let state=paperState();state=command(state,'paper.correct',{id:'paper',outcome:'push',reason:'Fixture revision'});const count=state.paper[0].settlementHistory.length;state=command(state,'paper.correct',{id:'paper',outcome:'push',reason:'Fixture revision'});assert.equal(state.paper[0].settlementHistory.length,count);
 state=command(state,'paper.preview',{clientId:'open',quote,stake:10});state=command(state,'paper.queue',{id:'open'});state=command(state,'paper.prune',{});assert.equal(state.paper.length,1);assert.equal(state.paper[0].id,'open');assert.equal(canonicalWorkspace(state).paper.length,1);
});
