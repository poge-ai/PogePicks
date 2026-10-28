import {quoteContract,selectionLabel} from './markets.mjs';
import {decimalOdds} from './combo.mjs';
import {usPrice} from './comparison.mjs';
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
  const svg=$('import-history-chart');svg.replaceChildren();if(!shown.length)return;
  const values=shown.map(q=>metric.value==='line'?q.point:100/decimalOdds(q.price)),low=Math.min(...values),high=Math.max(...values),pad=Math.max(.25,(high-low)*.1),min=low-pad,max=high+pad;
  const begin=Date.parse(shown[0].observedAt),end=Date.parse(shown.at(-1).observedAt),x=i=>55+(Date.parse(shown[i].observedAt)-begin)/Math.max(1,end-begin)*690,y=i=>175-(values[i]-min)/(max-min)*135;
  const shape=(tag,attrs,text)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;svg.append(n);return n;};
  shape('text',{x:4,y:34,fill:'currentColor','font-size':11},max.toFixed(2)+(metric.value==='price'?'%':''));shape('text',{x:4,y:178,fill:'currentColor','font-size':11},min.toFixed(2)+(metric.value==='price'?'%':''));
  for(let i=0;i<shown.length;i++){
   if(i&&Date.parse(shown[i].observedAt)-Date.parse(shown[i-1].observedAt)<=30*60000)shape('line',{x1:x(i-1),x2:x(i),y1:y(i-1),y2:y(i),stroke:'var(--mint)','stroke-width':2});
   const point=shape('circle',{cx:x(i),cy:y(i),r:3,fill:'var(--mint)'}),title=document.createElementNS('http://www.w3.org/2000/svg','title');title.textContent=`${shown[i].sourceReference} · ${shown[i].observedAt} · ${selectionLabel(shown[i])} · ${usPrice(shown[i].price)}`;point.append(title);
  }
 }
 $('import-history-series').addEventListener('change',render);$('import-history-metric').addEventListener('change',render);
 return {update:next=>{rows=next;render();}};
}
