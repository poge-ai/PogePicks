/** One explicit, bounded alert session. No server-side timer; polls must come from the open dashboard. */
import {randomUUID} from 'node:crypto';
import {applyWorkbench} from '../public/workbench.mjs';
const error=(message,status=400)=>{throw Object.assign(Error(message),{status});};
export function createPriceAlerts({store,resolveContext,fetchQuotes,now=()=>Date.now()}={}){
 let session=null,inflight=false;
 const iso=()=>new Date(now()).toISOString();
 async function status(){const state=await store.read();return {budget:state.budget,active:Boolean(session),nextAt:session?.nextAt||null,context:session?.context||null,sessionId:session?.id||null,inflight,intervalSeconds:session?.intervalSeconds||null};}
 async function start({context,limit,intervalSeconds=60}){
  if(inflight)error('Wait for the in-flight request before rearming.',409);
  const selected=resolveContext(context);if(!selected)error('Load current event odds first, then arm alerts for that market.');
  if(!Number.isFinite(Date.parse(selected.startsAt))||Date.parse(selected.startsAt)<=now())error('Only a verified future event can be monitored.');
  if(!Number.isInteger(limit)||limit<1||limit>500)error('Choose a scheduled-request budget from 1 to 500.');
  if(!Number.isInteger(intervalSeconds)||intervalSeconds<60||intervalSeconds>3600)error('Use a polling interval from 60 to 3,600 seconds.');
  const saved=await store.transact(previous=>{const state=structuredClone(previous),day=iso().slice(0,10),used=state.budget.day===day?state.budget.used:0,nextAt=state.budget.day===day&&state.budget.nextAt||iso();if(used>=limit)error('The UTC-day request budget is exhausted; explicitly raise it to continue.');state.budget={day,limit,used,nextAt,epoch:state.budget.epoch||0};state.revision++;return {state,result:null};});
  session={id:randomUUID(),context:selected,intervalSeconds,nextAt:saved.state.budget.nextAt,epoch:saved.state.budget.epoch||0};return status();
 }
 async function check(context){const selected=resolveContext(context);if(!selected)error('Fetch quotes in Line shopping first.');await store.command({type:'alert.observe',payload:{quotes:selected.outcomes}},iso());return status();}
 async function poll(id){
  if(!session||session.id!==id)error('This alert session is paused or belongs to an older page.',409);
  if(inflight)error('An alert request is already in progress.',409);
  if(now()<Date.parse(session.nextAt))error('Wait for the displayed polling interval.',429);
  if(Date.parse(session.context.startsAt)<=now()){session=null;error('Event has started; alerts were paused.',409);}
  const active=session;inflight=true;
  try{
   await store.transact(previous=>{const state=structuredClone(previous);if((state.budget.epoch||0)!==active.epoch){session=null;error('Research settings were restored; arm a new alert session.',409);}if(state.budget.day!==iso().slice(0,10)||state.budget.used>=state.budget.limit){session=null;error('Scheduled-request budget exhausted or UTC day changed. Arm a new session.',429);}if(now()<Date.parse(state.budget.nextAt))error('Wait for the shared polling interval; rearming does not bypass it.',429);state.budget.used++;state.budget.nextAt=new Date(now()+active.intervalSeconds*1000).toISOString();state.revision++;return {state,result:null};});
   active.nextAt=new Date(now()+active.intervalSeconds*1000).toISOString();
   const response=await fetchQuotes(active.context);
   if(session?.id===active.id)await store.command({type:'alert.observe',payload:{quotes:response.outcomes}},iso());
   return {response,...await status()};
  }finally{inflight=false;}
 }
 return {status,start,check,poll,pause:async(id)=>{if(!id||session?.id===id)session=null;return status();}};
}
