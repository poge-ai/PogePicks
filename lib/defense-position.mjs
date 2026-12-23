/**
 * Defense by position, computed from ESPN box scores (unofficial public API, no credentials).
 *
 * For every NBA team we look at its most recent completed regular-season games and add up the points scored against it by
 * the opposing players, grouped by the position ESPN lists for each player. A team that allows many points to point guards is
 * a weak defense against point guards. This is descriptive history: positions are ESPN's single listed label per player, and
 * it says nothing about who actually guarded whom.
 *
 * A game only counts when its box score is final and the players' points add up exactly to the final score, so a partly
 * loaded or malformed box score can never skew a ranking. Rejected games are remembered so they are not fetched again.
 */
import {TEAMS,normalizeTeamName} from '../public/teams.mjs';
import {parseTeamSchedule} from './team-logs.mjs';
import {seasonsFor} from './multi-game-logs.mjs';

import {POSITION_BUCKETS,BUCKET_LABELS,BUCKET_MEMBERS,RAW_LABELS,positionLabel} from '../public/positions.mjs';
export {POSITION_BUCKETS,BUCKET_LABELS,positionLabel};
export const WEAK_COUNT=10;
export const DEFAULTS={windowGames:20,minGames:8};
const BASE='https://site.api.espn.com/apis/site/v2/sports/basketball/nba/';
const ALIASES={laclippers:'laclippers',losangelesclippers:'laclippers'};
const ABBREVIATIONS={NY:'NYK',GS:'GSW',SA:'SAS',NO:'NOP',WSH:'WAS',UTAH:'UTA',PHO:'PHX',BKN:'BKN',BRK:'BKN'};
const canonical=name=>{const key=normalizeTeamName(name);return ALIASES[key]||key;};
const NAME_TO_CODE=new Map(TEAMS.NBA.map(team=>[canonical(team.name),team.code]));
const CODES=new Set(TEAMS.NBA.map(team=>team.code));

/** Our team code for an ESPN team object, or null when it cannot be identified with certainty. */
export function teamCodeFor(team){
  const byName=NAME_TO_CODE.get(canonical(team?.displayName||team?.name||''));
  if(byName)return byName;
  const abbreviation=String(team?.abbreviation||'').toUpperCase(),mapped=ABBREVIATIONS[abbreviation]||abbreviation;
  return CODES.has(mapped)?mapped:null;
}

const wholeNumber=value=>{
  const text=String(value??'').trim();
  return /^\d{1,3}$/.test(text)?Number(text):null;
};
function minutesOf(value){
  const text=String(value??'').trim();
  if(/^\d{1,3}$/.test(text))return Number(text);
  const clock=/^(\d{1,3}):([0-5]\d)$/.exec(text);
  return clock?Number(clock[1])+Number(clock[2])/60:null;
}
const scoreOf=raw=>{const value=raw&&typeof raw==='object'?(raw.value??raw.displayValue):raw;return wholeNumber(typeof value==='number'?String(value):value);};
/** Made 3-pointers from a "made-attempts" cell such as "3-8". Null when the cell is not that shape. */
export function madeOf(value){
  const m=/^(\d{1,2})\s*[-/]\s*(\d{1,2})$/.exec(String(value??'').trim());
  return m&&Number(m[1])<=Number(m[2])?Number(m[1]):null;
}
const columnIndex=(group,wanted)=>{
  for(const source of [group.keys,group.names,group.labels]){
    if(!Array.isArray(source))continue;
    const index=source.findIndex(name=>wanted.includes(String(name).toLowerCase()));
    if(index>=0)return index;
  }
  return -1;
};

/**
 * One finished game's box score, reduced to what the rankings need.
 * Throws when the game is not final, belongs to another event, has unidentifiable teams, or its points do not add up.
 */
