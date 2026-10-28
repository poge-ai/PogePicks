/** Completed team scores from ESPN's unofficial public schedules. No credentials. */
import {teamFor, TEAMS, normalizeTeamName} from '../public/teams.mjs';
import {seasonsFor} from './multi-game-logs.mjs';

const PATHS={NBA:'basketball/nba',NFL:'football/nfl',MLB:'baseball/mlb',NHL:'hockey/nhl'};
const BASE='https://site.api.espn.com/apis/site/v2/sports/';
const TTL=15*60*1000;
const cache=new Map(),pending=new Map();
const aliases={NBA:{losangelesclippers:'laclippers'},MLB:{oaklandathletics:'athletics',sacramentoathletics:'athletics'},NHL:{utahhockeyclub:'utahmammoth'}};
const canonical=(sport,name)=>{const key=normalizeTeamName(name);return aliases[sport]?.[key]||key;};
const sameTeam=(sport,entry,team)=>canonical(sport,entry?.displayName)===canonical(sport,team.name);
const validDay=day=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+'T00:00:00Z'))&&new Date(day+'T00:00:00Z').toISOString().slice(0,10)===day;
function score(raw){
  const value=typeof raw==='object'&&raw!==null?(raw.value??raw.displayValue):raw;
  if(!['number','string'].includes(typeof value)||String(value).trim()==='')return null;
  const number=Number(value);
  return Number.isInteger(number)&&number>=0&&number<1000?number:null;
}

export function parseTeamSchedule(payload,{sport,team,providerId,season,seasonType=2,now=new Date()}={}){
  const selected=teamFor(sport,team);
  if(!selected)throw Error('Unknown team for this league.');
  if(!Array.isArray(payload?.events))throw Error('Team schedule source returned an invalid event list.');
  if(payload.team?.id&&String(payload.team.id)!==String(providerId))throw Error('Team schedule identity did not match the requested team.');
  if(payload.season?.year&&Number(payload.season.year)!==season)throw Error('Team schedule season did not match the requested season.');
  const games=new Map();
  let excluded=0;
  for(const event of payload.events){
    const competition=event.competitions?.[0];
    const status=competition?.status?.type||event.status?.type;
    const when=competition?.date||event.date||'';
    const timestamp=Date.parse(when),day=String(when).slice(0,10);
    const participants=competition?.competitors||[];
    const own=participants.filter(p=>String(p.team?.id)===String(providerId)&&sameTeam(sport,p.team,selected));
    const opponent=participants.find(p=>p!==own[0]);
    const other=TEAMS[sport].find(t=>sameTeam(sport,opponent?.team,t));
    const ownScore=score(own[0]?.score),otherScore=score(opponent?.score);
    const stage=Number(event.seasonType?.type??event.season?.type??seasonType);
    const id=String(event.id||competition?.id||'');
    if(!id||!Number.isFinite(timestamp)||timestamp>now.getTime()||!validDay(day)||
      status?.completed!==true||status?.state!=='post'||/cancel|postpon|suspend|forfeit|abandon/i.test([status.name,status.description].join(' '))||
      participants.length!==2||own.length!==1||!other||other.code===team||String(opponent?.team?.id)===String(providerId)||
      ownScore===null||otherScore===null||![2,3].includes(stage)||stage!==seasonType||!['home','away'].includes(own[0].homeAway)){
      excluded++;continue;
    }
    games.set(id,{id,sport,team,teamName:selected.name,opponent:other.code,opponentName:other.name,
      date:day,startsAt:new Date(timestamp).toISOString(),home:competition.neutralSite===true?null:own[0].homeAway==='home',
      scoreFor:ownScore,scoreAgainst:otherScore,total:ownScore+otherScore,
      result:ownScore>otherScore?'W':ownScore<otherScore?'L':'T',season,seasonType:stage,
      finalLabel:String(status.shortDetail||status.detail||status.description||'Final').slice(0,80)});
  }
  return {games:[...games.values()].sort((a,b)=>b.startsAt.localeCompare(a.startsAt)||a.id.localeCompare(b.id)),excluded};
}

