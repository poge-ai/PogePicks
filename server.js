import {diagnoseThrees} from './lib/threes-diagnostic.mjs';
import {createSiteAccess} from './lib/site-access.mjs';
import {createCountLeagueApi,countLeagueOpenApi} from './lib/count-league-api.mjs';
import {createSoccerMarketService} from './lib/soccer-market-service.mjs';
import {createSoccerApi,SOCCER_CACHE_KEY_PATTERN} from './lib/soccer-api.mjs';
import {createSoccerService} from './lib/soccer-service.mjs';
import {routeSoccerApi} from './lib/soccer-http.mjs';
import {createFootballApi} from './lib/football-api.mjs';
import {footballOpenApi} from './lib/football-openapi.mjs';
import {createSportsStore} from './lib/nba-store.mjs';
import {createExtrasService,validDay,validEventId} from './lib/nba-extras.mjs';
import {createDefenseService} from './lib/defense-position.mjs';
/** PogePicks demo server. Node 18+; no npm dependencies required. */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {verifyOddsKey, isConfigured, healthMessage} from './lib/odds-health.mjs';
import {getTeamRoster} from './lib/rosters.mjs';
import {getTeamLogs} from './lib/team-logs.mjs';
import {normalizeMarketPayload} from './public/markets.mjs';
import {createMarketHistory,validateHistoryQuery} from './lib/market-history.mjs';
import {getAutoPlayerLogs} from './lib/auto-provider-logs.mjs';
import {getRealtimePlayerLogs} from './lib/realtime-sports.mjs';
import {verifyRealtimeKey,normalizeRealtimeKey} from './lib/realtime-auth.mjs';
import {dataFreshness} from './lib/data-freshness.mjs';
import {withDataReliability} from './lib/data-reliability.mjs';
import {cacheKey,loadProviderCache,saveProviderCache} from './lib/provider-cache.mjs';
import {createHash} from 'node:crypto';
import {getSchedule,reconcileOddsEvents} from './lib/schedule.mjs';
import {TEAM_COUNTS} from './public/teams.mjs';
import {VERSION} from './public/release.mjs';
import {createUserConfig} from './lib/user-config.mjs';
import {resolveBookSelection} from './public/bookmakers.mjs';
import {createNbaApi} from './lib/nba-api.mjs';
import {routeNbaApi} from './lib/nba-http.mjs';
import {createNbaStore} from './lib/nba-store.mjs';
import {createGeneratorService} from './lib/nba-generator-service.mjs';
import {createWorkbenchStore} from './lib/workbench-store.mjs';
import {createPriceAlerts} from './lib/price-alerts.mjs';
import {parseBackup,auditPaper} from './public/workbench-audit.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');

const userConfig=await createUserConfig({root:ROOT});
// Preserve existing non-secret project settings; credentials use the shared store.
for(const [name,value] of Object.entries(userConfig.legacy))
  if(!['ODDS_API_KEY','REALTIME_SPORTS_API_KEY'].includes(name)&&!process.env[name])process.env[name]=value;

const PORT = Number(process.env.PORT || 3000);
const siteAccess=createSiteAccess({port:PORT});
const marketHistory=createMarketHistory();
const toolsStore=createWorkbenchStore();
const oddsContexts=new Map();
const priceAlerts=createPriceAlerts({store:toolsStore,resolveContext:value=>oddsContexts.get(contextId(value)),fetchQuotes:context=>fetchEventPrices(context,true)});
const contextId=value=>JSON.stringify([value?.sport,value?.eventId,value?.market,value?.books||'us']);
let KEY = userConfig.keys.ODDS_API_KEY;
let REALTIME_KEY = userConfig.keys.REALTIME_SPORTS_API_KEY;
const playerLogRequests = new Map();
const REALTIME_TTL = 5 * 60 * 1000;
const REALTIME_STALE_TTL = 24 * 60 * 60 * 1000;
let realtimeLastError = null;
let realtimeAuth = {verified:false,code:'NOT_TESTED',message:'Use Test connection to check your key.'};
let realtimeAuthExpiry=0;
async function realtimeDiagnostic(force=false){
 if(!REALTIME_KEY)return {configured:false,verified:false,code:'NOT_CONFIGURED',message:'No optional provider key saved.'};
 if(!force&&Date.now()<realtimeAuthExpiry)return {...realtimeAuth,configured:true};
 realtimeAuth=await verifyRealtimeKey(REALTIME_KEY);
 realtimeAuthExpiry=Date.now()+60_000;
 return realtimeAuth;
}
let realtimeLastSuccess = null;
let realtimeCooldownUntil = 0;
let healthCache = null;
async function diagnostic(force = false) {
  if (!force && healthCache && healthCache.expires > Date.now()) return healthCache.value;
  const value = await verifyOddsKey(KEY);
  healthCache = { value, expires: Date.now() + 45_000 };
  return value;
}
const SPORTS = new Set(['basketball_nba', 'americanfootball_nfl', 'baseball_mlb', 'icehockey_nhl']);
const MARKETS = {
  basketball_nba: new Set(['player_points','player_rebounds','player_assists','player_threes','player_points_rebounds_assists','player_points_rebounds','player_points_assists','player_rebounds_assists','player_blocks','player_steals','player_blocks_steals','player_turnovers','player_points_alternate','player_rebounds_alternate','player_assists_alternate','player_threes_alternate','totals','spreads','h2h']),
  americanfootball_nfl: new Set(['player_pass_yds','player_reception_yds','player_rush_yds','player_receptions','player_pass_tds','totals','spreads','h2h']),
  baseball_mlb: new Set(['batter_hits','batter_total_bases','batter_rbis','pitcher_strikeouts','pitcher_outs','totals','spreads','h2h']),
  icehockey_nhl: new Set(['player_shots_on_goal','player_points','player_goals','player_assists','player_total_saves','totals','spreads','h2h'])
};
const cache = new Map();

