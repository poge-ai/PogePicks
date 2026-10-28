/** Portable, credential-free research backups and derived PAPER ledger reconciliation. */
import {emptyWorkbench,validateState,cleanProfile,cleanRule,cleanAlert,cleanQuote,filledCents,paperReturn,historyIdentity} from './workbench.mjs';
import {quoteContract,validPrice} from './markets.mjs';
const die=message=>{throw Object.assign(Error(message),{status:400});};
const str=(value,max=300)=>String(value??'').slice(0,max);
const integer=(value,min,max,label)=>{if(!Number.isSafeInteger(value)||value<min||value>max)die('Invalid '+label+'.');return value;};
const ident=value=>{if(typeof value!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(value)||['__proto__','constructor','prototype'].includes(value))die('Invalid record ID.');return value;};
const iso=value=>{if(typeof value!=='string'||!Number.isFinite(Date.parse(value)))die('Invalid record timestamp.');return new Date(value).toISOString();};
const list=(value,max,label)=>{if(!Array.isArray(value)||value.length>max)die('Invalid '+label+' list or count.');return value;};
function unique(items,label){const ids=new Set();for(const item of items){if(ids.has(item.id))die('Duplicate '+label+' ID.');ids.add(item.id);}return items;}
export function exposureWarnings(report,preferences={}){
 const warnings=[];
 if(preferences.exposureLimitCents>0&&report.totalCents>preferences.exposureLimitCents)warnings.push('Hypothetical open stake exceeds your advisory total limit.');
 if(preferences.groupSharePercent<100&&report.totalCents>0)for(const kind of ['event','team','participant']){
  const top=report[kind].find(g=>g.stakeCents>0&&!/^(unknown|unassigned|unspecified)/i.test(g.label));
  if(top&&100*top.stakeCents/report.totalCents>preferences.groupSharePercent)warnings.push(`${kind}: ${top.label} holds ${(100*top.stakeCents/report.totalCents).toFixed(1)}% of hypothetical open stake, above your advisory group limit.`);
 }
 return warnings;
}
export function auditPaper(orders,{now=Date.now()}={}){
 const issues=[],ids=new Set(),totals={openFilledCents:0,reservedCents:0,settledStakeCents:0,returnCents:0,profitCents:0};let fills=0;
 if(!Array.isArray(orders))return {valid:false,issues:['Paper ledger must be an array.'],totals,orders:0,fills};
 for(const order of orders){
  const label=String(order?.id||'Unknown ticket'),problem=message=>issues.push(`${label}: ${message}`);
  if(!order||ids.has(order.id)){problem('duplicate or missing order');continue;}ids.add(order.id);
  if(!Number.isSafeInteger(order.stakeCents)||order.stakeCents<1||order.stakeCents>100000000){problem('invalid requested stake');continue;}
  if(!Array.isArray(order.fills)||order.fills.length>200){problem('invalid fill count');continue;}
  if(!['preview','queued','partial','filled','rejected','canceled','settled'].includes(order.status))problem('invalid lifecycle status');
  if(!Number.isFinite(order.feePercent)||order.feePercent<0||order.feePercent>30)problem('invalid captured fee');
  const seen=new Set();let filled=0;
  for(const fill of order.fills){
   fills++;if(seen.has(fill.id))problem('duplicate fill ID');seen.add(fill.id);
   if(!Number.isSafeInteger(fill.stakeCents)||fill.stakeCents<1){problem('invalid fill stake');continue;}
   if(!validPrice(fill.price))problem('invalid fill price');
   if(!Number.isFinite(Date.parse(fill.at))||Date.parse(fill.at)<Date.parse(order.createdAt)||Date.parse(fill.at)>now+60000)problem('invalid fill time');
   filled+=fill.stakeCents;
  }
  if(filled>order.stakeCents)problem('fills exceed requested stake');
  if(order.status==='filled'&&filled!==order.stakeCents)problem('filled status does not match fill total');
  if(order.status==='partial'&&!(filled>0&&filled<order.stakeCents))problem('partial status does not match fill total');
  if(['preview','queued','rejected'].includes(order.status)&&filled!==0)problem('unfilled status contains fills');
  if(['filled','rejected','canceled','settled'].includes(order.status)&&!order.remainingClosed)problem('closed status has an open remainder');
  if(order.settlement){
   if(order.status!=='settled'||filled<=0||!['win','loss','push','void'].includes(order.settlement.outcome))problem('invalid settlement state');
   const expected=paperReturn(order,order.settlement.outcome);if(!Number.isSafeInteger(order.settlement.returnCents)||order.settlement.returnCents!==expected)problem('settlement return does not reconcile to fills and captured fee');
   totals.settledStakeCents+=filled;totals.returnCents+=expected;totals.profitCents+=expected-filled;
  }else{if(order.status==='settled')problem('settled order has no settlement');totals.openFilledCents+=filled;if(!order.remainingClosed&&['queued','partial'].includes(order.status))totals.reservedCents+=order.stakeCents-filled;}
 }
 return {valid:issues.length===0,issues,totals,orders:orders.length,fills};
}
export function canonicalWorkspace(value,{now=Date.now()}={}){
 validateState(value);const out=emptyWorkbench();out.revision=value.revision;
 out.profiles=unique(list(value.profiles,5,'profiles').map(cleanProfile),'profile');out.activeProfileId=out.profiles.some(p=>p.id===value.activeProfileId)?value.activeProfileId:'';
 out.rules=unique(list(value.rules,100,'rules').map(rule=>cleanRule(rule,iso(rule.reviewedAt))),'rule');
 out.alerts=unique(list(value.alerts,100,'alerts').map(alert=>({...cleanAlert(alert),lastTriggeredAt:alert.lastTriggeredAt?iso(alert.lastTriggeredAt):null,wasMatching:alert.wasMatching===true,lastObservedAt:alert.lastObservedAt?iso(alert.lastObservedAt):null,lastObservedPrice:alert.lastObservedPrice==null?null:cleanQuote({...alert.quote,price:alert.lastObservedPrice}).price})),'alert');
 out.notifications=unique(list(value.notifications,100,'notifications').map(n=>({id:ident(n.id),alertId:ident(n.alertId),label:str(n.label,100),at:iso(n.at),quote:cleanQuote(n.quote)})),'notification');
 let quoteCount=0;
 out.imports=unique(list(value.imports,10,'imports').map(item=>{
  if(item.rightsConfirmed!==true||!['import','backfill'].includes(item.kind)||!str(item.source).trim())die('Historical source and permission declaration are required.');
  const seen=new Map(),rows=[];for(const raw of list(item.rows,10000,'historical rows')){const q=cleanQuote({...raw,sourceKind:item.kind});if(!q.updatedAt||!q.observedAt||Date.parse(q.updatedAt)>Date.parse(q.observedAt)||Date.parse(q.observedAt)>now+60000)die('Invalid historical timestamp order.');const signature=historyIdentity(q);if(seen.has(signature)){if(seen.get(signature)!==q.price)die('Conflicting historical snapshots in backup.');continue;}seen.set(signature,q.price);rows.push(q);}
  quoteCount+=rows.length;if(quoteCount>10000)die('Historical backup exceeds 10,000 records.');
  return {id:ident(item.id),source:str(item.source),rightsConfirmed:true,kind:item.kind,importedAt:iso(item.importedAt),lastImportedAt:item.lastImportedAt?iso(item.lastImportedAt):null,rows,duplicates:integer(item.duplicates||0,0,1000000000,'duplicate count')};
 }),'import');
 out.paper=unique(list(value.paper,200,'paper orders').map(raw=>{
  const order={id:ident(raw.id),clientId:ident(raw.clientId),quote:cleanQuote(raw.quote),stakeCents:integer(raw.stakeCents,1,100000000,'paper stake'),minimumPrice:cleanQuote({...raw.quote,price:raw.minimumPrice}).price,delaySeconds:Number(raw.delaySeconds),feePercent:Number(raw.feePercent),feeKnown:raw.feeKnown===true,ruleSnapshot:raw.ruleSnapshot?cleanRule(raw.ruleSnapshot,iso(raw.ruleSnapshot.reviewedAt)):null,createdAt:iso(raw.createdAt),status:raw.status,remainingClosed:raw.remainingClosed===true,fills:list(raw.fills,200,'paper fills').map(f=>({id:ident(f.id),stakeCents:integer(f.stakeCents,1,100000000,'fill stake'),price:cleanQuote({...raw.quote,price:f.price}).price,at:iso(f.at),quoteUpdatedAt:f.quoteUpdatedAt?iso(f.quoteUpdatedAt):null,sourceKind:['live','manual','import','backfill'].includes(f.sourceKind)?f.sourceKind:'manual'})),settlement:null,events:[]};
  if(order.id!==order.clientId||!Number.isFinite(order.delaySeconds)||order.delaySeconds<0||order.delaySeconds>3600)die('Invalid paper identity/delay.');if(raw.readyAt)order.readyAt=iso(raw.readyAt);
  if(order.ruleSnapshot&&!(order.ruleSnapshot.sport===order.quote.sport&&order.ruleSnapshot.market===order.quote.market&&order.ruleSnapshot.bookmakerKey===order.quote.bookmakerKey&&order.ruleSnapshot.settlement===order.quote.settlement))die('Paper rule snapshot does not match its contract.');
  function settlement(s){if(!['win','loss','push','void'].includes(s.outcome))die('Invalid paper settlement.');const result={outcome:s.outcome,at:iso(s.at),returnCents:integer(s.returnCents,0,1000000000000,'paper return')};if(result.returnCents!==paperReturn(order,result.outcome))die('Paper settlement does not reconcile.');if(s.reason)result.reason=str(s.reason);if(s.correctedAt)result.correctedAt=iso(s.correctedAt);return result;}
  if(raw.settlement)order.settlement=settlement(raw.settlement);
  if(raw.settlementHistory)order.settlementHistory=list(raw.settlementHistory,20,'settlement history').map(settlement);
  order.events=list(raw.events,500,'paper events').map(e=>{const event={at:iso(e.at),type:str(e.type,40)};if(e.outcome)event.outcome=str(e.outcome,10);if(e.reason)event.reason=str(e.reason);if(e.stakeCents!=null)event.stakeCents=integer(e.stakeCents,1,100000000,'event stake');return event;});return order;
 }),'paper order');
 const audit=auditPaper(out.paper,{now});if(!audit.valid)die('Paper ledger failed reconciliation: '+audit.issues.slice(0,3).join('; '));
 const p=value.preferences||{};out.preferences={strictRules:p.strictRules===true,ruleReviewDays:Math.max(1,Math.min(365,Number(p.ruleReviewDays)||90)),exposureLimitCents:integer(p.exposureLimitCents||0,0,100000000,'exposure preference'),groupSharePercent:Math.max(1,Math.min(100,Number(p.groupSharePercent)||100))};
 const budget=value.budget||{};out.budget={day:typeof budget.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(budget.day)?budget.day:'',used:integer(budget.used||0,0,1000000000,'request usage'),limit:integer(budget.limit||0,0,500,'request limit'),epoch:integer(budget.epoch||0,0,1000000000,'budget epoch')};if(budget.nextAt)out.budget.nextAt=iso(budget.nextAt);
 out.audit=list(value.audit,300,'audit').map(e=>({revision:integer(e.revision,0,Number.MAX_SAFE_INTEGER,'audit revision'),at:iso(e.at),type:str(e.type,80)}));return out;
}
export function backupText(state,appVersion,at=new Date().toISOString()){return JSON.stringify({format:'pogepicks-research-tools',schema:1,appVersion,exportedAt:at,state:canonicalWorkspace(state)},null,2);}
export function parseBackup(input,{now=Date.now()}={}){
 if(typeof input!=='string'||input.length>20000000)die('Use a research backup under 20 MB.');let value;try{value=JSON.parse(input);}catch{die('Invalid backup JSON.');}
 if(value?.format!=='pogepicks-research-tools'||value.schema!==1)die('This is not a PogePicks research-tools backup.');const state=canonicalWorkspace(value.state,{now});return {state,summary:{profiles:state.profiles.length,rules:state.rules.length,alerts:state.alerts.length,datasets:state.imports.length,quotes:state.imports.reduce((n,x)=>n+x.rows.length,0),paperOrders:state.paper.length},exportedAt:iso(value.exportedAt)};
}
export function paperLedgerCsv(orders){
 const fields=['paper_id','status','sport','event_id','book','selection','side','line','requested_usd','filled_usd','captured_profit_fee_percent','fee_assumption_supplied','result','return_usd','profit_usd','fills','created_at'];
 const cell=value=>{let s=String(value??'');if(/^[\s]*[=+@-]/.test(s)&&!/^[-+]?\d+(\.\d+)?$/.test(s.trim()))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 return [fields,...orders.map(o=>{const filled=filledCents(o);return [o.id,o.status,o.quote.sport,o.quote.eventId,o.quote.bookmakerKey,o.quote.participant,o.quote.side,o.quote.point,o.stakeCents/100,filled/100,o.feePercent,o.feeKnown===true,o.settlement?.outcome,o.settlement?o.settlement.returnCents/100:'',o.settlement?(o.settlement.returnCents-filled)/100:'',o.fills.length,o.createdAt];})].map(row=>row.map(cell).join(',')).join('\r\n');
}