async function readJson(url,fetchImpl){
  const response=await fetchImpl(url,{signal:AbortSignal.timeout(12000),headers:{Accept:'application/json'}});
  if(!response.ok)throw Error(`Team schedule source returned HTTP ${response.status}.`);
  return response.json();
}

export async function getTeamLogs({sport,team,seasonCount=2,refresh=false,fetchImpl=fetch,now=new Date()}={}){
  const selected=teamFor(sport,team);
  if(!selected||!PATHS[sport])throw Object.assign(Error('Unknown team for this league.'),{status:400});
  if(![2,3,5].includes(seasonCount))throw Object.assign(Error('Choose 2, 3 or 5 seasons of team history.'),{status:400});
  const key=`${sport}:${team}:${seasonCount}`;
  // Injected fetchers used by fixtures never share live caches.
  const live=fetchImpl===globalThis.fetch;
  const old=live?cache.get(key):null;
  if(!refresh&&old&&old.expires>now.getTime())return {...old.value,cached:true};
  const requestKey=key+':'+refresh;
  if(live&&pending.has(requestKey))return pending.get(requestKey);
  const task=(async()=>{
    const directory=await readJson(`${BASE}${PATHS[sport]}/teams?limit=50`,fetchImpl);
    const entries=directory.sports?.[0]?.leagues?.[0]?.teams;
    if(!Array.isArray(entries))throw Error('Team source returned an invalid directory.');
    const matches=entries.map(e=>e.team||e).filter(e=>sameTeam(sport,e,selected));
    if(matches.length!==1||!/^\d{1,20}$/.test(String(matches[0].id)))throw Error(`Could not uniquely identify ${selected.name} in the team source.`);
    const providerId=String(matches[0].id),latest=seasonsFor(sport,now)[0],seasons=Array.from({length:seasonCount},(_,i)=>latest-i);
    const requests=seasons.flatMap(season=>[2,3].map(seasonType=>({season,seasonType})));
    const responses=[];
    for(let i=0;i<requests.length;i+=4)responses.push(...await Promise.allSettled(requests.slice(i,i+4).map(async request=>{
        const payload=await readJson(`${BASE}${PATHS[sport]}/teams/${providerId}/schedule?season=${request.season}&seasontype=${request.seasonType}&limit=1000`,fetchImpl);
        return parseTeamSchedule(payload,{sport,team,providerId,...request,now});
    })));
    const games=new Map(),failed=[],checked=[];
    let excluded=0;
    responses.forEach((response,i)=>{
      if(response.status==='rejected'){failed.push(requests[i]);return;}
      checked.push(requests[i]);excluded+=response.value.excluded;
      for(const game of response.value.games)if(!games.has(game.id))games.set(game.id,game);
    });
    if(!checked.length)throw Error('Completed team scores are unavailable from ESPN. No simulated scores substituted.');
    const rows=[...games.values()].sort((a,b)=>b.startsAt.localeCompare(a.startsAt)||a.id.localeCompare(b.id));
    const value={sport,team,teamName:selected.name,games:rows,seasons,checked,failed,excluded,
      source:'ESPN public team schedules (unofficial)',fetchedAt:now.toISOString(),latestGame:rows[0]?.date||null,
      cached:false,partial:failed.length>0,warning:failed.length?`${failed.length} of ${requests.length} season/stage requests failed; history may be incomplete.`:null};
    if(live){cache.set(key,{value,expires:now.getTime()+TTL});if(cache.size>128)cache.delete(cache.keys().next().value);}
    return value;
  })();
  if(live)pending.set(requestKey,task);
  try{return await task;}finally{if(pending.get(requestKey)===task)pending.delete(requestKey);}
}

export function clearTeamLogsCache(){cache.clear();pending.clear();}