const json = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(data));
};

async function providerFetch(url, cacheKey, ttlMs, force=false) {
  const old = cache.get(cacheKey);
  if (!force && old && old.expires > Date.now()) return old.value;
  const target = new URL(url, 'https://api.the-odds-api.com');
  target.searchParams.set('apiKey', KEY);
  if (!target.searchParams.has('regions') && !target.searchParams.has('bookmakers')) target.searchParams.set('regions', 'us');
  target.searchParams.set('oddsFormat', 'american');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  let response;
  try { response = await fetch(target, { signal: controller.signal }); }
  finally { clearTimeout(timeout); }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(healthMessage(response.status));
    error.status = response.status;
    throw error;
  }
  const value = { data: payload, remaining: response.headers.get('x-requests-remaining'), fetchedAt: new Date().toISOString() };
  cache.set(cacheKey, { value, expires: Date.now() + ttlMs });
  if (cache.size > 100) cache.delete(cache.keys().next().value);
  return value;
}

async function fetchEventPrices({sport,eventId,market,books='us',refresh=false},force=false){
 const requested=market.split(',');if(requested.length>5||new Set(requested).size!==requested.length||requested.some(m=>!MARKETS[sport]?.has(m)))throw Object.assign(Error('Unsupported price markets.'),{status:400});
 const selection=resolveBookSelection(books);
 const selector=selection.mode==='bookmakers'?`bookmakers=${encodeURIComponent(selection.value)}`:`regions=${encodeURIComponent(selection.value)}`;
 const value=await providerFetch(`/v4/sports/${sport}/events/${encodeURIComponent(eventId)}/odds?markets=${encodeURIComponent(market)}&${selector}`,`odds-${sport}-${eventId}-${market}-${selection.id}`,30_000,force||refresh);
 const league={basketball_nba:'NBA',americanfootball_nfl:'NFL',baseball_mlb:'MLB',icehockey_nhl:'NHL'}[sport];
 const parts=requested.map(m=>normalizeMarketPayload(value.data,{sport:league,eventId,market:m})),normalized={...parts[0],outcomes:parts.flatMap(p=>p.outcomes),rejected:parts.reduce((n,p)=>n+p.rejected,0)};
 if(selection.mode==='bookmakers'){const count=normalized.outcomes.length;normalized.outcomes=normalized.outcomes.filter(q=>selection.keys.includes(q.bookmakerKey));normalized.rejected+=count-normalized.outcomes.length;}
 let historyWarning=null;
 try{for(const m of requested)await marketHistory.append(sport,eventId,m,normalized.outcomes.filter(q=>q.market===m),value.fetchedAt);}catch{historyWarning='Prices loaded, but this observation could not be saved to local history.';}
 const context={sport,eventId,market,books:selection.id,startsAt:normalized.event.startsAt,outcomes:normalized.outcomes.map(q=>({...q,eventLabel:`${normalized.event.awayTeam} @ ${normalized.event.homeTeam}`,startsAt:normalized.event.startsAt,observedAt:value.fetchedAt,sourceKind:'live'}))};
 oddsContexts.set(contextId(context),context);if(oddsContexts.size>100)oddsContexts.delete(oddsContexts.keys().next().value);
 return {...normalized,outcomes:context.outcomes,market,selection:selection.label,selectionId:selection.id,sourceCount:new Set(normalized.outcomes.map(q=>q.bookmakerKey)).size,remaining:value.remaining,fetchedAt:value.fetchedAt,historyWarning};
}

