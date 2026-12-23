/** "Load every game at once" panel. Text only goes in through textContent. */
import {planRequests,runBulk,defaultMarkets,readPref,writePref,summaryText,MAX_REQUESTS} from './bulk-odds.mjs';

export function initBulkOdds({getGames,ensureGames=async()=>{},dayOf,getSport,getCatalog,labels,runOne,ingest,afterRun,canRun,storage=globalThis.localStorage,now=()=>Date.now()}={}){
  const $=id=>document.getElementById(id),root=$('bulk-odds');
  if(!root)return {refreshOptions(){},autoOpen(){}};
  let pref=readPref(storage),running=false,signal=null,lastRun=0,sport=null,openDone=false;
  const el=(tag,value,className)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(className)e.className=className;return e;};
  const markets=()=>[...root.querySelectorAll('#bulk-markets input:checked')].map(i=>i.value);
  const dayKey=()=>{const v=$('bulk-day')?.value;return v==='today'?dayOf(now()):v==='tomorrow'?dayOf(now()+86400000):null;};
  const plan=()=>planRequests(getGames(),markets(),{dayKey:dayKey(),dayOf,now:now()});

  function describe(){
    const p=plan(),games=new Set(p.map(x=>x.eventId)).size;
    $('bulk-plan').textContent=!getGames().length?'Games are loaded first, then every chosen market for each of them.':p.length?`${games} game${games===1?'':'s'} \u00d7 ${markets().length} market${markets().length===1?'':'s'} = ${p.length} request${p.length===1?'':'s'}. Each request can use provider credits (about one per market per group of up to 10 sportsbooks).${p.length>MAX_REQUESTS?` Capped at the first ${MAX_REQUESTS}.`:''}`:'No priced, unstarted games for the chosen day, or no market selected.';
    $('bulk-start').disabled=running||!canRun()||(getGames().length>0&&!p.length);
  }
  function refreshOptions(){
    const catalog=getCatalog(),current=getSport();
    const box=$('bulk-markets');
    if(sport!==current){
      sport=current;box.replaceChildren();
      const keys=Object.keys(catalog).filter(k=>/^(player|batter|pitcher)_/.test(k)),chosen=pref.markets?.filter(k=>keys.includes(k)).length?pref.markets:defaultMarkets(current,catalog);
      for(const key of keys){
        const label=el('label',undefined,'bulk-market'),input=el('input');input.type='checkbox';input.value=key;input.checked=chosen.includes(key);
        input.addEventListener('change',()=>{pref={...pref,markets:markets()};writePref(storage,pref);describe();});
        label.append(input,' ',labels[key]||key);box.append(label);
      }
    }
    $('bulk-auto').value=pref.auto;describe();
  }
  async function start(source='button'){
    if(running||!canRun())return;
    running=true;signal={cancelled:false};lastRun=now();$('bulk-start').disabled=true;$('bulk-cancel').hidden=false;
    if(!getGames().length){$('bulk-status').textContent='Loading today\u2019s games\u2026';try{await ensureGames();}catch{}}
    const items=plan().slice(0,MAX_REQUESTS).map(i=>({...i,sport:getSport()}));
    if(!items.length){running=false;$('bulk-cancel').hidden=true;$('bulk-status').textContent=getGames().length?'No priced, unstarted games for that day yet. Try \u201cNext 7 days\u201d.':'No games could be loaded. Check the API connection in Settings.';describe();return;}
    const bar=$('bulk-progress');bar.hidden=false;bar.max=items.length;bar.value=0;
    $('bulk-status').textContent=`Loading ${items.length} requests\u2026`;
    const result=await runBulk(items,{fetchOne:runOne,ingest,signal,onProgress:p=>{bar.value=p.finished;$('bulk-status').textContent=`Loading\u2026 ${p.finished} of ${p.total}${p.failed?` (${p.failed} failed)`:''}${p.current?` \u00b7 ${p.current.label}`:''}`;}});
    running=false;$('bulk-cancel').hidden=true;bar.hidden=true;
    const lines=afterRun();
    $('bulk-status').textContent=`${summaryText(result)}${Number.isFinite(lines)?` ${lines} lines are ready below.`:''} ${source==='auto'?'(automatic)':''}`.trim();
    window.dispatchEvent(new CustomEvent('pogepicks:slate-loaded',{detail:{lines,source}}));
    describe();
  }
  $('bulk-start').addEventListener('click',()=>start('button'));
  $('bulk-cancel').addEventListener('click',()=>{if(signal)signal.cancelled=true;});
  $('bulk-day')?.addEventListener('change',describe);
  $('bulk-auto').addEventListener('change',event=>{pref={...pref,auto:event.target.value};writePref(storage,pref);});
  setInterval(()=>{
    const minutes=Number(pref.auto);
    if(Number.isFinite(minutes)&&minutes>0&&!document.hidden&&!running&&now()-lastRun>=minutes*60000)void start('auto');
  },30000);
  return {refreshOptions,describe,/** Called once after the first games list loads. */autoOpen(){if(openDone)return;openDone=true;if(pref.auto!=='off'&&canRun()){refreshOptions();void start('auto');}}};
}
