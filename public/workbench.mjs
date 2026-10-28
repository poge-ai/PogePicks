/** Local research tools: price alerts, user-reviewed terms, exposure, imported history and PAPER orders. */
import {MARKET_CATALOG,norm,quoteContract,validPrice} from './markets.mjs';
import {decimalOdds,americanOdds} from './combo.mjs';
import {parseCSV} from './analytics.mjs';
import {quoteAge} from './freshness.mjs';
import {marketOffers} from './market-intelligence.mjs';
export const LEAGUES=['NBA','NFL','MLB','NHL'];
export const WIRE={NBA:'basketball_nba',NFL:'americanfootball_nfl',MLB:'baseball_mlb',NHL:'icehockey_nhl'};
export const fail=message=>{throw Object.assign(Error(message),{status:400});};
const text=(value,max=160)=>String(value??'').trim().slice(0,max);
const key=(value,max=80)=>{const s=String(value??'').trim();if(['__proto__','constructor','prototype'].includes(s)||s.length>max||!/^[a-zA-Z0-9_-]+$/.test(s))fail('Use a valid book or record ID.');return s;};
const num=(value,min,max,label)=>{const n=typeof value==='number'?value:typeof value==='string'&&value.trim()!==''?Number(value):NaN;if(!Number.isFinite(n)||n<min||n>max)fail(`Invalid ${label}.`);return n;};
const choice=(value,values,label)=>{if(!values.includes(value))fail(`Choose a supported ${label}.`);return value;};
const timestamp=(value,label)=>{const n=Date.parse(value);if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value)||!Number.isFinite(n))fail(`Invalid ${label}.`);return new Date(n).toISOString();};
const cents=value=>{const amount=num(value,.01,1_000_000,'paper stake');if(Math.abs(amount*100-Math.round(amount*100))>1e-6)fail('Use whole cents for paper stake and fill amounts.');return Math.round(amount*100);};
export function priceValue(value){if(decimalOdds(value)===null)fail('Enter valid canonical American odds.');return typeof value==='number'?value:Number(value.replace('−','-'));}
export function emptyWorkbench(){return {schema:1,revision:0,preferences:{strictRules:false,ruleReviewDays:90,exposureLimitCents:0,groupSharePercent:100},profiles:[],activeProfileId:'',rules:[],alerts:[],notifications:[],imports:[],paper:[],budget:{day:'',used:0,limit:0},audit:[]};}
export function validateState(value){
 if(value?.schema!==1||!Number.isSafeInteger(value.revision)||value.revision<0||!['profiles','rules','alerts','notifications','imports','paper','audit'].every(k=>Array.isArray(value[k])))fail('The research-tools file is invalid. Restore a valid backup; it has not been overwritten.');
 return value;
}
export function cleanQuote(value){
 const sport=choice(value?.sport,LEAGUES,'league'),market=text(value.market,80);
 if(!Object.hasOwn(MARKET_CATALOG[sport],market))fail('Unsupported market for this league.');
 const side=choice(value.side,market==='h2h'?['win']:market==='spreads'?['spread']:['over','under'],'market side');
 const point=side==='win'?null:num(value.point,side==='spread'?-9999:0,9999,'line');
 const price=priceValue(value.price);if(!validPrice(price))fail('Enter valid American odds (absolute value 100–100,000).');
 const participant=String(value.participant??'').trim();if(!participant||participant.length>160)fail('A named selection is required.');
 const eventId=key(value.eventId,100),bookmakerKey=key(value.bookmakerKey);
 if(String(value.settlement||'').length>100)fail('Settlement key is too long.');
 return {sport,eventId,market,participant,side,point,price,bookmakerKey,bookmaker:text(value.bookmaker||bookmakerKey,80),
  settlement:text(value.settlement|| (market==='h2h'?'h2h:2-way':market+':provider-default'),100),
  updatedAt:value.updatedAt?timestamp(value.updatedAt,'provider timestamp'):null,
  observedAt:value.observedAt?timestamp(value.observedAt,'observation timestamp'):null,
  eventLabel:text(value.eventLabel||eventId),startsAt:value.startsAt?timestamp(value.startsAt,'event time'):null,
  team:text(value.team,80),originalSourceReference:text(value.originalSourceReference||value.sourceReference,300),originalOriginKind:['import','backfill'].includes(value.originalOriginKind||value.originKind)?(value.originalOriginKind||value.originKind):'',sourceKind:['live','import','backfill'].includes(value.sourceKind)?value.sourceKind:'manual'};
}
export function cleanProfile(value){
 const books=Array.isArray(value.books)?[...new Set(value.books.map(value=>key(value)))]:[];if(books.length>30)fail('Use at most 30 book IDs.');
 const fees={};for(const [book,fee] of Object.entries(value.fees||{})){fees[key(book)]=num(fee,0,30,'profit commission percentage');if(Object.keys(fees).length>30)fail('Use at most 30 fee assumptions.');}
 const name=text(value.name,60);if(!name)fail('Name this sportsbook profile.');
 return {id:key(value.id),name,region:choice(value.region||'us',['us','us_ex','all_us'],'region preference'),books,fees};
}
export function activeProfile(state){return state.profiles.find(p=>p.id===state.activeProfileId)||null;}
export function profileQuotes(quotes,profile){return quotes.filter(q=>!profile?.books.length||profile.books.includes(q.bookmakerKey));}
export function netQuote(quote,profile){const rate=profile?.fees[quote.bookmakerKey]||0,decimal=decimalOdds(quote.price);return {gross:decimal,decimal:1+(decimal-1)*(1-rate/100),commission:rate,feeKnown:Boolean(profile&&Object.hasOwn(profile.fees,quote.bookmakerKey))};}
export function cleanRule(value,now){
 const sport=choice(value.sport,LEAGUES,'league'),market=text(value.market,80);if(!MARKET_CATALOG[sport]?.[market])fail('Choose a supported market.');
 const source=text(value.source,300);if(!source)fail('Record the rules source you reviewed.');
 return {id:key(value.id),sport,market,bookmakerKey:key(value.bookmakerKey),settlement:text(value.settlement|| (market==='h2h'?'h2h:2-way':market+':provider-default'),100),
  period:choice(value.period,['full_game','regulation','first_half'],'period'),overtime:choice(value.overtime,['included','excluded'],'overtime rule'),
  push:choice(value.push,['refund','loss'],'push rule'),voids:text(value.voids,250)||'Unspecified; check source',source,reviewedAt:now};
}
export function ruleFor(quote,rules){return rules.find(r=>r.sport===quote.sport&&r.market===quote.market&&r.bookmakerKey===quote.bookmakerKey&&r.settlement===(quote.providerSettlement||quote.settlement))||null;}
export function ruleSignature(rule){return JSON.stringify([rule.period,rule.overtime,rule.push,norm(rule.voids)]);}
export function reviewedRule(rule,{now=Date.now(),maxAgeDays=90}={}){return Boolean(rule&&Number.isFinite(Date.parse(rule.reviewedAt))&&Date.parse(rule.reviewedAt)<=now+60000&&now-Date.parse(rule.reviewedAt)<=maxAgeDays*86400000&&['full_game','regulation'].includes(rule.period)&&rule.voids&&!/^Unspecified/i.test(rule.voids)&&!(rule.period==='regulation'&&rule.overtime!=='excluded'));}
export function ruleTerms(quotes,rules,{strict=false,now=Date.now(),maxAgeDays=90}={}){
 return quotes.map(q=>{const candidate=ruleFor(q,rules),rule=reviewedRule(candidate,{now,maxAgeDays})?candidate:null,base=q.providerSettlement||q.settlement,signature=rule?ruleSignature(rule):strict?'unreviewed:'+q.bookmakerKey:'unreviewed';
  return {...q,providerSettlement:base,settlement:`${base}|terms:${signature}`,pairKey:JSON.stringify([q.pairKey,signature]),
   termsLabel:rule?`${rule.period.replaceAll('_',' ')} · overtime ${rule.overtime} · push ${rule.push}`:'Settlement terms not reviewed'};
 });
}
export function feeComparisons(quotes,profile,rules=[],options={}){
 return marketOffers(ruleTerms(profileQuotes(quotes,profile),rules,options)).offers.flatMap(offer=>{
  const rows=offer.ranking.map(q=>({...q,net:netQuote(q,profile)})).sort((a,b)=>Number(b.net.feeKnown)-Number(a.net.feeKnown)||b.net.decimal-a.net.decimal);let rank=0;
  return rows.map(q=>({...q,netRank:q.net.feeKnown?++rank:null}));
 });
}