async function loadPlayerLogs({sport,id,name,team,refresh=false}){
    // Coalesce simultaneous browser requests for the same athlete to avoid duplicate
    // provider calls and credit consumption. Refresh intentionally bypasses TTL.
    const requestKey=JSON.stringify([sport,id,name,team,refresh,Boolean(REALTIME_KEY)]);
    let task=playerLogRequests.get(requestKey);
    if(!task){
      task=(async()=>{
        const identity={sport,id,name,team};
        const audited=value=>withDataReliability(value,identity);
        let premiumWarning='';
        let previous=null;
        if(REALTIME_KEY){
          // Hash the credential into the cache namespace; the key itself is NEVER stored.
          const keyDigest=createHash('sha256').update(REALTIME_KEY).digest('hex').slice(0,16);
          const diskKey=`${keyDigest}:${cacheKey(identity)}`;
          previous=await loadProviderCache(diskKey,{staleMs:REALTIME_STALE_TTL});
          if(!refresh&&previous?.ageMs<REALTIME_TTL){
            try{const result=audited({...previous.value,cached:true,stale:false});return {...result,freshness:dataFreshness({latestGame:result.health.latestGame,retrievedAt:result.retrievedAt,sport})};}catch{previous=null;}
          }
          if(Date.now()<realtimeCooldownUntil){
            premiumWarning=`Optional provider temporarily paused after an API error; next retry after ${new Date(realtimeCooldownUntil).toLocaleTimeString()}. `;
          }else{
            try{
              const live=audited(await getRealtimePlayerLogs({sport,id,name,team,key:REALTIME_KEY}));
              await saveProviderCache(diskKey,live).catch(error=>console.warn('Provider cache could not be saved:',error.message));
              realtimeLastSuccess=new Date().toISOString();realtimeLastError=null;realtimeCooldownUntil=0;
              return {...live,freshness:dataFreshness({latestGame:live.health.latestGame,retrievedAt:live.retrievedAt,sport})};
            }catch(err){
              realtimeLastError={at:new Date().toISOString(),message:err.message};
              // Throttle repeated provider errors without exposing the private key.
              if([401,403,429].includes(err.status))realtimeCooldownUntil=Date.now()+10*60*1000;
              premiumWarning=`Optional Realtime Sports API unavailable: ${err.message}. `;
            }
          }
        }
        try{
          const fallback=audited(await getAutoPlayerLogs({sport,id,name,team,refresh}));
          return {...fallback,warning:premiumWarning+(fallback.warning||''),freshness:dataFreshness({latestGame:fallback.health.latestGame,retrievedAt:fallback.retrievedAt,sport,stale:fallback.stale})};
        }catch(error){
          if(previous){
            try{
              const cached=audited({...previous.value,cached:true,stale:true,warning:`Providers unavailable; previously saved data may be outdated. ${premiumWarning}${error.message}`});
              return {...cached,freshness:dataFreshness({latestGame:cached.health.latestGame,retrievedAt:cached.retrievedAt,sport,stale:true})};
            }catch{/* invalid saved results are never presented */}
          }
          throw Object.assign(Error(`Automatic ${sport} game logs unavailable: ${premiumWarning}${error.message}. No simulated values substituted.`),{status:error.status===400?400:502});
        }
      })();
      playerLogRequests.set(requestKey,task);
      task.finally(()=>{if(playerLogRequests.get(requestKey)===task)playerLogRequests.delete(requestKey);}).catch(()=>{});
    }
  return task;
}
const nbaApi=createNbaApi({playerLogs:loadPlayerLogs,store:createNbaStore()});
const extrasService=createExtrasService();
const defenseService=createDefenseService({store:createSportsStore({namespace:'nba-dvp-v1',keyPattern:/^dvp:NBA$/})});
const soccerApi=createSoccerApi({store:createSportsStore({namespace:'soccer-api-v6',keyPattern:SOCCER_CACHE_KEY_PATTERN})});
const soccerMarketService=createSoccerMarketService({api:soccerApi});
const soccerService=createSoccerService({api:soccerApi,providerFetch,hasOddsKey:()=>isConfigured(KEY),checkOdds:()=>diagnostic(),getSettings:()=>toolsStore.read()});
const footballApi=createFootballApi({playerLogs:loadPlayerLogs,store:createSportsStore({namespace:'football-api-v2',keyPattern:/^(roster:[A-Z]{2,3}|player:[A-Z]{2,3}:\d{1,20}|team:[A-Z]{2,3}:[235]|schedule:(?:[1-9]|1[0-4]))$/})});
const extraApis=Object.fromEntries(['MLB','NHL'].map(league=>[league,createCountLeagueApi({league,playerLogs:loadPlayerLogs,store:createSportsStore({namespace:league.toLowerCase()+'-api-v1',keyPattern:/^(roster:[A-Z]{2,3}|player:[A-Z]{2,3}:\d{1,20}|team:[A-Z]{2,3}:[235]|schedule:(?:[1-9]|1[0-4]))$/})})]));
const extraGenerators=Object.fromEntries(Object.entries(extraApis).map(([league,api])=>[league,createGeneratorService({league,nbaApi:api,getSchedule:options=>getSchedule(league,options),getPrices:context=>fetchEventPrices(context),getSettings:()=>toolsStore.read(),hasOddsKey:()=>isConfigured(KEY)})]));
const leagueApis={NBA:nbaApi,NFL:footballApi,...extraApis};
const footballGenerator=createGeneratorService({league:'NFL',nbaApi:footballApi,getSchedule:options=>getSchedule('NFL',options),getPrices:context=>fetchEventPrices(context,false),getSettings:()=>toolsStore.read(),hasOddsKey:()=>isConfigured(KEY)});
const generatorService=createGeneratorService({nbaApi,getSchedule:options=>getSchedule('NBA',options),getPrices:context=>fetchEventPrices(context,false),getSettings:()=>toolsStore.read(),hasOddsKey:()=>isConfigured(KEY)});
const leagueLegacy=(result,field='nbaApi')=>({...result.data,[field]:{apiVersion:result.apiVersion,...result.meta},warning:[result.data.warning,result.meta.warning].filter((v,i,a)=>v&&a.indexOf(v)===i).join(' ')});
const verifiedSchedule=async(league,options)=>options.includeStarted?getSchedule(league,options):leagueLegacy(await leagueApis[league].schedule({days:options.days??14,refresh:options.force===true}),league.toLowerCase()+'Api');

