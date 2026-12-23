/**
 * NBA games, box scores and injury reports from ESPN's public (unofficial) JSON.
 * Everything is parsed defensively: unknown shapes produce a clear "unavailable" error or an empty list, never a guess.
 * Injury statuses are shown exactly as the source reports them; nothing is inferred about who will play.
 */
import {teamCodeFor,fetchJsonWithRetry} from './defense-position.mjs';
import {positionLabel} from '../public/positions.mjs';

const BASE='https://site.api.espn.com/apis/site/v2/sports/basketball/nba/';
const text=(value,max=240)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
const whole=value=>{const s=String(value??'').trim();return /^-?\d{1,4}$/.test(s)?Number(s):null;};
const isoDay=value=>/^\d{8}$/.test(value)&&!Number.isNaN(Date.parse(`${value.slice(0,4)}-${value.slice(4,6)}-${value.slice(6,8)}T00:00:00Z`))&&new Date(`${value.slice(0,4)}-${value.slice(4,6)}-${value.slice(6,8)}T00:00:00Z`).toISOString().slice(0,10).replaceAll('-','')===value;
export const validDay=isoDay;
export const validEventId=value=>/^\d{5,20}$/.test(String(value??''));

function statusOf(status){
  const type=status?.type||{};
  return {state:['pre','in','post'].includes(type.state)?type.state:'unknown',completed:type.completed===true,detail:text(type.shortDetail||type.detail||type.description,60)};
}
function sideOf(competitor){
  const code=teamCodeFor(competitor?.team);
  return {code,name:text(competitor?.team?.displayName||competitor?.team?.name,60),score:whole(competitor?.score?.value??competitor?.score),home:competitor?.homeAway==='home'};
}

/** One day's games from the scoreboard. Games whose teams cannot be identified are skipped. */
export function parseScoreboard(payload){
  const events=Array.isArray(payload?.events)?payload.events:null;
  if(!events)throw Error('Scoreboard source returned invalid data.');
  const games=[];
  for(const event of events){
    const competition=event?.competitions?.[0],id=String(event?.id??'');
    if(!validEventId(id)||!Array.isArray(competition?.competitors)||competition.competitors.length!==2)continue;
    const sides=competition.competitors.map(sideOf);
    if(sides.some(side=>!side.code)||sides[0].code===sides[1].code)continue;
    const home=sides.find(s=>s.home),away=sides.find(s=>!s.home);
    if(!home||!away)continue;
    games.push({id,date:text(event.date,30),status:statusOf(competition.status||event.status),home,away});
  }
  return games.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}

const COLUMNS=[['MIN','minutes'],['PTS','points'],['REB','rebounds'],['AST','assists'],['STL','steals'],['BLK','blocks'],['TO','turnovers'],['FG','fieldGoals'],['3PT','threes'],['FT','freeThrows'],['+/-','plusMinus']];
const KEY_ALIASES={minutes:['min','minutes'],points:['pts','points'],rebounds:['reb','rebounds'],assists:['ast','assists'],steals:['stl','steals'],blocks:['blk','blocks'],turnovers:['to','turnovers'],
  fieldGoals:['fg','fieldgoalsmade-fieldgoalsattempted'],threes:['3pt','threepointfieldgoalsmade-threepointfieldgoalsattempted'],freeThrows:['ft','freethrowsmade-freethrowsattempted'],plusMinus:['+/-','plusminus']};
const indexFor=(group,field)=>{for(const source of [group.keys,group.names,group.labels]){if(!Array.isArray(source))continue;const i=source.findIndex(name=>KEY_ALIASES[field].includes(String(name).toLowerCase()));if(i>=0)return i;}return -1;};

