import {SOCCER_DOMESTIC_LEAGUES} from '../public/soccer-model.mjs';

const snapshot=(result,competition)=>({competition,source:result.meta.source,fetchedAt:result.meta.fetchedAt,stale:!!result.meta.stale,partial:!!result.meta.partial,coverage:result.data.coverage||null});
const needsForm=games=>['fullTime','halfTime'].some(period=>games.filter(g=>g.status==='final'&&g[period]).length<40);

/** Supplement a sparse cup sample with actual club records, retaining their league IDs. */
export function createClubHistory({teams,teamGames,now=()=>Date.now()}={}){
 const resolutions=new Map(),pending=new Map();
 async function resolve(teamId,refresh){
  const old=resolutions.get(teamId);if(!refresh&&old&&now()-old.time<30*60000)return old.value;
  if(pending.has(teamId))return pending.get(teamId);
  const task=(async()=>{
   // Directory requests coalesce with other clubs' requests and run in batches of four.
   let unavailable=0;
   for(let i=0;i<SOCCER_DOMESTIC_LEAGUES.length;i+=4){
    const batch=SOCCER_DOMESTIC_LEAGUES.slice(i,i+4),results=await Promise.allSettled(batch.map(l=>teams(l.key,{refresh}))),matches=[];
    for(const [j,result] of results.entries()){
     if(result.status==='rejected'||result.value.meta.stale||result.value.meta.partial){unavailable++;continue;}
     const matching=result.value.data.teams.filter(t=>t.id===teamId);
     if(matching.length===1)matches.push(batch[j]);
    }
    if(matches.length>1)return {league:null,reason:'Ambiguous domestic affiliation; no domestic history was added.'};
    if(matches.length===1)return {league:matches[0],reason:'Exact ESPN club ID matched in the domestic competition directory.'};
   }
   return {league:null,reason:unavailable?'Domestic affiliation could not be verified from the available directories.':'No supported domestic directory contained this club ID.'};
  })();pending.set(teamId,task);
  try{const value=await task;resolutions.set(teamId,{time:now(),value});if(resolutions.size>128)resolutions.delete(resolutions.keys().next().value);return value;}finally{pending.delete(teamId);}
 }
 return async function researchHistory(key,teamId,{refresh=false}={}){
  if(key!=='uefa.champions')return teamGames(key,teamId,{refresh});
  const directory=await teams(key),canonical=String(teamId).startsWith('espn:team:')?String(teamId):'espn:team:'+teamId;
  if(!directory.data.teams.some(t=>t.id===canonical))throw Error('Choose a verified Champions League club.');
  const cup=await teamGames(key,canonical,{refresh});
  const base={...cup,data:{...cup.data,domesticLeague:null,historySources:[snapshot(cup,key)],historyNote:'Champions League history is sufficient; no domestic supplement was requested.'}};
  if(!needsForm(cup.data.games))return base;
  const resolved=await resolve(canonical,refresh);base.data.historyNote=resolved.reason;
  if(!resolved.league)return base;
  try{
   const domestic=await teamGames(resolved.league.key,canonical,{refresh});
   // The model audits duplicates/conflicts and applies its own prior-date, score and venue checks.
   return {...cup,meta:{...cup.meta,source:'Verified UCL and domestic club history',stale:!!cup.meta.stale||!!domestic.meta.stale,partial:!!cup.meta.partial||!!domestic.meta.partial},data:{...cup.data,
    games:[...cup.data.games,...domestic.data.games],domesticLeague:resolved.league.key,
    historySources:[snapshot(cup,key),snapshot(domestic,resolved.league.key)],
    historyNote:`Domestic form from ${resolved.league.name} (${resolved.league.country}) supplements sparse UCL history. Opposition strength differs; no league-strength adjustment is inferred.`}};
  }catch{return {...base,data:{...base.data,historyNote:`${resolved.league.name} affiliation was verified, but its history could not be loaded. No domestic results were invented.`}};}
 };
}