async function handleApi(url, res) {
  for(const league of ['MLB','NHL']){const base='/api/v1/'+league.toLowerCase();if(url.pathname===base||url.pathname.startsWith(base+'/')){const result=await routeNbaApi(url,extraApis[league],{league,base,openApi:()=>countLeagueOpenApi(league),defaultStat:league==='MLB'?'hits':'shots_on_goal'});return json(res,result.status,result.body);}}
  if(url.pathname==='/api/v1/soccer'||url.pathname.startsWith('/api/v1/soccer/')){const result=await routeSoccerApi(url,soccerApi);return json(res,result.status,result.body);}
  if(url.pathname==='/api/soccer-prices'){const p=url.searchParams;if([...p.keys()].some(k=>!['league','eventId','books','refresh','includeInProgress'].includes(k)||p.getAll(k).length!==1))return json(res,400,{error:'Unsupported or duplicate price query.'});try{for(const flag of ['refresh','includeInProgress'])if(p.has(flag)&&!['0','1'].includes(p.get(flag)))return json(res,400,{error:'Use '+flag+'=0 or '+flag+'=1.'});return json(res,200,await soccerService.prices({...Object.fromEntries(p),refresh:p.get('refresh')==='1',includeInProgress:p.get('includeInProgress')==='1'}));}catch(error){const known=['INVALID_REQUEST','SOURCE_UNAVAILABLE','SOURCE_PROFILE_CONFLICT','ODDS_KEY_REQUIRED','EVENT_UNAVAILABLE'].includes(error.code);return json(res,known?error.status||400:502,{error:known?error.message:'Soccer prices unavailable. Verify the odds connection and try again.'});}}
  if(url.pathname==='/api/v1/football'||url.pathname.startsWith('/api/v1/football/')){const result=await routeNbaApi(url,footballApi,{league:'NFL',base:'/api/v1/football',openApi:footballOpenApi,defaultStat:'pass_yds'});return json(res,result.status,result.body);}
  if(url.pathname==='/api/v1/nba'||url.pathname.startsWith('/api/v1/nba/')){const result=await routeNbaApi(url,nbaApi);return json(res,result.status,result.body);}
  if(['/api/nba/games','/api/nba/box-score','/api/nba/injuries'].includes(url.pathname)){
   const p=url.searchParams,allowed={'/api/nba/games':['date'],'/api/nba/box-score':['event'],'/api/nba/injuries':[]}[url.pathname];
   if([...p.keys()].some(k=>!allowed.includes(k)||p.getAll(k).length!==1))return json(res,400,{error:'Unknown or repeated query parameter.'});
   try{
    if(url.pathname==='/api/nba/games'){const day=p.get('date')||new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York'}).replaceAll('-','');if(!validDay(day))return json(res,400,{error:'Use a date like 20261223.'});return json(res,200,await extrasService.games(day));}
    if(url.pathname==='/api/nba/box-score'){if(!validEventId(p.get('event')))return json(res,400,{error:'Use a numeric game id.'});return json(res,200,await extrasService.boxScore(p.get('event')));}
    return json(res,200,await extrasService.injuries());
   }catch(error){return json(res,error.status===400?400:502,{error:error.status===400?error.message:'This NBA data is unavailable right now. Try again shortly.'});}
  }
  if(url.pathname==='/api/defense-by-position'){
   const p=url.searchParams;
   if([...p.keys()].some(k=>!['sport','refresh'].includes(k)||p.getAll(k).length!==1)||(p.has('sport')&&p.get('sport')!=='NBA')||(p.has('refresh')&&!['0','1'].includes(p.get('refresh'))))return json(res,400,{error:'Use sport=NBA and refresh=0 or refresh=1.'});
   try{return json(res,200,await defenseService.get({refresh:p.get('refresh')==='1'}));}
   catch{return json(res,502,{error:'Defense rankings are unavailable right now.'});}
  }
  if(url.pathname==='/api/tools'){
   try{return json(res,200,{state:await toolsStore.read(),alerts:await priceAlerts.status()});}catch(error){return json(res,error.status||500,{error:error.message});}
  }
  if(url.pathname==='/api/odds-history'){
    const sport=url.searchParams.get('sport'),eventId=url.searchParams.get('eventId'),market=url.searchParams.get('market');
    try{validateHistoryQuery(sport,eventId,market);return json(res,200,{quotes:await marketHistory.read(sport,eventId,market),source:'Locally observed provider quotes',retentionDays:30,maxRecords:2400});}
    catch(error){return json(res,error.status||500,{error:error.status?error.message:'Local quote history could not be read.'});}
  }
  if (url.pathname === '/api/team-logs') {
    try {const sport=url.searchParams.get('sport'),team=url.searchParams.get('team'),seasons=Number(url.searchParams.get('seasons')??2),refresh=url.searchParams.get('refresh')==='1';if(!leagueApis[sport])throw Object.assign(Error('Choose a supported league.'),{status:400});return json(res,200,sport==='NBA'?leagueLegacy(await nbaApi.teamGames(team,{seasons,refresh})):leagueLegacy(await leagueApis[sport].teamGames(team,{seasons,refresh}),sport.toLowerCase()+'Api'));}
    catch(error){return json(res,error.status||502,{error:`Could not load completed team scores: ${error.message}`});}
  }
  if (url.pathname === '/api/realtime-verify') return json(res,200,await realtimeDiagnostic(true));
  if (url.pathname === '/api/status') return json(res, 200, {configured:isConfigured(KEY), provider:'The Odds API', version:VERSION, teamCounts:TEAM_COUNTS,credentialStorage:{scope:'This computer and user account, shared across releases',warning:userConfig.warning}, statsSource:REALTIME_KEY?'Realtime Sports API (optional) → NBA Stats / nflverse / MLB / NHL Web API → ESPN fallback':'NBA Stats / nflverse / MLB / NHL Web API → ESPN fallback', realtimeConfigured:Boolean(REALTIME_KEY),realtimeProvider:'Realtime Sports API (not Real Sports / realsports.io)',realtimeAuth:{verified:realtimeAuth.verified,code:realtimeAuth.code,message:realtimeAuth.message,checkedAt:realtimeAuth.checkedAt||null,remaining:realtimeAuth.remaining??null},dataService:{premium:REALTIME_KEY?(realtimeCooldownUntil>Date.now()?'paused':realtimeLastSuccess?'last_sync_ok':realtimeLastError?'error':'not_tested'):'not_configured',lastSuccess:realtimeLastSuccess,lastError:realtimeLastError?.at||null,cooldownUntil:realtimeCooldownUntil>Date.now()?new Date(realtimeCooldownUntil).toISOString():null}, oddsSource:'The Odds API (optional)'});
  if (url.pathname === '/api/roster') {
    const sport = url.searchParams.get('sport');
    const team = url.searchParams.get('team');
    try { const refresh=url.searchParams.get('refresh')==='1';if(!leagueApis[sport])throw Object.assign(Error('Choose a supported league.'),{status:400});return json(res,200,sport==='NBA'?leagueLegacy(await nbaApi.roster(team,{refresh})):leagueLegacy(await leagueApis[sport].roster(team,{refresh}),sport.toLowerCase()+'Api')); }
    catch(error) {return json(res,error.status || 502,{error:`Could not load player roster: ${error.message}. The live roster directory is an unofficial service; imported game logs still work offline.`});}
  }
  if (url.pathname === '/api/diagnose-threes') {
    const id=url.searchParams.get('id'),name=(url.searchParams.get('name')||'').trim().slice(0,100),team=(url.searchParams.get('team')||'').trim().slice(0,4);
    if(!/^\d{1,20}$/.test(id||'')||!name)return json(res,400,{error:'Select a named player from the team roster.'});
    try{return json(res,200,await diagnoseThrees({id,name,team}));}
    catch(error){return json(res,502,{error:`The check itself failed: ${error.message}`});}
  }
  if (url.pathname === '/api/player-logs') {
    const sport=url.searchParams.get('sport'), id=url.searchParams.get('id');
    const name=(url.searchParams.get('name')||'').trim().slice(0,100),team=(url.searchParams.get('team')||'').trim().slice(0,4);
    if(!['NBA','NFL','MLB','NHL'].includes(sport))return json(res,400,{error:'Unsupported league.'});
    if(!/^\d{1,20}$/.test(id||'')||!name)return json(res,400,{error:'Select a named player from the team roster.'});
    const refresh=url.searchParams.get('refresh')==='1';
    try{return json(res,200,sport==='NBA'?leagueLegacy(await nbaApi.playerGames('espn:'+id,team,{name,refresh})):leagueLegacy(await leagueApis[sport].playerGames('espn:'+id,team,{name,refresh}),sport.toLowerCase()+'Api'));}
    catch(error){return json(res,error.status||502,{error:error.message});}
  }
  if (url.pathname === '/api/diagnostics') return json(res, 200, { ...(await diagnostic(url.searchParams.get('refresh') === '1')), version:VERSION});
  if(['/api/schedule','/api/events'].includes(url.pathname)&&url.searchParams.has('days')&&(url.searchParams.getAll('days').length!==1||!/^(?:[1-9]|1[0-4])$/.test(url.searchParams.get('days'))))return json(res,400,{error:'Choose 1–14 schedule days.'});
  if (url.pathname === '/api/schedule') {
    const sportCode=url.searchParams.get('sport');
    if (!SPORTS.has(sportCode)) return json(res,400,{error:'Unsupported sport.'});
    const league={basketball_nba:'NBA',americanfootball_nfl:'NFL',baseball_mlb:'MLB',icehockey_nhl:'NHL'}[sportCode];
    try{return json(res,200,await verifiedSchedule(league,{days:Number(url.searchParams.get('days')||7),force:url.searchParams.get('refresh')==='1',includeStarted:url.searchParams.get('includeStarted')==='1'}));}
    catch(error){return json(res,502,{error:`Could not verify games against the public schedule service: ${error.message}. No unverified schedule is shown.`});}
  }
  if (!['/api/events','/api/event-odds'].includes(url.pathname)) return json(res, 404, {error:'Unknown API route.'});
  if (!isConfigured(KEY)) return json(res, 503, { error: 'No API key configured. Use the Connect API Key form in Live odds explorer.' });
  const sport = url.searchParams.get('sport');
  if (!SPORTS.has(sport)) return json(res, 400, { error: 'Unsupported sport.' });
  const health = await diagnostic();
  if (!health.verified) return json(res, 503, { error: health.message });
  try {
    if (url.pathname === '/api/events') {
      const league={basketball_nba:'NBA',americanfootball_nfl:'NFL',baseball_mlb:'MLB',icehockey_nhl:'NHL'}[sport];
      // ESPN schedule must load before the Odds API list is trusted.
      // Fail closed rather than showing potentially incorrect matchups.
      let official;
      try{official=await verifiedSchedule(league,{days:Number(url.searchParams.get('days')||7),force:url.searchParams.get('refresh')==='1',includeStarted:url.searchParams.get('includeStarted')==='1'});}
      catch(error){return json(res,502,{error:`Schedule verification unavailable: ${error.message}. No unverified odds games will be displayed.`});}
      const value = await providerFetch(`/v4/sports/${sport}/events`, `events-${sport}`, 75_000, url.searchParams.get('refresh')==='1');
      const candidates=Array.isArray(value.data)?value.data:[];
      const events=reconcileOddsEvents(candidates,official.events,league,Date.now(),{includeStarted:official.includeStarted===true});
      return json(res, 200, { events, includeStarted:official.includeStarted===true, scheduleEvents:official.events, windowDays:official.windowDays||7, unverifiedCount:candidates.length-events.length, verification:'Cross-checked with ESPN public scoreboard (unofficial)',schedulePartial:official.partial,scheduleWarning:official.warning,remaining:value.remaining,fetchedAt:value.fetchedAt });
    }
    if (url.pathname === '/api/event-odds') {
      const eventId = url.searchParams.get('eventId') || '';
      const market = url.searchParams.get('market');
      if (!/^[a-zA-Z0-9_-]{8,100}$/.test(eventId) || !MARKETS[sport].has(market)) return json(res, 400, { error: 'Invalid event or market.' });
      let selection;
      try { selection=resolveBookSelection(url.searchParams.get('books')||'us'); }
      catch(error){return json(res,400,{error:error.message});}
      return json(res,200,await fetchEventPrices({sport,eventId,market,books:selection.id},url.searchParams.get('refresh')==='1'));
    }
    return json(res, 404, { error: 'Unknown API route.' });
  } catch (err) {
    console.error('API request error:', err?.message);
    return json(res, err.name === 'AbortError' ? 504 : err.status && err.status >= 400 && err.status < 500 ? err.status : 502, { error: err.name === 'AbortError' ? 'Odds provider timed out.' : err.message || 'Unable to contact odds provider.' });
  }
}

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
// Only accept browser configuration requests from this local website. Keep credentials server-side.
async function saveKeyFile(value,envName='ODDS_API_KEY') {
  await userConfig.save(envName,value);
  if(envName==='ODDS_API_KEY'){KEY=value;healthCache=null;cache.clear();}
  else{REALTIME_KEY=value;realtimeLastSuccess=null;realtimeLastError=null;realtimeCooldownUntil=0;realtimeAuth={verified:false,code:'NOT_TESTED',message:'Key saved. Test connection to verify.'};realtimeAuthExpiry=0;playerLogRequests.clear();}
}
async function handleConfig(req, res,provider='odds') {
  if(!siteAccess.originAllowed(req.headers.origin))return json(res,403,{error:'Only the configured PogePicks website can change its API key.'});
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) return json(res, 415, {error:'Expected a JSON request.'});
  let raw = '';
  try {
    for await (const chunk of req) {
      raw += chunk.toString('utf8');
      if (raw.length > 2048) return json(res, 413, {error:'Request too large.'});
    }
    const data = JSON.parse(raw);
    const key = String(data.key ?? '').trim();
    if (data.action === 'clear') {
      await saveKeyFile('',provider==='realtime'?'REALTIME_SPORTS_API_KEY':'ODDS_API_KEY');
      return json(res, 200, {configured:false, verified:false, message:'Saved API key removed from the shared configuration for this computer account.'});
    }
    if(provider==='realtime'){
      let clean;
      try{clean=normalizeRealtimeKey(key);}catch(error){return json(res,400,{error:error.message});}
      // Verify against the provider's lightweight documented sports endpoint, not
      // against player search (which can fail for reasons unrelated to the key).
      const probe=await verifyRealtimeKey(clean);
      if(['AUTH_REJECTED','ACCESS_DENIED','KEY_FORMAT'].includes(probe.code)){
        return json(res,probe.httpStatus||400,{...probe,error:probe.message,messageSaved:false});
      }
      await saveKeyFile(clean,'REALTIME_SPORTS_API_KEY');
      realtimeAuth=probe;realtimeAuthExpiry=Date.now()+60_000;
      return json(res,200,{...probe,messageSaved:true,message:probe.verified?'Key saved and verified against the provider. Player-game availability is a separate check.':`Key saved but verification could not be completed: ${probe.message}`});
    }
    if (!/^[A-Za-z0-9_-]{12,256}$/.test(key) || !isConfigured(key))
      return json(res, 400, {error:'Enter a valid Odds API key (12–256 letters, numbers, hyphens or underscores).'});
    await saveKeyFile(key);
    return json(res, 200, { ...(await diagnostic(true)), messageSaved:true });
  } catch (err) {
    if (err instanceof SyntaxError) return json(res, 400, {error:'Invalid connection form data.'});
    console.error('Could not save connection configuration:', err.code || err.name);
    return json(res, 500, {error:'Could not save shared credentials. Check your private user configuration folder permissions.'});
  }
}
async function handleTools(req,res){
 if(!siteAccess.originAllowed(req.headers.origin))return json(res,403,{error:'Only the configured PogePicks website can change research tools.'});
 if(!String(req.headers['content-type']||'').startsWith('application/json'))return json(res,415,{error:'Expected JSON.'});
 let raw='';
 try{
  for await(const chunk of req){raw+=chunk.toString('utf8');if(Buffer.byteLength(raw)>22_000_000)return json(res,413,{error:'Research-tools request exceeds 22 MB.'});}
  const command=JSON.parse(raw);let result;
  if(!command||typeof command!=='object'||Array.isArray(command))return json(res,400,{error:'Expected a research-tools command object.'});
  if(command.payload!=null&&(typeof command.payload!=='object'||Array.isArray(command.payload)))return json(res,400,{error:'Expected a command payload object.'});
  if(command.type==='backup.preview')result=parseBackup(command.payload?.text).summary;
  else if(command.type==='backup.restore'){if(command.payload?.confirm!==true)return json(res,400,{error:'Preview and explicitly confirm replacement before restoring.'});await priceAlerts.pause();const restored=await toolsStore.restore(command.payload.text);result={...restored.result,recoveryFile:restored.recoveryFile};}
  else if(command.type==='paper.reconcile')result=auditPaper((await toolsStore.read()).paper);
  else if(command.type==='budget.start')result=await priceAlerts.start(command.payload||{});
  else if(command.type==='budget.pause')result=await priceAlerts.pause(command.payload?.sessionId);
  else if(command.type==='budget.poll'){
   if(!isConfigured(KEY))return json(res,503,{error:'Connect an Odds API key before polling.'});result=await priceAlerts.poll(command.payload?.sessionId);
  }else if(command.type==='alert.check')result=await priceAlerts.check(command.payload?.context);
  else if(/^(profile|rule|alert|history|paper|settings)\.(save|delete|import|preview|queue|fill|cancel|settle|rearm|activate|correct|review|prune)$/.test(command.type||''))result=(await toolsStore.command(command)).result;
  else return json(res,400,{error:'Unsupported research-tools command.'});
  return json(res,200,{result,state:await toolsStore.read(),alerts:await priceAlerts.status()});
 }catch(error){return json(res,error instanceof SyntaxError?400:error.status||500,{error:error instanceof SyntaxError?'Invalid JSON.':error.status?error.message:'Research tools could not be saved.'});}
}

