import {quoteContract,selectionLabel} from './markets.mjs';
import {decimalOdds} from './combo.mjs';
import {usPrice} from './comparison.mjs';
import {lineChart} from './charts.mjs';
export function initImportedHistory(){
 const $=id=>document.getElementById(id);let rows=[];
 function render(){
  const select=$('import-history-series'),old=select.value,groups=new Map();
  for(const q of rows){const key=JSON.stringify([q.importId,q.bookmakerKey,quoteContract(q,{includeLine:false})]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(q);}
  select.replaceChildren();for(const [key,points] of groups){const q=points[0],o=document.createElement('option');o.value=key;o.textContent=`${q.sourceReference} · ${q.bookmaker} · ${q.participant} ${q.side}`;select.append(o);}
  if(groups.has(old))select.value=old;
  const points=(groups.get(select.value)||[]).sort((a,b)=>a.observedAt.localeCompare(b.observedAt)),first=points[0],last=points.at(-1),shown=points.slice(-150);
  $('import-history-summary').textContent=first?`${points.length} imported observations · ${first.originKind} · First ${new Date(first.observedAt).toLocaleString()} (${usPrice(first.price)}) · Latest ${new Date(last.observedAt).toLocaleString()} (${usPrice(last.price)}). Gaps remain unknown.`:'No imported observations match these filters.';
  const metric=$('import-history-metric');metric.querySelector('[value=line]').disabled=first?.point==null;if(first?.point==null)metric.value='price';
  const price=metric.value==='price';
  lineChart($('import-history-chart'),{label:'Imported observations; sources and gaps stay explicit',suffix:price?'%':'',points:shown.map(q=>({time:Date.parse(q.observedAt),value:price?100/decimalOdds(q.price):q.point,detail:`${q.sourceReference} · ${q.observedAt} · ${selectionLabel(q)} · ${usPrice(q.price)}`}))});
 }
 $('import-history-series').addEventListener('change',render);$('import-history-metric').addEventListener('change',render);
 return {update:next=>{rows=next;render();}};
}
