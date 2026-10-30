import {evidenceContext} from '../public/evidence-context.mjs';
/** Shared local, read-only league data service. Providers remain explicitly attributed. */
import {TEAMS,normalizeTeamName} from '../public/teams.mjs';
import {getTeamRoster} from './rosters.mjs';
import {getTeamLogs} from './team-logs.mjs';
import {getAutoPlayerLogs} from './auto-provider-logs.mjs';
import {getSchedule} from './schedule.mjs';
import {headToHeadGames,scoreSummary} from '../public/team-research.mjs';
import {dataFreshness} from './data-freshness.mjs';
import {NBA_API_VERSION,nbaTeam,playerId,seasonCount,playerRecords,formSummary,formOptions,bad,normalizedRoster,normalizedPlayer,normalizedTeamGames,normalizedSchedule,retainedHistory,snapshotChanges} from './nba-model.mjs';

const NBA_MODEL={nbaTeam,playerId,seasonCount,playerRecords,formSummary,formOptions,normalizedRoster,normalizedPlayer,normalizedTeamGames,normalizedSchedule};
export function createLeagueApi({league='NBA',models=NBA_MODEL,roster=getTeamRoster,teamLogs=getTeamLogs,playerLogs=getAutoPlayerLogs,schedule=getSchedule,store=null,now=()=>Date.now(),refreshMs=10000,failureMs=60000}={}){
 const {nbaTeam,playerId,seasonCount,playerRecords,formSummary,formOptions,normalizedRoster,normalizedPlayer,normalizedTeamGames,normalizedSchedule}=models;
 const prefix=league.toLowerCase();
 const cache=new Map(),pending=new Map(),failures=new Map();let calls=0,hits=0,active=0,storageWarning=null;const waiters=[];
 const stamp=()=>new Date(now()).toISOString();
 function envelope(data,meta={}){return {api:'PogePicks Sports API',apiVersion:NBA_API_VERSION,league,data,meta:{servedAt:stamp(),...meta}};}
 function remember(key,entry){cache.delete(key);cache.set(key,entry);if(cache.size>128)cache.delete(cache.keys().next().value);}
 function validate(key,data){const parts=key.split(':');if(parts[0]==='roster')return normalizedRoster(data,nbaTeam(parts[1]));if(parts[0]==='team')return normalizedTeamGames(data,nbaTeam(parts[1]),{now:now()});if(parts[0]==='schedule')return normalizedSchedule(data,{now:now(),days:Number(parts[1])});const selected=nbaTeam(parts[1]),identity={sport:league,id:parts[2],name:data.player?.name,team:selected.code};const value=normalizedPlayer(data,identity,{now:new Date(now())});return {...value,gameRecords:playerRecords(value.rows)};}
 function respond(key,entry,kind,extra={}){
  const data=validate(key,structuredClone(entry.data)),age=Math.max(0,now()-Date.parse(entry.meta.fetchedAt));
  data.cached=kind!=='fresh';data.stale=!!entry.meta.stale||extra.stale===true;if(data.health){data.sourceState=data.stale?'stale':data.cached?'cached':'fresh';data.freshness=dataFreshness({latestGame:data.health.latestGame,retrievedAt:data.retrievedAt,stale:data.stale,sport:league,now:now()});}
  return envelope(data,{...entry.meta,cache:kind,ageSeconds:Math.round(age/1000),checkedAt:new Date(entry.time).toISOString(),revision:entry.revision,storageWarning:storageWarning||store?.warning||null,...extra});
 }
 async function limited(read){if(active>=4)await new Promise(resolve=>waiters.push(resolve));else active++;try{return await read();}finally{const next=waiters.shift();if(next)next();else active--;}}
 async function load(key,ttl,refresh,read){
  if(pending.has(key))return structuredClone(await pending.get(key));
  if(pending.size>=24)bad(`Too many ${league} resources are loading. Retry shortly.`,429,'BUSY');
  const task=(async()=>{
   let old=cache.get(key),kind='memory';
   if(!old&&store){const disk=await store.read(key);if(disk)try{validate(key,disk.data);if(!disk.meta||!Number.isFinite(Date.parse(disk.meta.fetchedAt))||Date.parse(disk.meta.fetchedAt)>now()+60000)throw Error('Invalid time');old=disk;kind='disk';remember(key,old);}catch{storageWarning=`An invalid ${league} snapshot was ignored.`;}}
   const error=failures.get(key),age=old?now()-old.time:Infinity,sourceAge=old&&!key.startsWith('schedule:')?now()-Date.parse(old.meta.fetchedAt):age;
   if(old&&age>=0&&(!refresh&&Math.max(age,sourceAge)<(old.meta.stale?Math.min(ttl,60000):ttl)||refresh&&age<refreshMs)){hits++;return respond(key,old,kind,{refreshDeferred:refresh&&age<refreshMs,refreshAfterSeconds:Math.max(0,Math.ceil((refreshMs-age)/1000))});}
   const fallback=()=>{const maxAge=key.startsWith('roster:')?86400000:7*86400000;if(old&&!key.startsWith('schedule:')&&now()-Date.parse(old.meta.fetchedAt)<=maxAge){hits++;return respond(key,old,kind,{stale:true,warning:`${league} source unavailable; showing a validated previous snapshot with its original source time.`,retryAfterSeconds:Math.ceil(failureMs/1000)});}bad(`${league} data source is unavailable. Retry shortly; no simulated records were substituted.`,502,'SOURCE_UNAVAILABLE');};
   if(failures.has(key)&&now()-error<failureMs)return fallback();
   try{
    calls++;let data=await limited(read);data=validate(key,retainedHistory(data,old?.data,key));
    const rawAt=data.retrievedAt||data.fetchedAt||data.updatedAt||stamp(),sourceAt=Number.isFinite(Date.parse(rawAt))&&Date.parse(rawAt)<=now()+60000?new Date(rawAt).toISOString():null;
    if(!sourceAt)bad(`${league} source returned an invalid retrieval timestamp.`,502,'INVALID_SOURCE_DATA');
    const meta={fetchedAt:sourceAt,source:data.source||data.verifiedSource||`PogePicks canonical ${league} directory`,partial:!!data.partial,stale:!!data.stale,containsRetainedHistory:!!data.containsRetainedHistory,warning:data.warning||null,changes:snapshotChanges(old?.data,data,key)};
    const entry={time:now(),revision:(old?.revision||0)+1,data,meta};remember(key,entry);failures.delete(key);
    if(store)try{await store.save(key,entry);}catch{storageWarning=`${league} data loaded but could not be saved. Check private storage permissions or capacity.`;}
    return respond(key,entry,data.cached?'provider-cache':'fresh');
   }catch(error){failures.set(key,now());if(failures.size>128)failures.delete(failures.keys().next().value);if(old)return fallback();throw error;}
  })();
  pending.set(key,task);try{return structuredClone(await task);}finally{pending.delete(key);}
 }
 const api={
  teams:()=>envelope(TEAMS[league].map(t=>({...t,id:`${prefix}:${t.code}`})),{source:`PogePicks canonical ${league} franchise directory`,cache:'static'}),
  status:()=>envelope({available:true,scope:`Local ${league} data service`,cachedResources:cache.size,sourceLoads:calls,cacheHits:hits,inFlight:pending.size,activeLoads:active,capabilities:['teams','rosters','player-games','team-games','schedule','recent-form','head-to-head','recorded-context'],unavailable:['injuries','certified-live-scores','predictions','own-sportsbook-odds-feed'],storage:store?`Private per-user ${league} snapshots`:'Memory',limits:store?.limits||null,storageWarning:storageWarning||store?.warning||null,sources:[league==='NBA'?'NBA Stats (unofficial access)':league==='NFL'?'nflverse public weekly statistics':league==='MLB'?'MLB Stats API (public)':'NHL Web API (public)','ESPN public endpoints (unofficial)','Optional configured player-log provider'],resources:[...cache.entries()].map(([key,entry])=>({resource:key,fetchedAt:entry.meta.fetchedAt,checkedAt:new Date(entry.time).toISOString(),revision:entry.revision,source:entry.meta.source,partial:entry.meta.partial,stale:entry.meta.stale||failures.has(key),changes:entry.meta.changes}))},{source:'Local service diagnostics; this does not test upstream availability'}),
  roster:async(team,{refresh=false}={})=>{
   const selected=nbaTeam(team);
   return load(`roster:${selected.code}`,30*60000,refresh,async()=>normalizedRoster(await roster(league,selected.code,refresh),selected));
  },
  playerGames:async(id,team,{refresh=false,name=null}={})=>{
   const rawId=playerId(id),selected=nbaTeam(team),directory=await api.roster(selected.code);
   const matches=directory.data.players.filter(p=>String(p.id)===rawId);if(matches.length!==1)bad('Player is not uniquely present on this team roster. Reload the roster.',404,'PLAYER_NOT_FOUND');
   const player=matches[0];if(name&&normalizeTeamName(name)!==normalizeTeamName(player.name))bad('Player name and roster ID do not match. Reload the roster.',409,'IDENTITY_MISMATCH');
   const result=await load(`player:${selected.code}:${rawId}`,5*60000,refresh,async()=>{
    const identity={sport:league,id:rawId,name:player.name,team:selected.code};
    const value=normalizedPlayer(await playerLogs({...identity,refresh}),identity,{now:new Date(now())});
    const providerIds={espn:rawId};for(const kind of ['mlb','nhl'])if(/^\d{1,20}$/.test(String(value.providerIds?.[kind]||'')))providerIds[kind]=String(value.providerIds[kind]);if(/^\d{1,20}$/.test(String(value.providerIds?.nbaStats||'')))providerIds.nbaStats=String(value.providerIds.nbaStats);if(league==='NFL'&&/^00-\d{7}$/.test(value.providerIds?.nflverse||''))providerIds.nflverse=value.providerIds.nflverse;
    return {...value,team:selected.code,teamId:selected.id,player:{id:`espn:${rawId}`,name:player.name,rosterTeamId:selected.id,providerIds},gameRecords:playerRecords(value.rows)};
   });
   result.data.context=evidenceContext(result.data.gameRecords,{asOf:stamp()});
   if(directory.meta.stale){result.meta.rosterStale=true;result.meta.warning=[result.meta.warning,'Player identity came from an offline roster snapshot.'].filter(Boolean).join(' ');}
   return result;
  },
  teamGames:async(team,{seasons=2,refresh=false}={})=>{
   const selected=nbaTeam(team),count=seasonCount(seasons);
   return load(`team:${selected.code}:${count}`,5*60000,refresh,async()=>normalizedTeamGames(await teamLogs({sport:league,team:selected.code,seasonCount:count,refresh}),selected,{now:now()}));
  },
  schedule:async({days=7,refresh=false}={})=>{
   if(!Number.isInteger(Number(days))||Number(days)<1||Number(days)>14)bad('Choose 1–14 schedule days.');
   return load(`schedule:${Number(days)}`,60000,refresh,async()=>normalizedSchedule(await schedule(league,{days:Number(days),force:refresh,now:now()}),{now:now(),days:Number(days)}));
  },
  form:async(id,team,options={})=>{formOptions(options);const result=await api.playerGames(id,team,options);return envelope({player:result.data.player,...formSummary(result.data.gameRecords,options)},result.meta);},
  headToHead:async(team,opponent,options={})=>{
   const a=nbaTeam(team),b=nbaTeam(opponent);if(a.code===b.code)bad('Choose two different teams.');seasonCount(options.seasons??2);const comparisonLine=formOptions({line:options.line??null}).line;
   const [left,right]=await Promise.all([api.teamGames(a.code,options),api.teamGames(b.code,options)]);
   const byId=new Map(left.data.games.filter(g=>g.opponent===b.code).map(g=>[g.id,g])),conflicts=new Set();
   for(const g of right.data.games.filter(g=>g.opponent===a.code)){const match=byId.get(g.id);if(match&&(match.date!==g.date||match.scoreFor!==g.scoreAgainst||match.scoreAgainst!==g.scoreFor||typeof g.home==='boolean'&&match.home===g.home))conflicts.add(g.id);}
   const games=headToHeadGames(left.data.games,right.data.games,a.code,b.code).filter(g=>!conflicts.has(g.id)),partial=left.meta.partial||right.meta.partial||conflicts.size>0;
   return envelope({teamId:a.id,opponentId:b.id,games,conflictingGames:conflicts.size,summary:scoreSummary(games,{line:comparisonLine??NaN}),partial},
    {source:left.meta.source,fetchedAt:[left.meta.fetchedAt,right.meta.fetchedAt].sort()[0],partial,stale:left.meta.stale||right.meta.stale,warning:conflicts.size?'Conflicting head-to-head scores were excluded.':null});
  }
 };return api;
}
