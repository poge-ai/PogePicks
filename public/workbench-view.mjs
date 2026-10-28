import {emptyWorkbench,activeProfile,profileQuotes,netQuote,exposureMap,historyCsv,importHistory,historicalRows,ruleTerms,feeComparisons,cleanQuote,filledCents,LEAGUES,WIRE} from './workbench.mjs';
import {marketLabel,selectionLabel,quoteContract} from './markets.mjs';
import {usPrice} from './comparison.mjs';
import {parseSavedCombo,COMBO_KEY} from './combo.mjs';
import {parseBoard,BOARD_KEY} from './research-studio.mjs';
import {initImportedHistory} from './imported-history-view.mjs';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const money=cents=>(cents/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const id=()=>crypto.randomUUID();
const option=(value,label)=>{const node=el('option',label);node.value=value;return node;};
function table(target,heads,rows){const container=$(target);container.replaceChildren();if(!rows.length){container.append(el('p','Nothing saved yet.','helper-text'));return;}const t=el('table',undefined,'tools-table'),h=el('tr');for(const name of heads)h.append(el('th',name));const head=el('thead');head.append(h);t.append(head);const body=el('tbody');for(const cells of rows){const tr=el('tr');for(const value of cells){const td=el('td');td.append(value instanceof Node?value:document.createTextNode(String(value)));tr.append(td);}body.append(tr);}t.append(body);container.append(t);}
function download(text,name,type='text/csv;charset=utf-8'){const url=URL.createObjectURL(new Blob([text],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function initWorkbench({getMarket,navigate,onChange,onMarketResponse,onApplyProfile}={}){
 let state=emptyWorkbench(),session={active:false,budget:state.budget},busy=false,ready=false,activeTab='profiles',autoMonitor=false,pollTimer=null,editingProfileId='';
 const importChart=initImportedHistory();
 const message=text=>{$('tools-message').textContent=text;};
 const context=()=>{const m=getMarket();return m?{sport:WIRE[m.sport],eventId:m.eventId,market:m.market,books:m.books||'us'}:null;};
 const quoteKey=q=>JSON.stringify([quoteContract(q),q.bookmakerKey]);
 function quotes(){return getMarket()?.outcomes||[];}
 function selectedQuote(){
  const found=quotes().find(q=>quoteKey(q)===$('tools-quote').value);if(found)return cleanQuote(found);
  return cleanQuote({sport:$('manual-sport').value,eventId:$('manual-event').value,market:$('manual-market').value,participant:$('manual-participant').value,side:$('manual-side').value,point:$('manual-line').value,price:$('manual-price').value,bookmakerKey:$('manual-book').value,bookmaker:$('manual-book').value,settlement:$('manual-settlement').value,updatedAt:$('manual-time').value,observedAt:new Date().toISOString(),team:$('manual-team').value,sourceKind:'manual'});
 }
 function renderQuotes(){
  const select=$('tools-quote'),previous=select.value;select.replaceChildren(option('manual','Manual simulation quote (edit below)'));
  for(const q of quotes().slice(0,160))select.append(option(quoteKey(q),`${q.bookmaker} · ${q.participant} · ${selectionLabel(q)} · ${usPrice(q.price)}`));
  select.value=[...select.options].some(n=>n.value===previous)?previous:quotes().length?quoteKey(quotes()[0]):'manual';
  $('tools-loaded-market').textContent=getMarket()?`${getMarket().eventLabel||getMarket().eventId} · ${marketLabel(getMarket().sport,getMarket().market)}`:'No live market loaded. Open Line shopping to fetch quotes, or use a clearly labeled manual scenario.';
 }
 function schedule(){
  clearTimeout(pollTimer);pollTimer=null;if(!autoMonitor||!session.active)return;
  pollTimer=setTimeout(async()=>{if(busy){schedule();return;}try{await command('budget.poll',{sessionId:session.sessionId},'Scheduled price check completed.');}catch(error){autoMonitor=false;clearTimeout(pollTimer);message('Monitoring stopped: '+error.message);void reload();}},(session.intervalSeconds||60)*1000);
 }
 function button(label,run){const b=el('button',label,'action-btn outline');b.type='button';b.addEventListener('click',()=>{Promise.resolve().then(run).catch(error=>message(error.message));});return b;}
 async function command(type,payload={},success='Saved.'){
  if(busy)throw Error('Wait for the current action to finish.');busy=true;
  try{const response=await fetch('/api/tools',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,payload})});const data=await response.json();if(!response.ok)throw Error(data.error||'Research tools unavailable.');state=data.state;session=data.alerts;render();onChange?.();if(data.result?.response)onMarketResponse?.(data.result.response);message(typeof success==='function'?success(data.result):success);return data.result;}
  finally{busy=false;schedule();}
 }
 function submit(form,run){$(form).addEventListener('submit',event=>{event.preventDefault();Promise.resolve().then(run).catch(error=>message(error.message));});}
 function fillProfile(profile){editingProfileId=profile?.id||'';$('profile-name').value=profile?.name||'New profile';$('profile-region').value=profile?.region||'us';$('profile-books').value=profile?.books.join(', ')||'';$('profile-fees').value=Object.entries(profile?.fees||{}).map(([k,v])=>`${k}=${v}`).join('\n');$('profile-select').value=editingProfileId;$('profile-form').dataset.loaded='true';}
 function renderProfiles(){
  const current=activeProfile(state);$('tools-active-profile').textContent=current?`${current.name} · ${current.region} · ${current.books.length||'all returned'} books`:'No profile filter; all returned books are visible.';
  const selector=$('profile-select');selector.replaceChildren(option('','New profile'));for(const p of state.profiles)selector.append(option(p.id,p.name));selector.value=state.profiles.some(p=>p.id===editingProfileId)?editingProfileId:'';
  if(current&&!$('profile-form').dataset.loaded)fillProfile(current);
  table('profile-list',['Name','Books','Assumed profit commission','Action'],state.profiles.map(p=>{const actions=el('div',undefined,'tools-actions');actions.append(button('Activate',()=>command('profile.activate',{id:p.id})),button('Edit',()=>fillProfile(p)),button('Remove',()=>command('profile.delete',{id:p.id})));return [p.name,p.books.join(', ')||'All returned',Object.entries(p.fees).map(([b,r])=>`${b}: ${r}%`).join(' · ')||'None supplied',actions];}));
  table('profile-net-prices',['Selection / line','Book','Gross odds','Assumed profit fee','Net decimal','Net rank in exact contract'],feeComparisons(quotes(),current,state.rules,{strict:state.preferences?.strictRules===true}).map(q=>[`${q.participant} · ${selectionLabel(q)} · ${q.termsLabel}`,q.bookmaker,usPrice(q.price),`${q.net.commission}%`,q.net.decimal.toFixed(4),q.netRank]));
  $('profile-quote-count').textContent=`${profileQuotes(quotes(),current).length} of ${quotes().length} loaded quotes match this profile. Fees are personal assumptions on winning profit, not verified exchange billing.`;
 }
 function renderRules(){$('strict-rules').checked=state.preferences?.strictRules===true;table('rule-list',['Book / league','Market / outcome set','Reviewed terms','Source / time','Action'],state.rules.map(r=>[`${r.bookmakerKey} · ${r.sport}`,`${r.market} · ${r.settlement}`,`${r.period} · OT ${r.overtime} · Push ${r.push} · ${r.voids}`,`${r.source} · ${new Date(r.reviewedAt).toLocaleString()}`,button('Remove',()=>command('rule.delete',{id:r.id}))]));}
 function renderAlerts(){
  const b=session.budget||state.budget;$('alert-mode-status').textContent=autoMonitor?'Automatic checks active in this tab.':'Automatic checks are off; manual checks remain available.';$('alert-budget-status').textContent=`${session.active?'Armed':'Paused'} · ${b.used} / ${b.limit} scheduled request attempts used${b.day?' · UTC day '+b.day:''}${session.nextAt?' · Next eligible '+new Date(session.nextAt).toLocaleTimeString():''}`;
  $('alert-poll').disabled=!session.active;$('alert-pause').disabled=!session.active;
  table('alert-list',['Alert','Exact book / line','Minimum price','Last triggered','Action'],state.alerts.map(a=>[a.label,`${a.quote.bookmakerKey} · ${a.quote.participant} · ${selectionLabel(a.quote)}`,usPrice(a.minimumPrice),a.lastTriggeredAt?new Date(a.lastTriggeredAt).toLocaleString():'Not triggered',(()=>{const actions=el('div',undefined,'tools-actions');actions.append(button('Rearm',()=>command('alert.rearm',{id:a.id},'Alert rearmed for another qualifying quote.')),button('Remove',()=>command('alert.delete',{id:a.id})));return actions;})()]));
  table('alert-notifications',['Time','Alert','Observed price','Provider timestamp'],state.notifications.map(n=>[new Date(n.at).toLocaleString(),n.label,usPrice(n.quote.price),n.quote.updatedAt]));
 }
 function renderExposure(){
  let combo=null,research=[];try{combo=parseSavedCombo(localStorage.getItem(COMBO_KEY));research=parseBoard(localStorage.getItem(BOARD_KEY));}catch{}
  const report=exposureMap({orders:state.paper,combo:$('exposure-combo').checked?combo:null,research});
  $('exposure-breakdown').textContent=`Filled ${money(report.filledCents)} · Reserved ${money(report.reservedCents)} · Unsubmitted combo ${money(report.scenarioCents)} · ${report.researchLines} research lines have no assigned stake.`;
  $('exposure-total').textContent=`${money(report.totalCents)} hypothetical open/reserved stake across ${report.tickets} tickets`;
  for(const kind of ['event','team','participant']){const section=$('exposure-'+kind).parentElement;section.hidden=$('exposure-group').value!=='all'&&$('exposure-group').value!==kind;table('exposure-'+kind,['Group','Shared hypothetical stake','Share of open stake','Tickets'],report[kind].map(g=>[g.label,g.stakeCents?money(g.stakeCents):g.unassignedLines?'Unassigned':money(0),report.totalCents?`${(100*g.stakeCents/report.totalCents).toFixed(1)}%`:'—',`${g.tickets} tickets${g.unassignedLines?' · '+g.unassignedLines+' research lines':''}`]));}
 }
 function renderHistory(){
  table('history-datasets',['Source / origin','Imported','Quotes','Actions'],state.imports.map(item=>{const actions=el('div',undefined,'tools-actions');actions.append(button('Export CSV',()=>download(historyCsv(item.rows),'pogepicks-imported-history.csv')),button('Remove',()=>command('history.delete',{id:item.id})));return [`${item.source} · ${item.kind}`,new Date(item.importedAt).toLocaleString(),`${item.rows.length} · ${item.duplicates} duplicates skipped`,actions];}));
  const selector=$('history-filter-source'),old=selector.value;selector.replaceChildren(option('all','All imported sources'));for(const item of state.imports)selector.append(option(item.id,item.source));if([...selector.options].some(o=>o.value===old))selector.value=old;
  const rows=historicalRows(state,{source:selector.value,book:$('history-filter-book').value,event:$('history-filter-event').value,market:$('history-filter-market').value}).sort((a,b)=>a.observedAt.localeCompare(b.observedAt));
  table('history-imported',['Source / origin','League','Event','Book','Selection','Price','Quote time','Observation time'],rows.slice(-100).map(q=>[`${q.sourceReference} · ${q.originKind}`,q.sport,q.eventId,q.bookmaker,`${q.participant} ${selectionLabel(q)}`,usPrice(q.price),q.updatedAt,q.observedAt]));importChart.update(rows);

 }
 function renderPaper(){
  table('paper-orders',['Paper ticket','Status / delay','Hypothetical stake','Assumed result','Actions'],state.paper.map(order=>{
   const actions=el('div',undefined,'tools-actions');
   if(order.status==='preview')actions.append(button('Queue simulation',()=>command('paper.queue',{id:order.id},'Paper order queued. No real order was sent.')));
   if(['queued','partial'].includes(order.status)&&!order.remainingClosed){const size=el('input');size.type='number';size.min='0.01';size.step='0.01';size.max=String((order.stakeCents-filledCents(order))/100);size.value=size.max;size.setAttribute('aria-label','Simulated fill stake in USD');actions.append(size,button('Simulate fill',()=>command('paper.fill',{id:order.id,quote:selectedQuote(),fillId:id(),fillStake:Number(size.value)},'Paper fill evaluated against your supplied quote.')));}
   if(['preview','queued','partial'].includes(order.status)&&!order.remainingClosed)actions.append(button('Cancel',()=>command('paper.cancel',{id:order.id})));
   if(filledCents(order)&&!order.settlement){const select=el('select');select.setAttribute('aria-label','Paper settlement result');for(const result of ['win','loss','push','void'])select.append(option(result,result));actions.append(select,button('Settle paper',()=>command('paper.settle',{id:order.id,outcome:select.value},'Paper result recorded; no account balance was changed.')));}
   if(order.settlement){const result=el('select');result.setAttribute('aria-label','Corrected paper result');for(const value of ['win','loss','push','void'])result.append(option(value,value));result.value=order.settlement.outcome;const reason=el('input');reason.placeholder='Reason for correction';reason.setAttribute('aria-label','Reason for paper settlement correction');actions.append(result,reason,button('Correct paper result',()=>command('paper.correct',{id:order.id,outcome:result.value,reason:reason.value})));}
   return [`${order.quote.participant} · ${selectionLabel(order.quote)} · ${usPrice(order.quote.price)} · ${order.quote.bookmaker}`,`${order.status}${order.readyAt?' · ready '+new Date(order.readyAt).toLocaleTimeString():''}`,`${money(order.stakeCents)} · ${money(filledCents(order))} filled`,order.settlement?`${order.settlement.outcome} · return ${money(order.settlement.returnCents)} · profit ${money(order.settlement.returnCents-filledCents(order))}`:'Unsettled',actions];
  }));
 }
 function render(){renderQuotes();renderProfiles();renderRules();renderAlerts();renderExposure();renderHistory();renderPaper();}
 for(const b of document.querySelectorAll('[data-tool-tab]'))b.addEventListener('click',()=>{
  activeTab=b.dataset.toolTab;for(const tab of document.querySelectorAll('[data-tool-tab]'))tab.setAttribute('aria-pressed',String(tab===b));for(const panel of document.querySelectorAll('[data-tool-panel]'))panel.hidden=panel.dataset.toolPanel!==activeTab;
 });
 for(const sport of LEAGUES)$('manual-sport').append(option(sport,sport));$('manual-time').value=new Date().toISOString();
 $('manual-copy-loaded').addEventListener('click',()=>{try{const q=selectedQuote();for(const [field,value] of Object.entries({sport:q.sport,event:q.eventId,market:q.market,participant:q.participant,side:q.side,line:q.point??'',price:q.price,book:q.bookmakerKey,settlement:q.settlement,time:q.updatedAt||new Date().toISOString(),team:q.team}))$('manual-'+field).value=value;$('tools-quote').value='manual';$('manual-quote-editor').open=true;}catch(error){message(error.message);}});
 submit('profile-form',()=>{const fees={};for(const line of $('profile-fees').value.split(/\r?\n/).filter(s=>s.trim())){const [book,fee]=line.split('=');if(!book||fee===undefined)throw Error('Enter fees as book_id=percentage, one per line.');fees[book.trim()]=Number(fee);}return command('profile.save',{id:editingProfileId||id(),name:$('profile-name').value,region:$('profile-region').value,books:$('profile-books').value.split(',').map(s=>s.trim()).filter(Boolean),fees}).then(profile=>{fillProfile(profile);renderProfiles();});});
 $('profile-select').addEventListener('change',()=>fillProfile(state.profiles.find(p=>p.id===$('profile-select').value)));
 $('profile-apply').addEventListener('click',()=>{const p=activeProfile(state);if(!p){message('Save and activate a profile first.');return;}onApplyProfile?.(p);});
 $('strict-rules').addEventListener('change',()=>command('settings.save',{strictRules:$('strict-rules').checked},'Comparison rule mode saved.').catch(e=>message(e.message)));
 for(const name of ['history-filter-source','history-filter-book','history-filter-event','history-filter-market'])$(name).addEventListener(name==='history-filter-source'?'change':'input',renderHistory);
 submit('rule-form',()=>{const q=selectedQuote();return command('rule.save',{id:id(),sport:q.sport,market:q.market,bookmakerKey:q.bookmakerKey,settlement:q.settlement,period:$('rule-period').value,overtime:$('rule-overtime').value,push:$('rule-push').value,voids:$('rule-void').value,source:$('rule-source').value},'Rules saved as your reviewed source, not an app-certified sportsbook policy.');});
 submit('alert-form',()=>command('alert.save',{id:id(),label:$('alert-label').value,quote:selectedQuote(),minimumPrice:Number($('alert-price').value)},'Alert saved. Check loaded quotes or explicitly arm a bounded session.'));
 $('alert-check').addEventListener('click',()=>command('alert.check',{context:context()},'Loaded quotes checked without a new provider request.').catch(e=>message(e.message)));
 $('alert-start').addEventListener('click',()=>command('budget.start',{context:context(),limit:Number($('alert-limit').value),intervalSeconds:Number($('alert-interval').value)},'Budget armed. Automatic checks require the checkbox and stop if this page closes.').then(()=>{autoMonitor=$('alert-auto').checked;schedule();renderAlerts();}).catch(e=>message(e.message)));
 $('alert-poll').addEventListener('click',()=>command('budget.poll',{sessionId:session.sessionId},'One bounded price check completed.').catch(e=>message(e.message)));
 $('alert-pause').addEventListener('click',()=>{autoMonitor=false;clearTimeout(pollTimer);command('budget.pause',{},'Alert session paused. An already-sent request may complete.').catch(e=>message(e.message));});
 $('exposure-combo').addEventListener('change',renderExposure);$('exposure-group').addEventListener('change',renderExposure);
 async function historyInput(){const file=$('history-file').files[0];if(file&&file.size>1_500_000)throw Error('CSV must be under 1.5 MB.');return {csv:file?await file.text():$('history-paste').value,source:$('history-source').value,rights:$('history-rights').checked,kind:$('history-origin').value};}
 $('history-preview').addEventListener('click',async()=>{try{const preview=importHistory(await historyInput(),new Date().toISOString());$('history-preview-status').textContent=`Valid: ${preview.rows.length} unique quotes, ${preview.duplicates} repeated rows skipped. Nothing imported yet.`;}catch(error){$('history-preview-status').textContent=error.message;}});
 submit('history-form',async()=>command('history.import',{id:id(),...await historyInput()},result=>`${result.addedRows} quotes added; repeated snapshots from this same source are merged without double counting.`));
 $('history-template').addEventListener('click',()=>download(historyCsv([]),'pogepicks-history-template.csv'));
 submit('paper-form',()=>command('paper.preview',{clientId:id(),quote:selectedQuote(),stake:Number($('paper-stake').value),minimumPrice:$('paper-min-price').value,delaySeconds:Number($('paper-delay').value)},'Paper preview saved. Queue it explicitly to simulate execution.'));
 async function pauseForVisibility(){
  if(!autoMonitor)return;autoMonitor=false;clearTimeout(pollTimer);
  try{const response=await fetch('/api/tools',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,body:JSON.stringify({type:'budget.pause',payload:{sessionId:session.sessionId}})});const data=await response.json();if(response.ok){if(data.state.revision>=state.revision)state=data.state;session=data.alerts;renderAlerts();message('Automatic checks paused while this page is hidden. Arm explicitly to resume.');}}catch{message('Automatic checks stopped in this page. An in-flight request may finish.');}
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)void pauseForVisibility();});window.addEventListener('pagehide',()=>{void pauseForVisibility();});
 document.addEventListener('pogepicks:workspacechange',event=>{if(event.detail.page==='tools'){renderQuotes();renderExposure();}});
 async function reload(){try{const response=await fetch('/api/tools');const data=await response.json();if(!response.ok)throw Error(data.error);state=data.state;session=data.alerts;ready=true;render();onChange?.();}catch(error){message(error.message||'Research tools unavailable.');}}
 void reload();
 return {filterQuotes:input=>ready?ruleTerms(profileQuotes(input,activeProfile(state)),state.rules,{strict:state.preferences?.strictRules===true}):input,marketChanged:renderQuotes,reload,get state(){return state;}};
}