async function handleGenerator(req,res,service=generatorService){
 if(!siteAccess.originAllowed(req.headers.origin))return json(res,403,{error:'Only the configured PogePicks website can run generator scans.'});
 if(!String(req.headers['content-type']||'').startsWith('application/json'))return json(res,415,{error:'Expected a JSON generator request.'});
 let raw='';try{for await(const chunk of req){raw+=chunk.toString('utf8');if(Buffer.byteLength(raw)>16000)return json(res,413,{error:'Generator request exceeds 16 KB.'});}
  const result=await service.scan(JSON.parse(raw));return json(res,200,result);
 }catch(error){
  if(error instanceof SyntaxError)return json(res,400,{error:'Invalid generator JSON.'});
  const known=['INVALID_GENERATOR_REQUEST','GENERATOR_BUSY','GENERATOR_SETTINGS_UNAVAILABLE','SOURCE_PROFILE_CONFLICT','ODDS_KEY_REQUIRED','EVENT_UNAVAILABLE','EVENT_UNVERIFIED','PLAYER_NOT_FOUND','INVALID_REQUEST','SOURCE_UNAVAILABLE','INVALID_SOURCE_DATA','OFFER_UNAVAILABLE','NOT_FOUND'].includes(error.code);
  const message=known?error.message:[401,403].includes(error.status)?'The odds provider rejected the configured key. Test the connection in Line shopping.':error.status===429?'A provider quota was reached. Check the connection and usage before retrying.':'Verified sports research could not be loaded. Check source availability in Settings and try again.';
  return json(res,known?error.status||400:502,{error:message,code:known?error.code:'GENERATOR_SOURCE_UNAVAILABLE'});
 }
}

