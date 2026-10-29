import {TEAMS} from './teams.mjs';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const time=value=>Number.isFinite(Date.parse(value))?new Date(value).toLocaleString():'Not reported';
async function request(path){const response=await fetch('/api/v1/nba'+path,{headers:{Accept:'application/json'}});const result=await response.json();if(!response.ok)throw Error(result.error?.message||'NBA API is unavailable.');return result;}
function download(value){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'})),a=el('a');a.href=url;a.download='pogepicks-nba-data.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function initNbaApiView(){
 let lastReport=null,busy=false;
 for(const team of TEAMS.NBA){const option=el('option',team.name);option.value=team.code;$('nba-api-team').append(option);}$('nba-api-team').value='CHI';
 async function status(){
  $('nba-api-check').disabled=true;
  try{const result=await request('/status'),data=result.data;
   $('nba-api-status').textContent=data.storageWarning||'Local NBA API available. Source availability is checked when game data is requested.';
   $('nba-api-resources').textContent=String(data.cachedResources);$('nba-api-hits').textContent=String(data.cacheHits);$('nba-api-storage').textContent=data.storage;
   const target=$('nba-api-resource-list');target.replaceChildren();
   if(!data.resources.length){target.append(el('p','No NBA snapshots loaded in this server session. Choose a player in Analysis or check team history below.','helper-text'));return;}
   const table=el('table',undefined,'tools-table'),head=el('thead'),row=el('tr');for(const label of ['Loaded data','Original source','Source retrieved','Revision','Coverage'])row.append(el('th',label));head.append(row);table.append(head);const body=el('tbody');
   for(const item of data.resources){const tr=el('tr');for(const label of [item.resource,item.source,time(item.fetchedAt),String(item.revision),item.stale?'Offline snapshot':item.partial?'Partial':'Source returned its requested windows'])tr.append(el('td',label));body.append(tr);}table.append(body);target.append(table);
  }catch(error){$('nba-api-status').textContent=error.message;}
  finally{$('nba-api-check').disabled=false;}
 }
 $('nba-api-check').addEventListener('click',status);
 $('nba-api-test-form').addEventListener('submit',async event=>{
  event.preventDefault();if(busy)return;busy=true;lastReport=null;$('nba-api-export').disabled=true;$('nba-api-recent').replaceChildren();$('nba-api-load').disabled=true;$('nba-api-result').textContent='Loading completed NBA team games…';
  try{const code=$('nba-api-team').value,params=new URLSearchParams({seasons:'2'});if($('nba-api-refresh').checked)params.set('refresh','1');const result=await request(`/teams/${code}/games?${params}`);lastReport=result;$('nba-api-export').disabled=false;
   const games=result.data.games,meta=result.meta;$('nba-api-result').textContent=`${games.length} recorded final games · ${meta.source} · source retrieved ${time(meta.fetchedAt)} · ${meta.cache}${meta.stale?' · OFFLINE SNAPSHOT':''}${meta.partial?' · PARTIAL HISTORY':''}${meta.refreshDeferred?' · refresh cooldown; showing the existing snapshot':''}${meta.warning?' · '+meta.warning:''}`;
   const list=$('nba-api-recent');list.replaceChildren();for(const g of games.slice(0,5))list.append(el('li',`${g.date} · ${code} ${g.scoreFor} – ${g.scoreAgainst} ${g.opponent}${g.retainedFromPreviousSnapshot?' · retained history':''}`));await status();
  }catch(error){$('nba-api-result').textContent=error.message;}
  finally{busy=false;$('nba-api-load').disabled=false;}
 });
 $('nba-api-export').addEventListener('click',()=>{if(lastReport)download(lastReport);});
 document.addEventListener('pogepicks:workspacechange',event=>{if(event.detail.page==='settings')void status();});
 return {refresh:status};
}
