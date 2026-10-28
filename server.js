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
import {resolveBookSelection} from './public/bookmakers.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');

// Tiny .env reader so beginners don't need to install a package.
try {
  const env = await fs.readFile(path.join(ROOT, '.env'), 'utf8');
  for (const line of env.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
} catch { /* .env is optional */ }

const PORT = Number(process.env.PORT || 3000);
const marketHistory=createMarketHistory();
let KEY = process.env.ODDS_API_KEY?.trim() || '';
let REALTIME_KEY = process.env.REALTIME_SPORTS_API_KEY?.trim() || '';
const playerLogRequests = new Map();
const REALTIME_TTL = 30 * 60 * 1000;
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
const ENV_FILE = path.join(ROOT, '.env');
let healthCache = null;
async function diagnostic(force = false) {
  if (!force && healthCache && healthCache.expires > Date.now()) return healthCache.value;
  const value = await verifyOddsKey(KEY);
  healthCache = { value, expires: Date.now() + 45_000 };
  return value;
}
const SPORTS = new Set(['basketball_nba', 'americanfootball_nfl', 'baseball_mlb', 'icehockey_nhl']);
const MARKETS = {
  basketball_nba: new Set(['player_points','player_rebounds','player_assists','player_threes','player_points_rebounds_assists','player_points_rebounds','player_points_assists','player_rebounds_assists','player_blocks','player_steals','player_blocks_steals','player_turnovers','totals','spreads','h2h']),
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

async function handleApi(url, res) {
  if(url.pathname==='/api/odds-history'){
    const sport=url.searchParams.get('sport'),eventId=url.searchParams.get('eventId'),market=url.searchParams.get('market');
    try{validateHistoryQuery(sport,eventId,market);return json(res,200,{quotes:await marketHistory.read(sport,eventId,market),source:'Locally observed provider quotes',retentionDays:30,maxRecords:2400});}
    catch(error){return json(res,error.status||500,{error:error.status?error.message:'Local quote history could not be read.'});}
  }
  if (url.pathname === '/api/team-logs') {
    try {return json(res,200,await getTeamLogs({sport:url.searchParams.get('sport'),team:url.searchParams.get('team'),seasonCount:Number(url.searchParams.get('seasons')??2),refresh:url.searchParams.get('refresh')==='1'}));}
    catch(error){return json(res,error.status||502,{error:`Could not load completed team scores: ${error.message}`});}
  }
  if (url.pathname === '/api/realtime-verify') return json(res,200,await realtimeDiagnostic(true));
  if (url.pathname === '/api/status') return json(res, 200, {configured:isConfigured(KEY), provider:'The Odds API', version:VERSION, teamCounts:TEAM_COUNTS, statsSource:REALTIME_KEY?'Realtime Sports API (optional) → NBA Stats / nflverse / MLB / NHL Web API → ESPN fallback':'NBA Stats / nflverse / MLB / NHL Web API → ESPN fallback', realtimeConfigured:Boolean(REALTIME_KEY),realtimeProvider:'Realtime Sports API (not Real Sports / realsports.io)',realtimeAuth:{verified:realtimeAuth.verified,code:realtimeAuth.code,message:realtimeAuth.message,checkedAt:realtimeAuth.checkedAt||null,remaining:realtimeAuth.remaining??null},dataService:{premium:REALTIME_KEY?(realtimeCooldownUntil>Date.now()?'paused':realtimeLastSuccess?'last_sync_ok':realtimeLastError?'error':'not_tested'):'not_configured',lastSuccess:realtimeLastSuccess,lastError:realtimeLastError?.at||null,cooldownUntil:realtimeCooldownUntil>Date.now()?new Date(realtimeCooldownUntil).toISOString():null}, oddsSource:'The Odds API (optional)'});
  if (url.pathname === '/api/roster') {
    const sport = url.searchParams.get('sport');
    const team = url.searchParams.get('team');
    try { return json(res,200,await getTeamRoster(sport,team,url.searchParams.get('refresh')==='1')); }
    catch(error) {return json(res,error.status || 502,{error:`Could not load player roster: ${error.message}. The live roster directory is an unofficial service; imported game logs still work offline.`});}
  }
  if (url.pathname === '/api/player-logs') {
    const sport=url.searchParams.get('sport'), id=url.searchParams.get('id');
    const name=(url.searchParams.get('name')||'').trim().slice(0,100),team=(url.searchParams.get('team')||'').trim().slice(0,4);
    if(!['NBA','NFL','MLB','NHL'].includes(sport))return json(res,400,{error:'Unsupported league.'});
    if(!/^\d{1,20}$/.test(id||'')||!name)return json(res,400,{error:'Select a named player from the team roster.'});
    const refresh=url.searchParams.get('refresh')==='1';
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
    try{return json(res,200,await task);}
    catch(error){return json(res,error.status||502,{error:error.message});}
  }
  if (url.pathname === '/api/diagnostics') return json(res, 200, { ...(await diagnostic(url.searchParams.get('refresh') === '1')), version:VERSION});
  if (url.pathname === '/api/schedule') {
    const sportCode=url.searchParams.get('sport');
    if (!SPORTS.has(sportCode)) return json(res,400,{error:'Unsupported sport.'});
    const league={basketball_nba:'NBA',americanfootball_nfl:'NFL',baseball_mlb:'MLB',icehockey_nhl:'NHL'}[sportCode];
    try{return json(res,200,await getSchedule(league,{force:url.searchParams.get('refresh')==='1'}));}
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
      try{official=await getSchedule(league,{force:url.searchParams.get('refresh')==='1'});}
      catch(error){return json(res,502,{error:`Schedule verification unavailable: ${error.message}. No unverified odds games will be displayed.`});}
      const value = await providerFetch(`/v4/sports/${sport}/events`, `events-${sport}`, 75_000, url.searchParams.get('refresh')==='1');
      const candidates=Array.isArray(value.data)?value.data:[];
      const events=reconcileOddsEvents(candidates,official.events,league);
      return json(res, 200, { events, unverifiedCount:candidates.length-events.length, verification:'Cross-checked with ESPN public scoreboard (unofficial)',schedulePartial:official.partial,scheduleWarning:official.warning,remaining:value.remaining,fetchedAt:value.fetchedAt });
    }
    if (url.pathname === '/api/event-odds') {
      const eventId = url.searchParams.get('eventId') || '';
      const market = url.searchParams.get('market');
      if (!/^[a-zA-Z0-9_-]{8,100}$/.test(eventId) || !MARKETS[sport].has(market)) return json(res, 400, { error: 'Invalid event or market.' });
      let selection;
      try { selection=resolveBookSelection(url.searchParams.get('books')||'us'); }
      catch(error){return json(res,400,{error:error.message});}
      // Selected books are sent upstream, not merely filtered after an expensive request.
      // A custom set of up to ten books counts as one region per The Odds API docs.
      const selector=selection.mode==='bookmakers'?`bookmakers=${encodeURIComponent(selection.value)}`:`regions=${encodeURIComponent(selection.value)}`;
      const value = await providerFetch(`/v4/sports/${sport}/events/${encodeURIComponent(eventId)}/odds?markets=${encodeURIComponent(market)}&${selector}`, `odds-${sport}-${eventId}-${market}-${selection.id}`, 30_000,url.searchParams.get('refresh')==='1');
      const league={basketball_nba:'NBA',americanfootball_nfl:'NFL',baseball_mlb:'MLB',icehockey_nhl:'NHL'}[sport];
      const normalized=normalizeMarketPayload(value.data,{sport:league,eventId,market});
      if(selection.mode==='bookmakers'){
        const count=normalized.outcomes.length;
        normalized.outcomes=normalized.outcomes.filter(q=>selection.keys.includes(q.bookmakerKey));
        normalized.rejected+=count-normalized.outcomes.length;
      }
      let historyWarning=null;
      try{await marketHistory.append(sport,eventId,market,normalized.outcomes,value.fetchedAt);}
      catch{historyWarning='Prices loaded, but this observation could not be saved to local history.';}
      return json(res, 200, {...normalized,market,selection:selection.label,sourceCount:new Set(normalized.outcomes.map(item=>item.bookmakerKey)).size,remaining:value.remaining,fetchedAt:value.fetchedAt,historyWarning});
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
  const previous = await fs.readFile(ENV_FILE, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  const entries = previous.split(/\r?\n/).filter(line => !new RegExp(`^\\s*${envName}\\s*=`).test(line) && line.trim() !== '');
  entries.unshift(`${envName}=${value}`);
  await fs.writeFile(ENV_FILE, entries.join('\n') + '\n', {mode:0o600});
  try { await fs.chmod(ENV_FILE, 0o600); } catch { /* Windows permissions differ */ }
  if(envName==='ODDS_API_KEY'){KEY=value;healthCache=null;cache.clear();}
  else{REALTIME_KEY=value;realtimeLastSuccess=null;realtimeLastError=null;realtimeCooldownUntil=0;realtimeAuth={verified:false,code:'NOT_TESTED',message:'Key saved. Test connection to verify.'};realtimeAuthExpiry=0;playerLogRequests.clear();}
}
async function handleConfig(req, res,provider='odds') {
  const origin = req.headers.origin;
  if (origin) {
    let allowed = false;
    try {
      const uri = new URL(origin);
      allowed = ['localhost', '127.0.0.1'].includes(uri.hostname) && uri.port === String(PORT) && uri.protocol === 'http:';
    } catch { /* invalid origin */ }
    if (!allowed) return json(res, 403, {error:'Only the local PogePicks website can change its API key.'});
  }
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
      return json(res, 200, {configured:false, verified:false, message:'Saved API key removed from this PogePicks installation.'});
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
    return json(res, 500, {error:'Could not save .env. Check that the extracted PogePicks folder is writable.'});
  }
}
http.createServer(async (req, res) => {
  // Reject malicious Host values to reduce local-server DNS rebinding exposure.
  const host = String(req.headers.host || '').split(':')[0].toLowerCase();
  if (host && !['localhost','127.0.0.1'].includes(host)) return json(res, 403, {error:'This server is only available locally.'});
  if (req.method === 'POST' && req.url === '/api/configure') return handleConfig(req,res,'odds');
  if (req.method === 'POST' && req.url === '/api/realtime-configure') return handleConfig(req,res,'realtime');
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed.' });
  let url;
  try { url = new URL(req.url, `http://localhost:${PORT}`); } catch { return json(res, 400, { error: 'Bad URL.' }); }
  if (url.pathname.startsWith('/api/')) return handleApi(url, res);
  const pathname = url.pathname === '/' ? '/index.html' : url.pathname;
  const resolved = path.resolve(PUBLIC, `.${pathname}`);
  if (!resolved.startsWith(PUBLIC + path.sep)) return json(res, 403, { error: 'Forbidden' });
  try {
    const content = await fs.readFile(resolved);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(resolved)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(content);
  } catch { json(res, 404, { error: 'Not found' }); }
}).listen(PORT, '127.0.0.1', () => console.log(`PogePicks v${VERSION} running at http://localhost:${PORT}\nOdds API key: ${isConfigured(KEY) ? 'configured (use the dashboard to verify)' : 'not configured (demo mode)'}`)).on('error', error => {
  console.error(`Could not start PogePicks: ${error.code === 'EADDRINUSE' ? `port ${PORT} is already in use. Close the older PogePicks server or change PORT in .env.` : error.message}`);
  process.exitCode = 1;
});