async function handleRequest(req, res) {
  // Minimal liveness only: no provider calls, configuration or user information.
  if(['GET','HEAD'].includes(req.method)&&req.url==='/healthz')return json(res,200,{status:'ok'});
  if(!siteAccess.hostAllowed(req.headers.host))return json(res,403,{error:'Use the configured PogePicks website address.'});
  if(siteAccess.crossSiteBlocked(req.headers,req.url))return json(res,403,{error:'Cross-site requests are not allowed.'});
  const denied=siteAccess.authorize(req);
  if(denied){for(const [name,value] of Object.entries(denied.headers))res.setHeader(name,value);return json(res,denied.status,{error:denied.message});}
  if(siteAccess.hosted){res.setHeader('Vary','Authorization');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','same-origin');}
  if (req.method === 'POST' && req.url === '/api/soccer-market-research') return handleGenerator(req,res,soccerMarketService);
  if (req.method === 'POST' && req.url === '/api/soccer-research') return handleGenerator(req,res,soccerService);
  if (req.method === 'POST' && req.url === '/api/football-generator') return handleGenerator(req,res,footballGenerator);
  if (req.method === 'POST' && req.url === '/api/mlb-generator') return handleGenerator(req,res,extraGenerators.MLB);
  if (req.method === 'POST' && req.url === '/api/nhl-generator') return handleGenerator(req,res,extraGenerators.NHL);
  if (req.method === 'POST' && req.url === '/api/nba-generator') return handleGenerator(req,res);
  if (req.method === 'POST' && req.url === '/api/tools') return handleTools(req,res);
  if (req.method === 'POST' && req.url === '/api/configure') return handleConfig(req,res,'odds');
  if (req.method === 'POST' && req.url === '/api/realtime-configure') return handleConfig(req,res,'realtime');
  if (req.method !== 'GET') {res.setHeader('Allow','GET');const apiLeague=/^\/api\/v1\/(nba|football|soccer|mlb|nhl)(?:[/?]|$)/.exec(req.url)?.[1],league={nba:'NBA',football:'NFL',soccer:'SOCCER',mlb:'MLB',nhl:'NHL'}[apiLeague];return json(res,405,league?{api:'PogePicks Sports API',apiVersion:'1',league,error:{code:'METHOD_NOT_ALLOWED',message:`The ${league} API is read-only; use GET.`}}:{error:'Method not allowed.'});}
  let url;
  try { url = new URL(req.url, `http://localhost:${PORT}`); } catch { return json(res, 400, { error: 'Bad URL.' }); }
  if (url.pathname.startsWith('/api/')) return handleApi(url, res);
  const pathname = url.pathname === '/' ? '/index.html' : url.pathname;
  const resolved = path.resolve(PUBLIC, `.${pathname}`);
  if (!resolved.startsWith(PUBLIC + path.sep)) return json(res, 403, { error: 'Forbidden' });
  try {
    const content = await fs.readFile(resolved);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(resolved)] || 'application/octet-stream', 'Cache-Control': siteAccess.hosted?'private, no-store':'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(content);
  } catch { json(res, 404, { error: 'Not found' }); }
}

// Last line of defence: an unexpected throw in any route answers 500 instead of leaving the request hanging
// or (on an unhandled rejection) stopping the whole server. Details stay in the server log, never in the reply.
http.createServer((req, res) => {
  handleRequest(req, res).catch(error => {
    console.error('Unexpected request error:', error?.stack || error);
    if (res.headersSent) return res.destroy();
    try { json(res, 500, { error: 'Something went wrong on the server. Please try again.' }); } catch { res.destroy(); }
  });
}).listen(PORT, siteAccess.bindAddress, () => console.log(`PogePicks v${VERSION} running at ${siteAccess.origin||'http://localhost:'+PORT}${siteAccess.hosted?' (private password access)':''}\nOdds API key: ${isConfigured(KEY) ? 'configured (use the dashboard to verify)' : 'not configured (demo mode)'}`)).on('error', error => {
  console.error(`Could not start PogePicks: ${error.code === 'EADDRINUSE' ? `port ${PORT} is already in use. Close the older PogePicks server or change PORT in .env.` : error.message}`);
  process.exitCode = 1;
});
