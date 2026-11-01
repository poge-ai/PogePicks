/** ESPN's public scoreboard endpoint (unofficial) is used ONLY as a schedule
 * cross-check. Never present unverified The Odds API matchups as confirmed.
 * No credentials are sent to ESPN and failed verification fails closed.
 */
import {TEAMS, normalizeTeamName} from '../public/teams.mjs';
const ESPN_PATHS={NBA:'basketball/nba', NFL:'football/nfl', MLB:'baseball/mlb', NHL:'hockey/nhl'};
const cached=new Map(),pending=new Map(),dayCache=new Map(),dayPending=new Map();
const TTL=60*1000;
const MAX_DAYS=14;
// ESPN removed YYYYMMDD-YYYYMMDD range support in September 2026.
// Use individual YYYYMMDD requests with bounded, date-specific caching.
const ALIASES={
  NBA:{'losangelesclippers':'laclippers'},
  MLB:{'oaklandathletics':'athletics','sacramentoathletics':'athletics'},
  NHL:{'utahhockeyclub':'utahmammoth'},
};
function canonical(sport,name){
  const value=normalizeTeamName(name);
  return ALIASES[sport]?.[value] || value;
}
function validTeam(sport,name){return TEAMS[sport]?.some(team=>canonical(sport,team.name)===canonical(sport,name)) ?? false;}
function utcDate(d){return d.toISOString().slice(0,10).replaceAll('-','');}
export function parseSchedulePayload(payload,sport,now=Date.now(),days=14,{includeStarted=false}={}){
  if (!Array.isArray(payload?.events)) throw Error('Schedule provider returned an invalid event list.');
  const upper=now+days*86400000;
  const out=[];
  const seen=new Set();
  for(const event of payload.events){
    const competition=event.competitions?.[0];
    const participants=competition?.competitors||[];
    const home=participants.find(c=>c.homeAway==='home')?.team?.displayName;
    const away=participants.find(c=>c.homeAway==='away')?.team?.displayName;
    const when=Date.parse(competition?.date || event.date || '');
    const state=event.status?.type?.state||competition?.status?.type?.state||'';
    if(!home||!away||!validTeam(sport,home)||!validTeam(sport,away)||!Number.isFinite(when)||when<=(includeStarted?now-86400000:now)||when>upper)continue;
    if((!includeStarted&&state==='in')||state==='post'||event.status?.type?.completed||competition?.status?.type?.completed||/cancel|postpon|delay|suspend|abandon/i.test([event.status?.type?.name,event.status?.type?.description,competition?.status?.type?.description].join(' ')))continue;
    const signature=`${canonical(sport,home)}:${canonical(sport,away)}:${when}`;
    if(seen.has(signature))continue;seen.add(signature);
    out.push({homeTeam:home,awayTeam:away,startsAt:new Date(when).toISOString(),status:state==='in'?'In progress':when<=now?'Started · status unconfirmed':'Scheduled',source:'ESPN public scoreboard (unofficial)'});
  }
  return out.sort((a,b)=>a.startsAt.localeCompare(b.startsAt));
}
/** Get fixtures without unsupported date-range URLs.
 * The extra day on each side handles ESPN's US/Eastern event-day grouping
 * for games that start on the next UTC calendar date.
 */