export function parseGameSummary(payload,{id}={}){
  const header=payload?.header,competition=header?.competitions?.[0];
  if(!competition||String(header?.id??competition.id)!==String(id))throw Error('Game summary identity did not match the requested game.');
  const status=competition.status?.type;
  if(status?.completed!==true||status?.state!=='post'||/cancel|postpon|suspend|forfeit|abandon/i.test(`${status?.name} ${status?.description}`))throw Error('Game is not a completed game.');
  const date=String(competition.date||header.date||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Game date is missing.');
  const competitors=competition.competitors;
  if(!Array.isArray(competitors)||competitors.length!==2)throw Error('Game must have exactly two teams.');
  const sides=new Map();
  for(const competitor of competitors){
    const code=teamCodeFor(competitor.team),score=scoreOf(competitor.score);
    if(!code||score===null||!['home','away'].includes(competitor.homeAway))throw Error('A team or final score in the game summary could not be verified.');
    sides.set(String(competitor.team?.id),{code,score,home:competitor.homeAway==='home',players:[],ids:new Set()});
  }
  if(new Set([...sides.values()].map(side=>side.code)).size!==2)throw Error('Both teams in the game summary resolve to the same team.');
  const boxes=payload?.boxscore?.players;
  if(!Array.isArray(boxes)||boxes.length!==2)throw Error('Player box score is missing.');
  for(const box of boxes){
    const side=sides.get(String(box.team?.id));
    if(!side||side.players.length)throw Error('Box score team does not match the game.');
    for(const group of box.statistics||[]){
      const pointsAt=columnIndex(group,['points','pts']),minutesAt=columnIndex(group,['minutes','min']),threesAt=columnIndex(group,['threepointfieldgoalsmade-threepointfieldgoalsattempted','3pt','fg3','3pm']);
      if(pointsAt<0||minutesAt<0)throw Error('Box score has no points or minutes column.');
      for(const row of group.athletes||[]){
        const athleteId=String(row?.athlete?.id||'');
        if(!/^\d{1,20}$/.test(athleteId)||row.didNotPlay===true)continue;
        const stats=row.stats;
        if(!Array.isArray(stats)||stats.length===0)continue;
        const points=wholeNumber(stats[pointsAt]),minutes=minutesOf(stats[minutesAt]);
        if(points===null||minutes===null)continue; // players who did not play have blank or dashed lines
        if(side.ids.has(athleteId))throw Error('A player appears twice in one box score.');
        side.ids.add(athleteId);
        const threes=threesAt>=0?madeOf(stats[threesAt]):null;
        side.players.push({id:athleteId,position:positionLabel(row.athlete?.position?.abbreviation),minutes,points,threes});
      }
    }
  }
  const teams={};
  for(const side of sides.values()){
    const total=side.players.reduce((sum,player)=>sum+player.points,0);
    if(side.players.length<5||total!==side.score)throw Error(`Box score points (${total}) do not match the final score (${side.score}).`);
    teams[side.code]={home:side.home,score:side.score,players:side.players};
  }
  return {id:String(id),date,teams};
}

/** Two records per game: what each team's defense allowed to the other team's players, by listed position. */
export function tallyGame(game){
  const [first,second]=Object.keys(game.teams),records=[];
  for(const [defense,offense] of [[first,second],[second,first]]){
    const allowed=Object.fromEntries([...RAW_LABELS,'?'].map(label=>[label,0])),made=Object.fromEntries([...RAW_LABELS,'?'].map(label=>[label,0]));
    let threesKnown=true;
    for(const player of game.teams[offense].players){
      allowed[player.position||'?']+=player.points;
      if(Number.isInteger(player.threes))made[player.position||'?']+=player.threes;else threesKnown=false;
    }
    // Threes are kept only when every player's 3PT cell was readable; a partial count would understate the defense.
    records.push(threesKnown?{id:game.id,date:game.date,defense,offense,allowed,t:made}:{id:game.id,date:game.date,defense,offense,allowed});
  }
  return records;
}

const sumBucket=(allowed,bucket)=>BUCKET_MEMBERS[bucket].reduce((sum,label)=>sum+(allowed[label]||0),0);

/**
 * Rank every team's defense against every position bucket using its latest `windowGames` records.
 * Rank 1 allows the most points (weakest defense). Ties break by team code so results are stable.
 */
export function buildRankings(records,{windowGames=DEFAULTS.windowGames,minGames=DEFAULTS.minGames,stat='points'}={}){
  const field=stat==='threes'?'t':'allowed';
  const byTeam=new Map();
  for(const record of records){
    if(!CODES.has(record.defense)||!record[field])continue;
    if(!byTeam.has(record.defense))byTeam.set(record.defense,[]);
    byTeam.get(record.defense).push(record);
  }
  const recent=new Map();
  for(const [team,list] of byTeam)recent.set(team,list.sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id)).slice(0,windowGames));
  const eligible=[...recent].filter(([,list])=>list.length>=minGames);
  const buckets={};
  for(const bucket of POSITION_BUCKETS){
    const rows=eligible.map(([team,list])=>({
      team,name:TEAMS.NBA.find(t=>t.code===team).name,games:list.length,
      allowed:list.reduce((sum,record)=>sum+sumBucket(record[field],bucket),0)/list.length
    })).sort((a,b)=>b.allowed-a.allowed||a.team.localeCompare(b.team));
    rows.forEach((row,index)=>{row.rank=index+1;row.weak=index<WEAK_COUNT&&rows.length>=WEAK_COUNT*2;});
    buckets[bucket]=rows;
  }
  let classified=0,total=0,gameIds=new Set();
  for(const [,list] of recent)for(const record of list){gameIds.add(record.id);for(const [label,points] of Object.entries(record[field])){total+=points;if(label!=='?')classified+=points;}}
  return {buckets,coverage:{teamsRanked:eligible.length,teamsSeen:byTeam.size,games:gameIds.size,classifiedShare:total?classified/total:null}};
}

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
/** GET JSON with a timeout and a couple of polite retries for rate limits, server errors and network failures. */
export async function fetchJsonWithRetry(url,{fetchImpl=fetch,attempts=3,timeoutMs=12000,wait=sleep}={}){
  let lastError;
  for(let attempt=1;attempt<=attempts;attempt++){
    try{
      const response=await fetchImpl(url,{signal:AbortSignal.timeout(timeoutMs),headers:{Accept:'application/json'}});
      if(response.ok){const body=await response.json();if(body&&typeof body==='object')return body;throw Object.assign(Error('Source returned invalid data.'),{retry:false});}
      lastError=Object.assign(Error(`Source returned HTTP ${response.status}.`),{retry:response.status===429||response.status>=500,retryAfter:Number(response.headers?.get?.('retry-after'))});
    }catch(error){lastError=error.retry===false?error:Object.assign(error,{retry:true});}
    if(!lastError.retry||attempt===attempts)break;
    await wait(Number.isFinite(lastError.retryAfter)&&lastError.retryAfter>0?Math.min(5000,lastError.retryAfter*1000):400*attempt);
  }
  throw lastError;
}

