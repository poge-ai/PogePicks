/** Local, read-only NBA data service. Providers remain explicitly attributed. */
import {TEAMS,normalizeTeamName} from '../public/teams.mjs';
import {getTeamRoster} from './rosters.mjs';
import {getTeamLogs} from './team-logs.mjs';
import {getAutoPlayerLogs} from './auto-provider-logs.mjs';
import {getSchedule} from './schedule.mjs';
import {withDataReliability} from './data-reliability.mjs';
import {headToHeadGames,scoreSummary} from '../public/team-research.mjs';
import {NBA_API_VERSION,nbaTeam,playerId,seasonCount,playerRecords,formSummary,bad,teamCode} from './nba-model.mjs';

export function createNbaApi({roster=getTeamRoster,teamLogs=getTeamLogs,playerLogs=getAutoPlayerLogs,schedule=getSchedule,now=()=>Date.now()}={}){
 const cache=new Map(),pending=new Map();let calls=0,hits=0;
 const stamp=()=>new Date(now()).toISOString();
 function envelope(data,meta={}){return {api:'PogePicks Sports API',apiVersion:NBA_API_VERSION,league:'NBA',data,meta:{servedAt:stamp(),...meta}};}
 async function load(key,ttl,refresh,read){
  const old=cache.get(key);if(!refresh&&old&&now()-old.time<ttl){hits++;return envelope(structuredClone(old.data),{...old.meta,cache:'memory'});}
  if(pending.has(key))return pending.get(key);
  const task=(async()=>{calls++;const data=await read(),sourceAt=data.retrievedAt||data.fetchedAt||data.updatedAt||stamp();const meta={fetchedAt:sourceAt,source:data.source||data.verifiedSource||'PogePicks canonical NBA directory',partial:!!data.partial,stale:!!data.stale,warning:data.warning||null,cache:data.cached?'provider-cache':'fresh'};cache.set(key,{time:now(),data,meta});if(cache.size>200)cache.delete(cache.keys().next().value);return envelope(structuredClone(data),meta);})();
  pending.set(key,task);try{return await task;}finally{pending.delete(key);}
 }
 const api={
  teams:()=>envelope(TEAMS.NBA.map(t=>({...t,id:`nba:${t.code}`})),{source:'PogePicks canonical NBA franchise directory',cache:'static'}),
  status:()=>envelope({available:true,scope:'Local NBA data service',cachedResources:cache.size,sourceLoads:calls,cacheHits:hits,inFlight:pending.size,capabilities:['teams','rosters','player-games','team-games','schedule','recent-form','head-to-head'],unavailable:['injuries','certified-live-scores','predictions','own-sportsbook-odds-feed'],storage:'Memory',sources:['NBA Stats (unofficial access)','ESPN public endpoints (unofficial)','Optional configured player-log provider']},{source:'Local service diagnostics; this does not test upstream availability'}),
  roster:async(team,{refresh=false}={})=>{
   const selected=nbaTeam(team);
   return load(`roster:${selected.code}`,6*3600000,refresh,async()=>{const value=await roster('NBA',selected.code,refresh);return {...value,teamId:selected.id,players:value.players.map(p=>({...p,nbaApiId:`espn:${p.id}`,providerIds:{espn:String(p.id)}}))};});
  },
  playerGames:async(id,team,{refresh=false,name=null}={})=>{
   const rawId=playerId(id),selected=nbaTeam(team),directory=await api.roster(selected.code);
   const matches=directory.data.players.filter(p=>String(p.id)===rawId);if(matches.length!==1)bad('Player is not uniquely present on this team roster. Reload the roster.',404,'PLAYER_NOT_FOUND');
   const player=matches[0];if(name&&normalizeTeamName(name)!==normalizeTeamName(player.name))bad('Player name and roster ID do not match. Reload the roster.',409,'IDENTITY_MISMATCH');
   return load(`player:${selected.code}:${rawId}`,15*60000,refresh,async()=>{
    const identity={sport:'NBA',id:rawId,name:player.name,team:selected.code};
    const value=withDataReliability(await playerLogs({...identity,refresh}),identity,{now:new Date(now())});
    return {...value,team:selected.code,teamId:selected.id,player:{id:`espn:${rawId}`,name:player.name,rosterTeamId:selected.id,providerIds:{espn:rawId}},gameRecords:playerRecords(value.rows)};
   });
  },
  teamGames:async(team,{seasons=2,refresh=false}={})=>{
   const selected=nbaTeam(team),count=seasonCount(seasons);
   return load(`team:${selected.code}:${count}`,15*60000,refresh,async()=>{const value=await teamLogs({sport:'NBA',team:selected.code,seasonCount:count,refresh});return {...value,teamId:selected.id,games:value.games.map(g=>({...g,nbaApiId:`espn:game:${g.id}`,teamId:selected.id,opponentId:`nba:${g.opponent}`}))};});
  },
  schedule:async({days=7,refresh=false}={})=>{
   if(!Number.isInteger(Number(days))||Number(days)<1||Number(days)>14)bad('Choose 1–14 schedule days.');
   return load(`schedule:${Number(days)}`,60000,refresh,async()=>{const value=await schedule('NBA',{days:Number(days),force:refresh,now:now()});return {...value,events:value.events.map(g=>({...g,homeTeamId:`nba:${teamCode(g.homeTeam)}`,awayTeamId:`nba:${teamCode(g.awayTeam)}`}))};});
  },
  form:async(id,team,options={})=>{const result=await api.playerGames(id,team,options);return envelope({player:result.data.player,...formSummary(result.data.gameRecords,options)},result.meta);},
  headToHead:async(team,opponent,options={})=>{
   const a=nbaTeam(team),b=nbaTeam(opponent);if(a.code===b.code)bad('Choose two different teams.');
   const [left,right]=await Promise.all([api.teamGames(a.code,options),api.teamGames(b.code,options)]);
   const games=headToHeadGames(left.data.games,right.data.games,a.code,b.code);
   return envelope({teamId:a.id,opponentId:b.id,games,summary:scoreSummary(games,{line:options.line==null?NaN:Number(options.line)}),partial:left.meta.partial||right.meta.partial},
    {source:left.meta.source,fetchedAt:[left.meta.fetchedAt,right.meta.fetchedAt].sort()[0],partial:left.meta.partial||right.meta.partial,stale:left.meta.stale||right.meta.stale});
  }
 };return api;
}
