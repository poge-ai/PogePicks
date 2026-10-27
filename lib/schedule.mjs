/** ESPN's public scoreboard endpoint (unofficial) is used ONLY as a schedule
 * cross-check. Never present unverified The Odds API matchups as confirmed.
 * No credentials are sent to ESPN and failed verification fails closed.
 */
import {TEAMS, normalizeTeamName} from '../public/teams.mjs';
const ESPN_PATHS={NBA:'basketball/nba', NFL:'football/nfl', MLB:'baseball/mlb', NHL:'hockey/nhl'};
const cached=new Map();
const TTL=10*60*1000;
const MAX_DAYS=14;
// ESPN removed YYYYMMDD-YYYYMMDD range support in September 2026.
// Use YYYYMM monthly requests (with YYYYMMDD daily fallback) instead.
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
export function parseSchedulePayload(payload,sport,now=Date.now(),days=14){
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
    if(!home||!away||!validTeam(sport,home)||!validTeam(sport,away)||!Number.isFinite(when)||when<=now||when>upper)continue;
    if(['in','post'].includes(state)||event.status?.type?.completed||competition?.status?.type?.completed||/cancel|postpon|delay/i.test([event.status?.type?.name,event.status?.type?.description,competition?.status?.type?.description].join(' ')))continue;
    const signature=`${canonical(sport,home)}:${canonical(sport,away)}:${when}`;
    if(seen.has(signature))continue;seen.add(signature);
    out.push({homeTeam:home,awayTeam:away,startsAt:new Date(when).toISOString(),status:'Scheduled',source:'ESPN public scoreboard (unofficial)'});
  }
  return out.sort((a,b)=>a.startsAt.localeCompare(b.startsAt));
}
/** Get fixtures without unsupported date-range URLs.
 * The extra day on each side handles ESPN's US/Eastern event-day grouping
 * for games that start on the next UTC calendar date.
 */
function dayUtc(timestamp){const d=new Date(timestamp);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate());}
function monthList(begin,end){
  const list=[]; const cursor=new Date(begin);cursor.setUTCDate(1);
  for(;cursor.getTime()<=end;cursor.setUTCMonth(cursor.getUTCMonth()+1)) list.push(cursor.toISOString().slice(0,7).replace('-',''));
  return list;
}
function datesInMonth(month,begin,end){
  const [year,m]=[Number(month.slice(0,4)),Number(month.slice(4,6))];
  const start=Math.max(Date.UTC(year,m-1,1),begin);
  const finish=Math.min(Date.UTC(year,m,0),end);
  const result=[];
  for(let t=start;t<=finish;t+=86400000)result.push(utcDate(new Date(t)));
  return result;
}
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
async function readDailyFallback(sport,month,begin,end){
  const dates=datesInMonth(month,begin,end);
  const events=[],failed=[];
  // Don't flood the provider: small batches, one request per supported date.
  for(let i=0;i<dates.length;i+=4){
    const group=dates.slice(i,i+4);
    const results=await Promise.allSettled(group.map(date=>readScoreboard(sport,date)));
    results.forEach((result,k)=>{if(result.status==='fulfilled')events.push(...result.value);else failed.push(group[k]);});
  }
  return {events,failed,requested:dates.length};
}
export async function getSchedule(sport,{days=14,force=false,now=Date.now()}={}){
  if(!ESPN_PATHS[sport]){const e=Error('Unsupported sport');e.status=400;throw e;}
  days=Math.max(1,Math.min(MAX_DAYS,Number(days)||14));
  const begin=dayUtc(now-86400000);
  const end=dayUtc(now+days*86400000+86400000);
  const key=`${sport}:${days}:${dayUtc(now)}`;
  const hit=cached.get(key);
  if(!force&&hit&&hit.expires>now)return {...hit.value,events:hit.value.events.filter(game=>Date.parse(game.startsAt)>now),cached:true};
  // One supported YYYYMMDD scoreboard request per date. The old month query could
  // omit individual games depending on league, season and provider pagination.
  const dates=[];
  for(let time=begin;time<=end;time+=86400000)dates.push(utcDate(new Date(time)));
  const rows=[],failedDates=[];
  let successfulWindows=0;
  for(let i=0;i<dates.length;i+=4){
    const group=dates.slice(i,i+4);
    const results=await Promise.allSettled(group.map(day=>readScoreboard(sport,day)));
    for(let j=0;j<results.length;j++){
      if(results[j].status==='fulfilled'){rows.push(...results[j].value);successfulWindows++;}
      else failedDates.push(group[j]);
    }
  }
  if(!successfulWindows)throw Error(`Schedule data unavailable for ${sport}; all individual date checks failed. No unverified games will be shown.`);
  const events=parseSchedulePayload({events:rows},sport,now,days);
  const partial=failedDates.length>0;
  const value={sport,events,verifiedSource:'ESPN public scoreboard (unofficial)',fetchedAt:new Date().toISOString(),windowDays:days,partial,checkedDays:successfulWindows,failedDates,
    warning:partial?`Some schedule dates could not be verified (${failedDates.join(', ')}). Games below are confirmed, but the list may be incomplete.`:null};
  cached.set(key,{value,expires:now+TTL});
  return {...value,cached:false};
}
/** Only match a bookmaker event if both teams and the tipoff/kickoff agree.
 * Prevents spurious events, shifted dates, and teams from other leagues.
 */
export function reconcileOddsEvents(oddsEvents,officialSchedule,sport,now=Date.now()){
 const used=new Set(); const matched=[];
 for(const entry of Array.isArray(oddsEvents)?oddsEvents:[]){
  const when=Date.parse(entry?.commence_time||'');
  if(!entry?.id||!entry.home_team||!entry.away_team||!Number.isFinite(when)||when<=now)continue;
  const official=officialSchedule.find(game=>canonical(sport,game.homeTeam)===canonical(sport,entry.home_team) && canonical(sport,game.awayTeam)===canonical(sport,entry.away_team)&&Math.abs(Date.parse(game.startsAt)-when)<=30*60000);
  if(!official||used.has(entry.id))continue;
  used.add(entry.id);
  matched.push({id:entry.id,homeTeam:official.homeTeam,awayTeam:official.awayTeam,startsAt:official.startsAt,verification:'Matched to ESPN public schedule'});
 }
 return matched.sort((a,b)=>a.startsAt.localeCompare(b.startsAt));
}
export function clearScheduleCache(){cached.clear();}
