import {movementSeries} from './market-intelligence.mjs';
import {impliedProbability} from './research.mjs';
import {selectionLabel} from './markets.mjs';
import {usPrice} from './comparison.mjs';

export function initMarketHistory(){
  const $=id=>document.getElementById(id);
  const el=(tag,value)=>{const item=document.createElement(tag);if(value!==undefined)item.textContent=value;return item;};
  let groups=[],quotes=[],token=0,controller;
  const current=()=>groups.find(g=>g.key===$('history-series').value);
  const description=q=>`${q.point===null?'Moneyline':`Line ${q.point}`} · ${usPrice(q.price)}`;
  function clear(){++token;controller?.abort();groups=[];quotes=[];$('market-history-panel').hidden=true;render();}
  function render(){
    const group=current(),points=group?.points.slice(-100)||[];
    const first=group?.points[0],last=group?.points.at(-1);
    $('history-first').textContent=first?`${description(first)} · ${new Date(first.observedAt).toLocaleString()}`:'—';
    $('history-last').textContent=last?`${description(last)} · ${new Date(last.observedAt).toLocaleString()}`:'—';
    $('history-move').textContent=first&&last?`${first.point===null?'':`Line ${(last.point-first.point)>0?'+':''}${Number((last.point-first.point).toFixed(3))} · `}price-implied ${(100*(impliedProbability(last.price)-impliedProbability(first.price))).toFixed(2)} pp`:'—';
    $('market-history-status').textContent=points.length<2?'One or no observations yet. Fetch current odds again later to record movement; each forced fetch can use provider credits.':`${group.points.length} stored observations for this book and selection; showing the latest ${points.length}. Gaps between fetches are unknown.`;
    $('history-metric').querySelector('[value="line"]').disabled=first?.point==null;
    if(first?.point==null)$('history-metric').value='price';
    const svg=$('history-chart');svg.replaceChildren();
    if(points.length>=2){
      const line=$('history-metric').value==='line';
      const values=points.map(p=>line?p.point:100*impliedProbability(p.price));
      const low=Math.min(...values),high=Math.max(...values),pad=Math.max((high-low)*.1,.25),min=low-pad,max=high+pad;
      const begin=Date.parse(points[0].observedAt),end=Date.parse(points.at(-1).observedAt);
      const x=i=>55+(Date.parse(points[i].observedAt)-begin)/Math.max(1,end-begin)*690;
      const y=i=>175-(values[i]-min)/(max-min)*135;
      const shape=(tag,attrs,text)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [key,v] of Object.entries(attrs))n.setAttribute(key,String(v));if(text!==undefined)n.textContent=text;svg.append(n);return n;};
      shape('line',{x1:55,x2:745,y1:175,y2:175,stroke:'currentColor','stroke-opacity':.25});
      shape('text',{x:5,y:40,fill:'currentColor','font-size':11},max.toFixed(2)+(line?'':'%'));
      shape('text',{x:5,y:178,fill:'currentColor','font-size':11},min.toFixed(2)+(line?'':'%'));
      for(let i=0;i<points.length;i++){
        if(i&&Date.parse(points[i].observedAt)-Date.parse(points[i-1].observedAt)<=30*60000)shape('line',{x1:x(i-1),y1:y(i-1),x2:x(i),y2:y(i),stroke:'var(--mint)','stroke-width':2});
        const dot=shape('circle',{cx:x(i),cy:y(i),r:3,fill:'var(--mint)'}),title=document.createElementNS('http://www.w3.org/2000/svg','title');
        title.textContent=`${new Date(points[i].observedAt).toLocaleString()} · ${description(points[i])}`;dot.append(title);
      }
    }
    const body=$('history-body');body.replaceChildren();
    for(const q of points.slice(-40).reverse()){
      const row=el('tr');for(const value of [new Date(q.observedAt).toLocaleString(),q.point??'—',usPrice(q.price),q.updatedAt?new Date(q.updatedAt).toLocaleString():'Unknown'])row.append(el('td',value));body.append(row);
    }
    $('history-export').disabled=!quotes.length;
  }
  async function load({sport,eventId,market,historyWarning}){
    clear();const own=token;controller=new AbortController();
    $('market-history-panel').hidden=false;$('history-series').replaceChildren();
    $('market-history-status').textContent='Reading locally stored quote observations…';
    try{
      const response=await fetch('/api/odds-history?'+new URLSearchParams({sport,eventId,market}),{signal:controller.signal});
      const data=await response.json();if(!response.ok)throw Error(data.error||'History unavailable.');
      if(own!==token)return;
      quotes=data.quotes;groups=movementSeries(quotes);
      for(const group of groups){const side={over:'Over',under:'Under',win:'To win',spread:'Spread'}[group.side];const terms=group.settlement==='h2h:3-way'?' · 3-way result':group.settlement==='h2h:2-way'?' · 2-way moneyline':'';const option=el('option',`${group.bookmaker} · ${group.participant} · ${side}${terms}`);option.value=group.key;$('history-series').append(option);}
      render();if(historyWarning)$('market-history-status').textContent=historyWarning;
    }catch(error){if(own===token)$('market-history-status').textContent=`Local history unavailable: ${error.message}`;}
  }
  $('history-series').addEventListener('change',render);$('history-metric').addEventListener('change',render);
  $('history-export').addEventListener('click',()=>{
    const cell=value=>{let s=String(value??'');if(/^[\s]*[=+@-]/.test(s)&&!/^[-+]?\d+(\.\d+)?$/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
    const fields=['sport','eventId','market','bookmaker','participant','side','point','price','updatedAt','observedAt','settlement'];
    const csv=[fields,...quotes.map(q=>fields.map(f=>q[f]))].map(row=>row.map(cell).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=el('a');a.href=url;a.download='pogepicks-observed-odds-history.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  return {load,clear};
}
