/** Server data used by the Pick lab, with small in-memory caches and a concurrency limit. */
export function createLabData({fetchImpl=globalThis.fetch?.bind(globalThis),now=()=>Date.now(),concurrency=3}={}){
  const caches={roster:new Map(),logs:new Map(),rankings:null,injuries:null};
  let running=0;const waiting=[];
  const slot=async fn=>{if(running>=concurrency)await new Promise(r=>waiting.push(r));running++;try{return await fn();}finally{running--;waiting.shift()?.();}};
  const get=async url=>slot(async()=>{
    const response=await fetchImpl(url,{headers:{Accept:'application/json'}});
    const body=await response.json().catch(()=>null);
    if(!response.ok||!body)throw Error(body?.error||`request failed (${response.status})`);
    return body;
  });
  const memo=(map,key,ttl,load)=>{const hit=map.get(key);if(hit&&now()-hit.time<ttl)return hit.promise;const promise=load();map.set(key,{time:now(),promise});promise.catch(()=>{if(map.get(key)?.promise===promise)map.delete(key);});return promise;};
  return {
    roster:team=>memo(caches.roster,team,30*60000,async()=>(await get(`/api/roster?sport=NBA&team=${encodeURIComponent(team)}`)).players||[]),
    logs:player=>memo(caches.logs,`${player.id}`,10*60000,async()=>{
      const q=new URLSearchParams({sport:'NBA',id:String(player.id),name:player.name,team:player.team||''});
      const data=await get(`/api/player-logs?${q}`);if(!Array.isArray(data.rows)||!data.rows.length)throw Error('no final game statistics');return data.rows;}),
    rankings:()=>{if(caches.rankings&&now()-caches.rankings.time<60000)return caches.rankings.promise;const promise=get('/api/defense-by-position');caches.rankings={time:now(),promise};promise.catch(()=>{caches.rankings=null;});return promise;},
    injuries:()=>{if(caches.injuries&&now()-caches.injuries.time<5*60000)return caches.injuries.promise;const promise=get('/api/nba/injuries');caches.injuries={time:now(),promise};promise.catch(()=>{caches.injuries=null;});return promise;}
  };
}
