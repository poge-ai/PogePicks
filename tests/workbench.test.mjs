import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {emptyWorkbench,applyWorkbench,cleanQuote,alertMatches,importHistory,exposureMap,historyCsv,netQuote} from '../public/workbench.mjs';
import {createWorkbenchStore} from '../lib/workbench-store.mjs';
import {createPriceAlerts} from '../lib/price-alerts.mjs';
const now='2026-10-28T18:00:00.000Z';
const quote={sport:'NBA',eventId:'fixture-event',market:'h2h',participant:'Chicago Bulls',side:'win',point:null,price:120,bookmakerKey:'examplebook',settlement:'h2h:2-way',updatedAt:now,observedAt:now};
const command=(state,type,payload,at=now)=>applyWorkbench(state,{type,payload},at);
test('profiles whitelist values, filter paper books and apply only assumed winning-profit commissions',()=>{
 let state=command(emptyWorkbench(),'profile.save',{id:'p',name:'My books',books:['examplebook'],fees:{examplebook:5},privateKey:'must-not-persist'}).state;
 assert.equal(Object.hasOwn(state.profiles[0],'privateKey'),false);assert.equal(netQuote(quote,state.profiles[0]).decimal,2.14);
 assert.throws(()=>command(state,'paper.preview',{clientId:'a',quote:{...quote,bookmakerKey:'excluded'},stake:10}),/excluded/);
 assert.throws(()=>command(state,'profile.save',{id:'p',name:'Bad',fees:{examplebook:-1}}));
 assert.throws(()=>cleanQuote({...quote,bookmakerKey:'__proto__'}));
});
test('settlement rules retain source and paper previews capture an immutable rule snapshot',()=>{
 let state=command(emptyWorkbench(),'rule.save',{id:'rule',sport:'NBA',market:'h2h',bookmakerKey:'examplebook',period:'regulation',overtime:'excluded',push:'refund',source:'Official policy reference',voids:'Postponed = void'}).state;
 state=command(state,'paper.preview',{clientId:'paper',quote,stake:10}).state;
 state=command(state,'rule.delete',{id:'rule'}).state;assert.equal(state.paper[0].ruleSnapshot.period,'regulation');assert.equal(state.rules.length,0);
});
test('alerts compare exact contracts and payout thresholds, excluding stale and unknown-time quotes',()=>{
 const state=command(emptyWorkbench(),'alert.save',{id:'a',quote,minimumPrice:110}).state,alert=state.alerts[0];
 assert.equal(alertMatches(alert,quote,Date.parse(now)),true);assert.equal(alertMatches(alert,{...quote,price:100},Date.parse(now)),false);
 for(const changed of [{eventId:'other'},{bookmakerKey:'other'},{side:'under'},{point:1},{settlement:'h2h:3-way'},{updatedAt:null},{updatedAt:'2026-10-28T17:00:00Z'}])assert.equal(alertMatches(alert,{...quote,...changed},Date.parse(now)),false);
 const first=command(state,'alert.observe',{quotes:[quote]}).state;assert.equal(first.notifications.length,1);assert.equal(command(first,'alert.observe',{quotes:[quote]}).state.notifications.length,1);
});
test('historical imports enforce provenance and timestamp ordering, deduplicate and remain explicitly imported',()=>{
 const csv=historyCsv([quote,quote]);const item=importHistory({csv,source:'Licensed CSV export, own account',rights:true},now);assert.equal(item.rows.length,1);assert.equal(item.duplicates,1);assert.equal(item.rows[0].sourceKind,'import');
 assert.throws(()=>importHistory({csv,source:'x',rights:false},now),/permission/);
 assert.throws(()=>importHistory({csv:historyCsv([{...quote,updatedAt:'2026-10-29T00:00:00Z'}]),source:'x',rights:true},now),/row 2/);
 assert.throws(()=>importHistory({csv:historyCsv([{...quote,price:0}]),source:'x',rights:true},now),/odds/);
 assert.match(historyCsv([{...quote,participant:'=HYPERLINK("bad")'}]),/'=HYPERLINK/);
});
test('paper workflow checks exact repricing, delay, stake and settlement without duplicate previews',()=>{
 let state=command(emptyWorkbench(),'paper.preview',{clientId:'paper',quote,stake:10,delaySeconds:10}).state;
 assert.equal(command(state,'paper.preview',{clientId:'paper',quote,stake:10,delaySeconds:10}).state.paper.length,1);
 assert.throws(()=>command(state,'paper.preview',{clientId:'paper',quote,stake:20}),/different/);
 state=command(state,'paper.queue',{id:'paper'}).state;assert.throws(()=>command(state,'paper.fill',{id:'paper',fillId:'f',quote}),/delay/);
 assert.throws(()=>command(state,'paper.fill',{id:'paper',fillId:'f',quote:{...quote,eventId:'wrong'}},'2026-10-28T18:01:00Z'),/same event/);
 state=command(state,'paper.fill',{id:'paper',fillId:'f',quote},'2026-10-28T18:01:00Z').state;
 state=command(state,'paper.settle',{id:'paper',outcome:'win'},'2026-10-28T20:00:00Z').state;assert.equal(state.paper[0].settlement.returnCents,2200);
 assert.throws(()=>command(state,'paper.settle',{id:'paper',outcome:'win'}),/unsettled/);
});
test('paper rejects worsened prices and exposure counts a multi-leg ticket once per shared group',()=>{
 let state=command(emptyWorkbench(),'paper.preview',{clientId:'p',quote,stake:10}).state;state=command(state,'paper.queue',{id:'p'}).state;state=command(state,'paper.fill',{id:'p',fillId:'f',quote:{...quote,price:-110}}).state;assert.equal(state.paper[0].status,'rejected');
 const report=exposureMap({orders:state.paper,combo:{stake:20,legs:[{...quote,line:null,eventId:'same'},{...quote,participant:'Other',line:3.5,eventId:'same',market:'spreads'}]}});
 assert.equal(report.totalCents,2000);assert.equal(report.event[0].stakeCents,2000);assert.equal(report.event[0].tickets,1);
});
test('private tool storage serializes updates and survives reopening without accepting malformed state',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-tools-'));try{
  const store=createWorkbenchStore({dir});await Promise.all([store.command({type:'alert.save',payload:{id:'a',quote,minimumPrice:110}},now),store.command({type:'alert.save',payload:{id:'b',quote,minimumPrice:115}},now)]);
  assert.equal((await createWorkbenchStore({dir}).read()).alerts.length,2);
  await fs.writeFile(path.join(dir,'research-tools.json'),'{bad');await assert.rejects(store.command({type:'alert.delete',payload:{id:'a'}}));assert.equal(await fs.readFile(path.join(dir,'research-tools.json'),'utf8'),'{bad');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('scheduled alert checks are serialized, interval-limited, budgeted and paused after restart',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-alerts-'));let clock=Date.parse(now),calls=0;
 try{
  const store=createWorkbenchStore({dir}),context={sport:'basketball_nba',eventId:'fixture-event',market:'h2h',books:'us',startsAt:'2026-10-29T18:00:00Z',outcomes:[quote]};
  const service=createPriceAlerts({store,now:()=>clock,resolveContext:()=>context,fetchQuotes:async()=>{calls++;return {outcomes:[quote]};}});
  const session=await service.start({context,limit:2});await Promise.allSettled([service.poll(session.sessionId),service.poll(session.sessionId)]);assert.equal(calls,1);assert.equal((await store.read()).budget.used,1);
  await assert.rejects(service.poll(session.sessionId),/interval/);clock+=60000;await service.poll(session.sessionId);clock+=60000;await assert.rejects(service.poll(session.sessionId),/budget/);assert.equal(calls,2);
  const restarted=createPriceAlerts({store,resolveContext:()=>context,fetchQuotes:async()=>{calls++;}});assert.equal((await restarted.status()).active,false);assert.equal((await restarted.status()).budget.used,2);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('recorded settlement signatures separate unlike books and group matching recorded terms',async()=>{
 const {ruleTerms}=await import('../public/workbench.mjs');const {marketOffers}=await import('../public/market-intelligence.mjs');
 const quotes=[{...quote,bookmakerKey:'one'},{...quote,bookmakerKey:'two'}];
 const base={sport:'NBA',market:'h2h',settlement:'h2h:2-way',period:'full_game',overtime:'included',push:'refund',voids:'Postponed void',reviewedAt:now};
 assert.equal(marketOffers(ruleTerms(quotes,[],{now:Date.parse(now)}),{now:Date.parse(now)}).offers.length,1);
 assert.equal(marketOffers(ruleTerms(quotes,[{...base,bookmakerKey:'one'},{...base,bookmakerKey:'two',overtime:'excluded'}],{now:Date.parse(now)}),{now:Date.parse(now)}).offers.length,2);
 assert.equal(marketOffers(ruleTerms(quotes,[{...base,bookmakerKey:'one'},{...base,bookmakerKey:'two'}],{now:Date.parse(now)}),{now:Date.parse(now)}).offers.length,1);
});
test('net payout comparison ranks assumed fee-adjusted prices within exact contracts',async()=>{
 const {feeComparisons}=await import('../public/workbench.mjs');const rows=feeComparisons([{...quote,updatedAt:new Date().toISOString(),bookmakerKey:'fee'},{...quote,updatedAt:new Date().toISOString(),bookmakerKey:'free',price:115}],{books:[],fees:{fee:30,free:0}});
 assert.equal(rows[0].bookmakerKey,'free');assert.equal(rows[0].netRank,1);assert.equal(rows[1].net.commission,30);
});
test('repeated imports from the same provenance merge without increasing observation counts',()=>{
 const payload={id:'first',csv:historyCsv([quote]),source:'Licensed export',rights:true};let state=command(emptyWorkbench(),'history.import',payload).state;
 const repeated=command(state,'history.import',{...payload,id:'second'});assert.equal(repeated.result.addedRows,0);assert.equal(repeated.state.imports.length,1);assert.equal(repeated.state.imports[0].rows.length,1);
});
test('partial fills use integer cents, reject overfills and replay fill IDs idempotently',()=>{
 let state=command(emptyWorkbench(),'paper.preview',{clientId:'partial',quote,stake:10}).state;state=command(state,'paper.queue',{id:'partial'}).state;
 const first={id:'partial',fillId:'first',quote,fillStake:3.33};state=command(state,'paper.fill',first).state;assert.equal(state.paper[0].status,'partial');assert.equal(exposureMap({orders:state.paper}).totalCents,1000);
 state=command(state,'paper.fill',first).state;assert.equal(state.paper[0].fills.length,1);
 assert.throws(()=>command(state,'paper.fill',{...first,fillStake:3.34}),/reused/);
 assert.throws(()=>command(state,'paper.fill',{id:'partial',fillId:'second',quote,fillStake:7}),/remaining/);
 state=command(state,'paper.fill',{id:'partial',fillId:'second',quote:{...quote,price:130},fillStake:6.67}).state;assert.equal(state.paper[0].status,'filled');
 state=command(state,'paper.settle',{id:'partial',outcome:'win'}).state;assert.equal(state.paper[0].settlement.returnCents,2267);
});
test('explicit rearming permits another notification while ordinary checks remain deduplicated',()=>{
 let state=command(emptyWorkbench(),'alert.save',{id:'a',quote,minimumPrice:100}).state;state=command(state,'alert.observe',{quotes:[quote]}).state;state=command(state,'alert.rearm',{id:'a'}).state;state=command(state,'alert.observe',{quotes:[quote]}).state;assert.equal(state.notifications.length,2);
});

test('strict comparison isolates unreviewed books and strict paper previews require matching captured/current rules',async()=>{
 const {ruleTerms}=await import('../public/workbench.mjs');const {marketOffers}=await import('../public/market-intelligence.mjs');
 assert.equal(marketOffers(ruleTerms([{...quote,bookmakerKey:'one'},{...quote,bookmakerKey:'two'}],[],{strict:true}),{now:Date.parse(now)}).offers.length,2);
 let state=command(emptyWorkbench(),'settings.save',{strictRules:true}).state;assert.throws(()=>command(state,'paper.preview',{clientId:'strict',quote,stake:10}),/complete matching/);
 const rule={id:'r',sport:'NBA',market:'h2h',bookmakerKey:'examplebook',period:'full_game',overtime:'included',push:'refund',voids:'Postponed void',source:'Reviewed policy'};
 state=command(state,'rule.save',rule).state;state=command(state,'paper.preview',{clientId:'strict',quote,stake:10}).state;
 state=command(state,'rule.save',{...rule,period:'regulation',overtime:'excluded'}).state;assert.throws(()=>command(state,'paper.queue',{id:'strict'}),/matching captured/);
});
test('canceling a partial remainder preserves only filled exposure and settlement corrections replace derived returns',()=>{
 let state=command(emptyWorkbench(),'paper.preview',{clientId:'p',quote,stake:10}).state;state=command(state,'paper.queue',{id:'p'}).state;state=command(state,'paper.fill',{id:'p',fillId:'f',quote,fillStake:4}).state;
 const before=exposureMap({orders:state.paper,research:[{entity:'Research only'}]});assert.equal(before.filledCents,400);assert.equal(before.reservedCents,600);assert.equal(before.researchLines,1);assert.equal(before.totalCents,1000);
 state=command(state,'paper.cancel',{id:'p'}).state;assert.equal(exposureMap({orders:state.paper}).totalCents,400);assert.equal(state.paper[0].fills.length,1);
 state=command(state,'paper.settle',{id:'p',outcome:'win'}).state;assert.equal(state.paper[0].settlement.returnCents,880);
 state=command(state,'paper.correct',{id:'p',outcome:'push',reason:'Fixture correction'}).state;assert.equal(state.paper[0].settlement.returnCents,400);assert.equal(state.paper[0].settlementHistory[0].returnCents,880);assert.equal(exposureMap({orders:state.paper}).totalCents,0);
 assert.throws(()=>command(state,'paper.correct',{id:'p',outcome:'loss',reason:''}),/reason/);
});
test('historical conflicts are rejected within files and against prior same-source snapshots',()=>{
 assert.throws(()=>importHistory({csv:historyCsv([quote,{...quote,price:130}]),source:'Licensed',rights:true},now),/Conflicting/);
 let state=command(emptyWorkbench(),'history.import',{id:'i',csv:historyCsv([quote]),source:'Licensed',rights:true}).state;
 assert.throws(()=>command(state,'history.import',{id:'j',csv:historyCsv([{...quote,price:130}]),source:'Licensed',rights:true}),/conflicts/);
});
test('history filters preserve source identity and distinguish imported and backfilled observations',async()=>{
 const {historicalRows}=await import('../public/workbench.mjs');let state=command(emptyWorkbench(),'history.import',{id:'i',csv:historyCsv([quote]),source:'Licensed',rights:true}).state;
 state=command(state,'history.import',{id:'b',csv:historyCsv([quote]),source:'Backfill',kind:'backfill',rights:true}).state;
 assert.equal(historicalRows(state,{source:'i',book:'example',market:'h2h'}).length,1);assert.equal(historicalRows(state,{source:'b'})[0].originKind,'backfill');assert.equal(historicalRows(state,{event:'not-this-game'}).length,0);
});
test('multiple profiles activate independently without changing captured paper fees',()=>{
 let state=emptyWorkbench();for(let i=0;i<5;i++)state=command(state,'profile.save',{id:'p'+i,name:'Profile '+i,fees:{examplebook:i}}).state;
 assert.equal(state.profiles.length,5);assert.throws(()=>command(state,'profile.save',{id:'six',name:'Too many'}),/limit/);
 state=command(state,'profile.activate',{id:'p2'}).state;state=command(state,'paper.preview',{clientId:'p',quote,stake:10}).state;
 state=command(state,'profile.activate',{id:'p4'}).state;assert.equal(state.paper[0].feePercent,2);assert.equal(state.activeProfileId,'p4');
});
test('rearming cannot bypass the shared interval and stale pause tokens cannot stop a newer session',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-alert-rearm-'));let clock=Date.parse(now),calls=0;
 try{const store=createWorkbenchStore({dir}),context={sport:'basketball_nba',eventId:'fixture-event',market:'h2h',books:'us',startsAt:'2026-10-29T18:00:00Z',outcomes:[quote]};const service=createPriceAlerts({store,now:()=>clock,resolveContext:()=>context,fetchQuotes:async()=>{calls++;return {outcomes:[quote]};}});
 const first=await service.start({context,limit:3});await service.poll(first.sessionId);const second=await service.start({context,limit:3});await service.pause(first.sessionId);assert.equal((await service.status()).active,true);await assert.rejects(service.poll(second.sessionId),/interval/);assert.equal(calls,1);clock+=60000;await service.poll(second.sessionId);assert.equal(calls,2);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
