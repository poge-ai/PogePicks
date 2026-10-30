/** Visible-page game refresh. Jobs never include a sportsbook price endpoint. */
export const GAME_REFRESH_KEY='pogepicks_game_updates_v1';
export function createRefreshRunner({jobs,now=()=>Date.now(),enabled=true,onState=()=>{}}={}){
 let active=enabled,running=false;const checked=new Map(jobs.map(j=>[j.name,now()]));
 return {get enabled(){return active;},setEnabled(value){active=!!value;},async tick({visible=true,force=false}={}){
  if(!visible||running||!force&&!active)return [];
  const due=jobs.filter(j=>j.isActive()&&(force||now()-(checked.get(j.name)||0)>=j.interval));if(!due.length)return [];
  running=true;onState({running:true});for(const job of due)checked.set(job.name,now());
  try{const results=await Promise.allSettled(due.map(job=>Promise.resolve().then(job.run)));onState({running:false,checkedAt:now(),failed:results.some(r=>r.status==='rejected'||r.value===false)});return results;}finally{running=false;}
 }};
}
export function initGameRefresh({getPage,refreshGames,refreshScores,doc=document,storage=localStorage}={}){
 const toggle=doc.getElementById('game-refresh-toggle'),button=doc.getElementById('game-refresh-now'),status=doc.getElementById('game-refresh-status');let enabled=true,last=null,failed=false;
 try{enabled=storage.getItem(GAME_REFRESH_KEY)!=='false';}catch{}
 const describe=()=>{toggle.textContent=runner.enabled?'Pause updates':'Resume updates';toggle.setAttribute('aria-pressed',String(runner.enabled));status.textContent=(!runner.enabled?'Updates paused':last?'Game data checked '+new Date(last).toLocaleTimeString():'Game checks every minute')+(failed?' · some sources unavailable':'');};
 const runner=createRefreshRunner({enabled,jobs:[{name:'games',interval:60000,isActive:()=>['odds','generator','baseball','hockey','football','soccer'].includes(getPage()),run:refreshGames},{name:'scores',interval:5*60000,isActive:()=>['analysis','teams'].includes(getPage()),run:refreshScores}],onState:state=>{button.disabled=state.running;if(state.running)status.textContent='Checking game data…';else{last=state.checkedAt;failed=state.failed;describe();}}});
 const tick=()=>void runner.tick({visible:!doc.hidden});
 toggle.addEventListener('click',()=>{runner.setEnabled(!runner.enabled);try{storage.setItem(GAME_REFRESH_KEY,String(runner.enabled));}catch{}describe();tick();});
 button.addEventListener('click',()=>void runner.tick({visible:!doc.hidden,force:true}));
 doc.addEventListener('visibilitychange',tick);doc.addEventListener('pogepicks:workspacechange',tick);const timer=setInterval(tick,15000);describe();
 return {runner,stop(){clearInterval(timer);doc.removeEventListener('visibilitychange',tick);doc.removeEventListener('pogepicks:workspacechange',tick);}};
}