function dayUtc(timestamp){const d=new Date(timestamp);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate());}
async function readScoreboard(sport,date){
  // IMPORTANT: this parameter must be YYYYMM or YYYYMMDD, not a hyphenated date range.
  const url=`https://site.api.espn.com/apis/site/v2/sports/${ESPN_PATHS[sport]}/scoreboard?dates=${date}&limit=500`;
  const controller=new AbortController(); const timeout=setTimeout(()=>controller.abort(),12000);
  try{
    const response=await fetch(url,{signal:controller.signal,headers:{Accept:'application/json'}});
    if(!response.ok)throw Error(`ESPN schedule returned HTTP ${response.status} for ${date}`);
    const payload=await response.json();
    if(!Array.isArray(payload?.events))throw Error(`ESPN schedule returned invalid games for ${date}`);
    return payload.events;
  }finally{clearTimeout(timeout);}
}
async function checkedDay(sport,date,{now,force}){
 const key=sport+':'+date,old=dayCache.get(key),day=Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T00:00:00Z');
 const ttl=day<=dayUtc(now)+86400000?60000:5*60000;
 if(!force&&old&&now>=old.time&&now-old.time<ttl)return {...old,cached:true};
 if(dayPending.has(key))return dayPending.get(key);
 const task=(async()=>{const events=await readScoreboard(sport,date),entry={events,time:now};dayCache.set(key,entry);if(dayCache.size>256)dayCache.delete(dayCache.keys().next().value);return {...entry,cached:false};})();
 dayPending.set(key,task);try{return await task;}finally{dayPending.delete(key);}
}
export async function getSchedule(sport,{days=14,force=false,now=Date.now(),includeStarted=false}={}){
 if(!ESPN_PATHS[sport])throw Object.assign(Error('Unsupported sport'),{status:400});
 days=Math.max(1,Math.min(MAX_DAYS,Math.floor(Number(days)||14)));
 const begin=dayUtc(now-86400000),end=dayUtc(now+days*86400000+86400000),key=`${sport}:${days}:${dayUtc(now)}:${includeStarted}`,hit=cached.get(key);
 if(!force&&hit&&hit.expires>now&&Date.parse(hit.value.checkedAt)<=now)return {...hit.value,events:hit.value.events.filter(game=>Date.parse(game.startsAt)>(includeStarted?now-86400000:now)),checkedAt:new Date(now).toISOString(),cached:true};
 if(pending.has(key))return structuredClone(await pending.get(key));
 const task=(async()=>{
  const dates=[];for(let time=begin;time<=end;time+=86400000)dates.push(utcDate(new Date(time)));
  const rows=[],failedDates=[],dayChecks=[];
  for(let i=0;i<dates.length;i+=4){const group=dates.slice(i,i+4),results=await Promise.allSettled(group.map(date=>checkedDay(sport,date,{now,force})));
   results.forEach((result,j)=>{if(result.status==='fulfilled'){rows.push(...result.value.events);dayChecks.push({date:group[j],fetchedAt:new Date(result.value.time).toISOString(),cached:result.value.cached});}else failedDates.push(group[j]);});
  }
  if(!dayChecks.length)throw Error(`Schedule data unavailable for ${sport}; all individual date checks failed. No unverified games will be shown.`);
  const partial=failedDates.length>0,value={sport,events:parseSchedulePayload({events:rows},sport,now,days,{includeStarted}),includeStarted,verifiedSource:'ESPN public scoreboard (unofficial)',fetchedAt:dayChecks.map(d=>d.fetchedAt).sort()[0],checkedAt:new Date(now).toISOString(),nextCheckSeconds:60,windowDays:days,partial,checkedDays:dayChecks.length,failedDates,dayChecks,
   warning:partial?`Some schedule dates could not be verified (${failedDates.join(', ')}). Games below are confirmed, but the list may be incomplete.`:null};
  cached.set(key,{value,expires:now+TTL});if(cached.size>64)cached.delete(cached.keys().next().value);return {...value,cached:false};
 })();pending.set(key,task);try{return structuredClone(await task);}finally{pending.delete(key);}
}
/** Only match a bookmaker event if both teams and the tipoff/kickoff agree.
 * Prevents spurious events, shifted dates, and teams from other leagues.
 */
export function reconcileOddsEvents(oddsEvents,officialSchedule,sport,now=Date.now(),{includeStarted=false}={}){
 const used=new Set(); const matched=[];
 for(const entry of Array.isArray(oddsEvents)?oddsEvents:[]){
  const when=Date.parse(entry?.commence_time||'');
  if(!entry?.id||!entry.home_team||!entry.away_team||!Number.isFinite(when)||when<=(includeStarted?now-86400000:now))continue;
  const official=officialSchedule.find(game=>canonical(sport,game.homeTeam)===canonical(sport,entry.home_team) && canonical(sport,game.awayTeam)===canonical(sport,entry.away_team)&&Math.abs(Date.parse(game.startsAt)-when)<=30*60000);
  if(!official||used.has(entry.id))continue;
  used.add(entry.id);
  matched.push({id:entry.id,homeTeam:official.homeTeam,awayTeam:official.awayTeam,startsAt:official.startsAt,status:official.status,verification:'Matched to ESPN public schedule'});
 }
 return matched.sort((a,b)=>a.startsAt.localeCompare(b.startsAt));
}
export function clearScheduleCache(){cached.clear();dayCache.clear();pending.clear();dayPending.clear();}
