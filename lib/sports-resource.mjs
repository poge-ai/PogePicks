/** Bounded source requests and private snapshots for added sports. */
import {bad} from './nba-model.mjs';
export function createResourceCache({league,store=null,now=()=>Date.now()}={}){
 const cache=new Map(),pending=new Map(),failures=new Map();let active=0,calls=0;const waiters=[];
 async function limited(read){if(active>=4)await new Promise(r=>waiters.push(r));else active++;try{return await read();}finally{const next=waiters.shift();if(next)next();else active--;}}
 function envelope(data,entry,kind,extra={}){return {api:'PogePicks Sports API',apiVersion:'1',league,data:structuredClone(data),meta:{source:data.source,fetchedAt:entry.fetchedAt,servedAt:new Date(now()).toISOString(),cache:kind,stale:false,partial:!!data.partial,...extra}};}
 return {status:()=>({resources:cache.size,inFlight:pending.size,activeLoads:active,sourceLoads:calls,storage:store?'Private per-user snapshots':'Memory'}),async load(key,{ttl=300000,refresh=false,offline=true,read,validate}={}){
  if(pending.has(key))return structuredClone(await pending.get(key));if(pending.size>=24)bad('Too many sports resources are loading.',429,'BUSY');
  const task=(async()=>{let old=cache.get(key);if(!old&&store){const disk=await store.read(key);if(disk)try{validate(disk.data);if(!Number.isFinite(Date.parse(disk.fetchedAt))||Date.parse(disk.fetchedAt)>now()+60000)throw Error();old=disk;cache.set(key,old);}catch{}}
   if(old&&now()>=old.time&&(refresh?now()-old.time<10000:now()-Date.parse(old.fetchedAt)<ttl))return envelope(old.data,old,'memory');
   const fallback=()=>{if(offline&&old&&now()-Date.parse(old.fetchedAt)<=7*86400000)return envelope(old.data,old,'offline',{stale:true,warning:'Source unavailable; showing a previously validated snapshot with its original source time.'});bad('Sports source unavailable; no simulated records were substituted.',502,'SOURCE_UNAVAILABLE');};
   if(failures.has(key)&&now()-failures.get(key)<60000)return fallback();
   try{calls++;const data=await limited(read);validate(data);const fetchedAt=data.fetchedAt||new Date(now()).toISOString();if(!Number.isFinite(Date.parse(fetchedAt))||Date.parse(fetchedAt)>now()+60000)throw Error('Invalid source time');const entry={time:now(),fetchedAt,data};cache.set(key,entry);if(cache.size>128)cache.delete(cache.keys().next().value);failures.delete(key);if(store)await store.save(key,entry).catch(()=>{});return envelope(data,entry,'fresh');}catch{failures.set(key,now());if(failures.size>128)failures.delete(failures.keys().next().value);return fallback();}
  })();pending.set(key,task);try{return structuredClone(await task);}finally{pending.delete(key);}
 }};
}