/** A full box score. For finished games each team's player points must add up to its score, otherwise it is rejected. */
export function parseBoxScore(payload,{id}={}){
  const header=payload?.header,competition=header?.competitions?.[0];
  if(!competition||String(header?.id??competition.id)!==String(id))throw Error('Box score does not match the requested game.');
  if(!Array.isArray(competition.competitors)||competition.competitors.length!==2)throw Error('Game must have exactly two teams.');
  const status=statusOf(competition.status);
  const sides=new Map();
  for(const competitor of competition.competitors){const side=sideOf(competitor);if(!side.code)throw Error('A team in the box score could not be identified.');sides.set(String(competitor.team?.id),{...side,players:[]});}
  const boxes=Array.isArray(payload?.boxscore?.players)?payload.boxscore.players:[];
  for(const box of boxes){
    const side=sides.get(String(box.team?.id));if(!side)throw Error('Box score team does not match the game.');
    for(const group of box.statistics||[]){
      const at=Object.fromEntries(Object.keys(KEY_ALIASES).map(field=>[field,indexFor(group,field)]));
      for(const row of group.athletes||[]){
        const athleteId=String(row?.athlete?.id||'');if(!/^\d{1,20}$/.test(athleteId))continue;
        const stats=Array.isArray(row.stats)?row.stats:[],played=row.didNotPlay!==true&&stats.length>0;
        const values=Object.fromEntries(COLUMNS.map(([label,field])=>[label,at[field]>=0&&played?text(String(stats[at[field]]??''),12):'']));
        side.players.push({id:athleteId,name:text(row.athlete.displayName||row.athlete.shortName,60),position:positionLabel(row.athlete?.position?.abbreviation)||'',starter:row.starter===true,
          played:played&&values.MIN!==''&&values.MIN!=='0',reason:row.didNotPlay===true?text(row.reason,80):'',stats:values});
      }
    }
  }
  const teams=[...sides.values()];
  if(status.completed){
    for(const side of teams){
      const total=side.players.reduce((sum,p)=>sum+(whole(p.stats.PTS)??0),0);
      if(side.score===null||total!==side.score)throw Error(`Box score points (${total}) do not match the final score (${side.score}).`);
    }
  }
  return {id:String(id),date:text(competition.date||header.date,30),status,labels:COLUMNS.map(([label])=>label),teams:teams.sort((a,b)=>Number(a.home)-Number(b.home)).map(side=>({code:side.code,name:side.name,score:side.score,home:side.home,
    players:side.players.sort((a,b)=>Number(b.starter)-Number(a.starter)||Number(b.played)-Number(a.played))}))};
}

/** League injury report, grouped by team. Status text is shown as reported. */
export function parseInjuries(payload){
  const groups=Array.isArray(payload?.injuries)?payload.injuries:null;
  if(!groups)throw Error('Injury source returned invalid data.');
  const teams=[];
  for(const group of groups){
    const code=teamCodeFor({displayName:group?.displayName,abbreviation:group?.abbreviation,name:group?.name});
    if(!code||!Array.isArray(group.injuries))continue;
    const players=group.injuries.map(item=>({name:text(item?.athlete?.displayName||item?.athlete?.fullName,60),position:positionLabel(item?.athlete?.position?.abbreviation)||text(item?.athlete?.position?.abbreviation,6),
      status:text(item?.status||item?.type?.description,40),detail:text(item?.details?.type||item?.type?.detail,60),comment:text(item?.shortComment||item?.longComment,280),date:text(item?.date,30)})).filter(p=>p.name&&p.status);
    if(players.length)teams.push({code,name:TEAM_NAME(code,group),players});
  }
  return teams.sort((a,b)=>a.code.localeCompare(b.code));
}
const TEAM_NAME=(code,group)=>text(group?.displayName,60)||code;

export function createExtrasService({fetchImpl=fetch,now=()=>Date.now(),wait}={}){
  const cache=new Map();
  const readJson=url=>fetchJsonWithRetry(url,{fetchImpl,...(wait?{wait}:{})});
  async function cached(key,ttl,load){
    const hit=cache.get(key);
    if(hit&&now()-hit.time<ttl)return hit.value;
    try{const value=await load();cache.set(key,{time:now(),value});if(cache.size>200)cache.delete(cache.keys().next().value);return value;}
    catch(error){if(hit)return {...hit.value,stale:true};throw error;}
  }
  return {
    games:async day=>{if(!isoDay(day))throw Object.assign(Error('Use a date like 20261223.'),{status:400});return cached(`g:${day}`,60*1000,async()=>({date:day,games:parseScoreboard(await readJson(`${BASE}scoreboard?dates=${day}`)),source:'ESPN scoreboard (unofficial)'}));},
    boxScore:async id=>{if(!validEventId(id))throw Object.assign(Error('Use a numeric game id.'),{status:400});return cached(`b:${id}`,45*1000,async()=>{const box=parseBoxScore(await readJson(`${BASE}summary?event=${encodeURIComponent(id)}`),{id});return {...box,source:'ESPN game summary (unofficial)'};});},
    injuries:()=>cached('inj',10*60*1000,async()=>({teams:parseInjuries(await readJson(`${BASE}injuries`)),source:'ESPN injury report (unofficial). Statuses are shown as reported and can change before tip-off.'}))
  };
}