/**
 * Keeps the rankings fresh. Game tallies are cached on disk, so after the first build only new games are downloaded.
 * `get()` answers immediately from what is stored and starts a background refresh when the data is stale.
 */
export function createDefenseService({store,fetchImpl=fetch,now=()=>Date.now(),windowGames=DEFAULTS.windowGames,minGames=DEFAULTS.minGames,
  concurrency=3,staleMs=6*3600*1000,minRefreshMs=10*60*1000,wait=sleep}={}){
  const KEY='dvp:NBA';
  let snapshot=null,loaded=false,running=null,lastStart=0,error=null,progress={done:0,total:0,failed:0},partial=null;
  const readJson=url=>fetchJsonWithRetry(url,{fetchImpl,wait});

  async function load(){
    if(loaded)return;
    loaded=true;
    try{const entry=await store?.read(KEY);if(entry&&entry.games&&typeof entry.games==='object')snapshot=entry;}catch{snapshot=null;}
  }
  const records=()=>Object.values(snapshot?.games||{}).flatMap(game=>game.r);
  const view=()=>{
    const rankings=snapshot?buildRankings(records(),{windowGames,minGames}):null,threes=snapshot?buildRankings(records(),{windowGames,minGames,stat:'threes'}):null;
    const ready=rankings&&rankings.coverage.teamsRanked>0;
    return {sport:'NBA',status:running?'building':ready?'ready':error?'error':'empty',progress:{...progress},
      asOf:snapshot?new Date(snapshot.time).toISOString():null,season:snapshot?.season??null,windowGames,minGames,weakCount:WEAK_COUNT,
      labels:BUCKET_LABELS,buckets:ready?rankings.buckets:{},threesBuckets:ready&&threes.coverage.teamsRanked>0?threes.buckets:{},threesCoverage:threes?.coverage||null,coverage:rankings?.coverage||null,
      source:'ESPN game box scores (unofficial)',
      warning:partial||(rankings&&rankings.coverage.classifiedShare!==null&&rankings.coverage.classifiedShare<0.9?'Some players have no listed position, so totals are understated for every team.':null),
      error:ready?null:error};
  };

  async function listGames(season,at){
    const directory=await readJson(BASE+'teams?limit=50');
    const entries=directory.sports?.[0]?.leagues?.[0]?.teams;
    if(!Array.isArray(entries))throw Error('Team directory source returned invalid data.');
    const providerIds=new Map();
    for(const entry of entries){const team=entry.team||entry,code=teamCodeFor(team);if(code&&/^\d{1,20}$/.test(String(team.id)))providerIds.set(code,String(team.id));}
    if(providerIds.size<TEAMS.NBA.length)throw Error(`Only ${providerIds.size} of ${TEAMS.NBA.length} teams could be identified in the team directory.`);
    const wanted=new Map();let failedTeams=0;
    const queue=[...providerIds];
    await Promise.all(Array.from({length:Math.min(4,queue.length)},async()=>{
      for(let item=queue.shift();item;item=queue.shift()){
        const [code,providerId]=item;
        try{
          const payload=await readJson(`${BASE}teams/${providerId}/schedule?season=${season}&seasontype=2&limit=1000`);
          const {games}=parseTeamSchedule(payload,{sport:'NBA',team:code,providerId,season,seasonType:2,now:new Date(at)});
          for(const game of games.slice(0,windowGames))wanted.set(game.id,{id:game.id,date:game.date});
        }catch{failedTeams++;}
      }
    }));
    if(failedTeams===TEAMS.NBA.length)throw Error('No team schedules could be loaded from ESPN.');
    return {wanted,failedTeams};
  }

  async function build(){
    const at=now(),season=seasonsFor('NBA',new Date(at))[0];
    const previous=snapshot&&snapshot.season===season?snapshot:null;
    const games={...(previous?.games||{})},rejected={...(previous?.rejected||{})};
    const {wanted,failedTeams}=await listGames(season,at);
    const todo=[...wanted.values()].filter(game=>!games[game.id]&&!rejected[game.id]);
    progress={done:0,total:todo.length,failed:0};
    let sinceSave=0;
    const persist=async()=>{
      const keep=new Set(wanted.keys());
      const trimmed=Object.fromEntries(Object.entries(games).filter(([id])=>keep.has(id)||failedTeams>0));
      snapshot={time:now(),season,games:trimmed,rejected};
      try{await store?.save(KEY,snapshot);}catch{/* the in-memory result is still used */}
    };
    const queue=[...todo];
    await Promise.all(Array.from({length:Math.min(concurrency,queue.length)},async()=>{
      for(let game=queue.shift();game;game=queue.shift()){
        try{
          const summary=await readJson(`${BASE}summary?event=${encodeURIComponent(game.id)}`);
          let parsed;
          try{parsed=parseGameSummary(summary,{id:game.id});}
          catch(reason){rejected[game.id]=String(reason.message).slice(0,160);progress.failed++;continue;}
          games[game.id]={d:parsed.date,r:tallyGame(parsed)};
        }catch{progress.failed++;}
        finally{progress.done++;if(++sinceSave>=25){sinceSave=0;await persist();}}
      }
    }));
    await persist();
    partial=failedTeams?`${failedTeams} team schedule${failedTeams===1?'':'s'} could not be loaded, so some rankings may use older games.`:
      progress.failed?`${progress.failed} game box score${progress.failed===1?' was':'s were'} unavailable or failed validation and ${progress.failed===1?'was':'were'} skipped.`:null;
    error=null;
  }

  function start(){
    if(running)return running;
    lastStart=now();
    running=build().catch(failure=>{error=String(failure?.message||'Defense rankings could not be built.').slice(0,200);}).finally(()=>{running=null;});
    return running;
  }
  return {
    async get({refresh=false}={}){
      await load();
      const stale=!snapshot||now()-snapshot.time>staleMs||snapshot.season!==seasonsFor('NBA',new Date(now()))[0];
      // Whatever the reason, never start another download within minRefreshMs of the last one, so an outage is not hammered.
      const due=!lastStart||now()-lastStart>=minRefreshMs;
      if(!running&&due&&(stale||refresh))start();
      return view();
    },
    /** Resolves when any running build finishes. Used by tests and shutdown. */
    async idle(){await running;},
    view
  };
}