export function cleanAlert(value){
 const quote=cleanQuote(value.quote),minimumPrice=priceValue(value.minimumPrice);if(!validPrice(minimumPrice))fail('Alert price must be at least +100 or at most −100.');
 return {id:key(value.id),label:text(value.label,100)||`${quote.participant} ${quote.side} ${quote.point??''}`,quote,minimumPrice,enabled:value.enabled!==false,mode:choice(value.mode||'once',['once','crossing'],'alert mode'),cooldownSeconds:num(value.cooldownSeconds??300,0,86400,'alert cooldown'),wasMatching:false,lastObservedAt:null,lastObservedPrice:null,lastTriggeredAt:null};
}
export function alertMatches(alert,quote,now=Date.now()){
 return alert.enabled&&quoteContract(alert.quote)===quoteContract(quote)&&alert.quote.bookmakerKey===quote.bookmakerKey&&
  ['recent','aging'].includes(quoteAge(quote.updatedAt,now).status)&&decimalOdds(quote.price)>=decimalOdds(alert.minimumPrice);
}
export function historyIdentity(q){return JSON.stringify([quoteContract(q),q.bookmakerKey,q.updatedAt,q.observedAt]);}
export function historicalRows(state,{source='all',book='',event='',market=''}={}){return state.imports.filter(item=>source==='all'||item.id===source).flatMap(item=>item.rows.map(q=>({...q,importId:item.id,sourceReference:item.source,originKind:item.kind}))).filter(q=>norm(q.bookmakerKey+' '+q.bookmaker).includes(norm(book))&&norm(q.eventId+' '+q.eventLabel).includes(norm(event))&&norm(q.market).includes(norm(market)));}
export function importHistory({csv,source,rights,kind='import'},now){
 if(rights!==true)fail('Confirm you have permission to use this dataset.');
 source=text(source,300);if(!source)fail('Give the dataset a source and usage reference.');
 if(typeof csv!=='string'||csv.length>1_500_000)fail('CSV must be under 1.5 MB.');
 const table=parseCSV(csv),headers=table.shift()?.map(s=>s.trim());
 const required=['sport','eventId','market','participant','side','point','price','bookmakerKey','updatedAt','observedAt'];
 if(!headers||required.some(k=>!headers.includes(k)))fail('CSV requires: '+required.join(', '));
 if(table.length>2000)fail('Use at most 2,000 historical quotes per file.');
 const rows=[],seen=new Map();let duplicates=0;
 for(const [i,values] of table.entries()){
  if(values.every(v=>!v.trim()))continue;
  try{
   const input=Object.fromEntries(headers.map((k,index)=>[k,values[index]??'']));
   const q=cleanQuote({...input,sourceKind:kind});
   if(!q.updatedAt||!q.observedAt)fail('Both timestamps are required.');
   if(Date.parse(q.updatedAt)>Date.parse(q.observedAt)||Date.parse(q.observedAt)>Date.parse(now))fail('Quote time must be at or before observation time, with no future observations.');
   const signature=historyIdentity(q);if(seen.has(signature)){if(seen.get(signature)!==q.price)fail('Conflicting prices for the same book, contract and timestamps.');duplicates++;continue;}seen.set(signature,q.price);rows.push(q);
  }catch(error){fail(`CSV row ${i+2}: ${error.message}`);}
 }
 if(!rows.length)fail('No usable historical quotes in this file.');
 return {source,rightsConfirmed:true,kind:choice(kind,['import','backfill'],'history origin'),importedAt:now,rows,duplicates};
}
export function paperPreview(value,rules,profile,now){
 const quote=cleanQuote(value.quote),stakeCents=cents(value.stake),clientId=key(value.clientId);
 const limit=value.minimumPrice===''||value.minimumPrice==null?quote.price:priceValue(value.minimumPrice);if(!validPrice(limit))fail('Enter a valid minimum acceptable price.');
 if(profile?.books.length&&!profile.books.includes(quote.bookmakerKey))fail('This book is excluded by your active profile.');
 const rule=ruleFor(quote,rules);
 return {id:clientId,clientId,quote,stakeCents,minimumPrice:limit,delaySeconds:num(value.delaySeconds??0,0,3600,'simulated delay'),
  feePercent:profile?.fees[quote.bookmakerKey]||0,feeKnown:Boolean(profile&&Object.hasOwn(profile.fees,quote.bookmakerKey)),ruleSnapshot:rule?{...rule}:null,createdAt:now,status:'preview',fills:[],remainingClosed:false,settlement:null,events:[{at:now,type:'preview'}]};
}
export function filledCents(order){return order.fills.reduce((sum,f)=>sum+f.stakeCents,0);}
export function paperReturn(order,result){
 const total=filledCents(order);if(result==='loss')return 0;if(['push','void'].includes(result))return total;
 return Math.round(order.fills.reduce((sum,f)=>sum+f.stakeCents*(1+(decimalOdds(f.price)-1)*(1-order.feePercent/100)),0));
}
export function exposureMap({orders=[],combo=null,research=[]}={}){
 const tickets=[];
 for(const order of orders){if(order.settlement)continue;const filled=filledCents(order),reserved=!order.remainingClosed&&['queued','partial'].includes(order.status)?order.stakeCents-filled:0,stakeCents=filled+reserved;if(stakeCents)tickets.push({id:order.id,stakeCents,filledCents:filled,reservedCents:reserved,scenarioCents:0,legs:[order.quote]});}
 if(combo?.legs?.length&&Number.isFinite(combo.stake)&&combo.stake>0)tickets.push({id:'current-combo',stakeCents:Math.round(combo.stake*100),filledCents:0,reservedCents:0,scenarioCents:Math.round(combo.stake*100),legs:combo.legs.map(q=>({...q,point:q.line,team:['h2h','spreads','team_points'].includes(q.market)?q.participant:'',eventId:q.eventId||'',eventLabel:q.eventLabel||'Unspecified game'}))});
 const groups={event:new Map(),team:new Map(),participant:new Map()};
 for(const ticket of tickets){
  const used={event:new Set(),team:new Set(),participant:new Set()};
  for(const leg of ticket.legs){
   const labels={event:leg.eventId||leg.eventLabel||'Unspecified game',team:leg.team||(['h2h','spreads','team_points'].includes(leg.market)?leg.participant:'Unknown team'),participant:leg.participant};
   for(const category of Object.keys(groups)){
    const id=norm(labels[category]);if(used[category].has(id))continue;used[category].add(id);
    const previous=groups[category].get(id)||{label:labels[category],stakeCents:0,tickets:0};previous.stakeCents+=ticket.stakeCents;previous.tickets++;groups[category].set(id,previous);
   }
  }
 }
 const researchLines=research.length;
 for(const card of research){const labels={event:'Unassigned research event',team:'Unknown team',participant:card.entity};for(const category of Object.keys(groups)){const id=norm(labels[category]),g=groups[category].get(id)||{label:labels[category],stakeCents:0,tickets:0};g.unassignedLines=(g.unassignedLines||0)+1;groups[category].set(id,g);}}
 return {researchLines,filledCents:tickets.reduce((n,t)=>n+(t.filledCents||0),0),reservedCents:tickets.reduce((n,t)=>n+(t.reservedCents||0),0),scenarioCents:tickets.reduce((n,t)=>n+(t.scenarioCents||0),0),totalCents:tickets.reduce((sum,t)=>sum+t.stakeCents,0),tickets:tickets.length,...Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,[...v.values()].sort((a,b)=>b.stakeCents-a.stakeCents)]))};
}
export function applyWorkbench(previous,{type,payload={}},now=new Date().toISOString()){
 const state=structuredClone(validateState(previous));let result=null;
 const upsert=(name,item,max)=>{if(!state[name].some(x=>x.id===item.id)&&state[name].length>=max)fail(`Reached the ${name} limit (${max}).`);state[name]=[item,...state[name].filter(x=>x.id!==item.id)];};
 if(type==='profile.save'){const item=cleanProfile(payload);upsert('profiles',item,5);state.activeProfileId=item.id;result=item;}
 else if(type==='profile.activate'){if(!state.profiles.some(p=>p.id===payload.id))fail('Profile not found.');state.activeProfileId=payload.id;}
 else if(type==='settings.save'){
  state.preferences={strictRules:false,ruleReviewDays:90,exposureLimitCents:0,groupSharePercent:100,...state.preferences};
  if(Object.hasOwn(payload,'strictRules'))state.preferences.strictRules=payload.strictRules===true;
  if(Object.hasOwn(payload,'ruleReviewDays'))state.preferences.ruleReviewDays=num(payload.ruleReviewDays,1,365,'rule review age');
  if(Object.hasOwn(payload,'exposureLimitUSD'))state.preferences.exposureLimitCents=Math.round(num(payload.exposureLimitUSD,0,1_000_000,'advisory exposure limit')*100);
  if(Object.hasOwn(payload,'groupSharePercent'))state.preferences.groupSharePercent=num(payload.groupSharePercent,1,100,'advisory group share');
 }
 else if(type==='profile.delete'){state.profiles=state.profiles.filter(x=>x.id!==payload.id);if(state.activeProfileId===payload.id)state.activeProfileId='';}
 else if(type==='rule.save'){const item=cleanRule(payload,now);state.rules=state.rules.filter(r=>r.id===item.id||!(r.sport===item.sport&&r.market===item.market&&r.bookmakerKey===item.bookmakerKey&&r.settlement===item.settlement));upsert('rules',item,100);result=item;}
 else if(type==='rule.review'){const rule=state.rules.find(r=>r.id===payload.id);if(!rule)fail('Rule not found.');rule.reviewedAt=now;}
 else if(type==='rule.delete')state.rules=state.rules.filter(x=>x.id!==payload.id);
 else if(type==='alert.save'){const item=cleanAlert(payload);upsert('alerts',item,100);result=item;}
 else if(type==='alert.rearm'){const alert=state.alerts.find(x=>x.id===payload.id);if(!alert)fail('Alert not found.');alert.lastTriggeredAt=null;alert.wasMatching=false;alert.lastObservedAt=null;alert.lastObservedPrice=null;}
 else if(type==='alert.delete')state.alerts=state.alerts.filter(x=>x.id!==payload.id);
 else if(type==='alert.observe'){
  const quotes=payload.quotes.map(cleanQuote);
  for(const alert of state.alerts){
   if(!alert.enabled)continue;
   const candidates=quotes.filter(q=>quoteContract(alert.quote)===quoteContract(q)&&alert.quote.bookmakerKey===q.bookmakerKey&&['recent','aging'].includes(quoteAge(q.updatedAt,Date.parse(now)).status)).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
   const quote=candidates[0];if(!quote||candidates.some(q=>q.updatedAt===quote.updatedAt&&q.price!==quote.price))continue;
   if(alert.lastObservedAt&&Date.parse(quote.updatedAt)<Date.parse(alert.lastObservedAt))continue;
   if(quote.updatedAt===alert.lastObservedAt)continue;
   const matches=alertMatches(alert,quote,Date.parse(now)),cooled=!alert.lastTriggeredAt||Date.parse(now)-Date.parse(alert.lastTriggeredAt)>=(alert.cooldownSeconds??300)*1000;
   const fire=matches&&(alert.mode==='crossing'?!alert.wasMatching&&cooled:!alert.lastTriggeredAt);
   alert.wasMatching=matches;alert.lastObservedAt=quote.updatedAt;alert.lastObservedPrice=quote.price;
   if(fire){alert.lastTriggeredAt=now;state.notifications.unshift({id:`${alert.id}-${state.revision}`,alertId:alert.id,label:alert.label,at:now,quote});}
  }
  state.notifications=state.notifications.slice(0,100);
 }
 else if(type==='history.import'){
  const incoming={id:key(payload.id),...importHistory(payload,now)},existing=state.imports.find(x=>x.source===incoming.source&&x.kind===incoming.kind);
  let item=incoming;
  if(existing){const signatures=new Map(existing.rows.map(q=>[historyIdentity(q),q.price])),added=incoming.rows.filter(q=>{const k=historyIdentity(q);if(signatures.has(k)){if(signatures.get(k)!==q.price)fail('This file conflicts with an existing price at the same source/book/contract/timestamps.');return false;}signatures.set(k,q.price);return true;});item={...existing,rows:[...existing.rows,...added],lastImportedAt:now,duplicates:existing.duplicates+incoming.duplicates+incoming.rows.length-added.length};result={...item,addedRows:added.length};}
  const total=state.imports.filter(x=>x.id!==item.id).reduce((n,x)=>n+x.rows.length,0)+item.rows.length;if(total>10000)fail('The imported-history limit is 10,000 quotes. Remove a dataset first.');upsert('imports',item,10);result=result||{...item,addedRows:item.rows.length};
 }
 else if(type==='history.delete')state.imports=state.imports.filter(x=>x.id!==payload.id);
 else if(type==='paper.preview'){
  const item=paperPreview(payload,state.rules,activeProfile(state),now),old=state.paper.find(x=>x.clientId===item.clientId);
  if(old){if(quoteContract(old.quote)!==quoteContract(item.quote)||old.quote.bookmakerKey!==item.quote.bookmakerKey||old.stakeCents!==item.stakeCents||old.quote.price!==item.quote.price||old.minimumPrice!==item.minimumPrice||old.delaySeconds!==item.delaySeconds)fail('This paper request ID was already used with different contents.');return {state:previous,result:old};}
  if(state.preferences?.strictRules&&!reviewedRule(item.ruleSnapshot,{now:Date.parse(now),maxAgeDays:state.preferences?.ruleReviewDays||90}))fail('Strict mode needs a complete matching reviewed rule before creating a paper preview.');
  upsert('paper',item,200);result=item;
 }
 else if(type==='paper.prune'){const old=state.paper.length;state.paper=state.paper.filter(order=>!order.settlement&&!(order.remainingClosed&&filledCents(order)===0));result={removed:old-state.paper.length};}
 else if(type.startsWith('paper.')){
  const order=state.paper.find(x=>x.id===payload.id);if(!order)fail('Paper order not found.');
  if(['paper.queue','paper.fill'].includes(type)&&state.preferences?.strictRules){if(!reviewedRule(order.ruleSnapshot,{now:Date.parse(now),maxAgeDays:state.preferences?.ruleReviewDays||90})||!reviewedRule(ruleFor(order.quote,state.rules),{now:Date.parse(now),maxAgeDays:state.preferences?.ruleReviewDays||90})||ruleSignature(order.ruleSnapshot)!==ruleSignature(ruleFor(order.quote,state.rules)))fail('Strict mode needs matching captured and current reviewed terms; create a new preview after rule changes.');}
  if(type==='paper.queue'){
   if(order.status==='preview'){order.status='queued';order.readyAt=new Date(Date.parse(now)+order.delaySeconds*1000).toISOString();order.events.push({at:now,type:'queued'});}
   else if(order.status!=='queued')fail('Only a preview can be queued.');
  }else if(type==='paper.fill'){
   const quote=cleanQuote(payload.quote),fillId=key(payload.fillId),oldFill=order.fills.find(fill=>fill.id===fillId);
   if(quoteContract(quote)!==quoteContract(order.quote)||quote.bookmakerKey!==order.quote.bookmakerKey)fail('Reprice the exact same event, book, selection, line and settlement contract.');
   if(oldFill){if(oldFill.price!==quote.price||payload.fillStake!=null&&cents(payload.fillStake)!==oldFill.stakeCents)fail('This paper fill ID was reused with different contents.');return {state:previous,result:previous.paper.find(x=>x.id===order.id)};}
   if(!['queued','partial'].includes(order.status)||order.remainingClosed)fail('Only an open queued/partial order can be filled.');
   if(Date.parse(now)<Date.parse(order.readyAt))fail('The simulated execution delay has not elapsed.');
   if(!['recent','aging'].includes(quoteAge(quote.updatedAt,Date.parse(now)).status))fail('Paper execution requires a quote timestamp no older than 20 minutes.');
   if(order.fills.length>=200)fail('A paper order can contain at most 200 fills.');
   if(quote.sourceKind==='live'&&quote.startsAt&&Date.parse(quote.startsAt)<=Date.parse(now))fail('This live event has started; pre-game paper fills are closed.');
   const remaining=order.stakeCents-filledCents(order),fillStake=payload.fillStake==null?remaining:cents(payload.fillStake);if(fillStake>remaining)fail('A paper fill cannot exceed the remaining stake.');
   if(decimalOdds(quote.price)<decimalOdds(order.minimumPrice)){order.status=order.fills.length?'partial':'rejected';order.remainingClosed=true;order.events.push({at:now,type:'price_rejected'});}
   else{order.fills.push({id:fillId,stakeCents:fillStake,price:quote.price,at:now,quoteUpdatedAt:quote.updatedAt,sourceKind:quote.sourceKind});order.remainingClosed=filledCents(order)===order.stakeCents;order.status=order.remainingClosed?'filled':'partial';order.events.push({at:now,type:order.status,stakeCents:fillStake});}
  }else if(type==='paper.cancel'){
   if(order.status==='canceled')return {state:previous,result:previous.paper.find(x=>x.id===order.id)};if(!['preview','queued','partial'].includes(order.status)||order.remainingClosed)fail('This paper order has no open remainder to cancel.');order.status='canceled';order.remainingClosed=true;order.events.push({at:now,type:'canceled'});
  }else if(type==='paper.correct'){
   if(!order.settlement)fail('Only a settled paper order can be corrected.');const reason=text(payload.reason,300);if(!reason)fail('Record a reason for the settlement correction.');
   const outcome=choice(payload.outcome,['win','loss','push','void'],'paper result');if(order.settlement.outcome===outcome&&order.settlement.reason===reason)return {state:previous,result:previous.paper.find(x=>x.id===order.id)};order.settlementHistory=order.settlementHistory||[];if(order.settlementHistory.length>=20)fail('Settlement correction history is full.');order.settlementHistory.push({...order.settlement,correctedAt:now,reason});order.settlement={outcome,at:now,returnCents:paperReturn(order,outcome),reason};order.events.push({at:now,type:'corrected',outcome,reason});
  }else if(type==='paper.settle'){
   if(order.settlement||!filledCents(order))fail('Only an unsettled filled paper order can be settled.');
   const outcome=choice(payload.outcome,['win','loss','push','void'],'paper result');order.remainingClosed=true;order.settlement={outcome,at:now,returnCents:paperReturn(order,outcome)};order.status='settled';order.events.push({at:now,type:'settled',outcome});
  }else fail('Unknown paper action.');result=order;
 }
 else fail('Unknown research-tools action.');
 state.revision++;state.audit.unshift({revision:state.revision,at:now,type});state.audit=state.audit.slice(0,300);return {state,result};
}
export function historyCsv(rows){
 const fields=['sport','eventId','market','participant','side','point','price','bookmakerKey','bookmaker','settlement','updatedAt','observedAt','sourceReference','originKind','importId','originalSourceReference','originalOriginKind'];
 const cell=value=>{let s=String(value??'');if(/^[\s]*[=+@-]/.test(s)&&!/^[-+]?\d+(\.\d+)?$/.test(s.trim()))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 return [fields,...rows.map(q=>fields.map(k=>q[k]))].map(row=>row.map(cell).join(',')).join('\r\n');
}
