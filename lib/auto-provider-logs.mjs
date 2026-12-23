import {richerHistory} from './history-coverage.mjs';
import {recordedTotalBases} from './recorded-opportunity.mjs';
/** PogePicks v1.7.7 — key-free, league-specific historical player game logs.
 * Public endpoints can change without notice. Use only completed, dated, regular-season
 * player statistics. No fabricated dates, opponents, or zeroes for missing values.
 * Player is initially selected from an ESPN roster; MLB/NHL identities are resolved
 * against their league's own IDs by exact, unambiguous name matching.
 */
import {getPlayerGameLogs as espnLogs} from './multi-game-logs.mjs';
import {getBalldontlieLogs} from './balldontlie-logs.mjs';
import {calendarDay,teamCode} from './nba-model.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const TTL = 5*60*1000, STALE_TTL = 12*60*60*1000, cache = new Map();
const cacheDirectory=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','.cache','player-logs');
const cachePath=key=>path.join(cacheDirectory,createHash('sha256').update(key).digest('hex')+'.json');
async function readDisk(key){
 try{const v=JSON.parse(await fs.readFile(cachePath(key),'utf8'));
  if(!v||!v.savedAt||!Array.isArray(v.value?.rows)||v.key!==key)return null;
  return v;
 }catch{return null;}
}
async function writeDisk(key,value){
 try{await fs.mkdir(cacheDirectory,{recursive:true});await fs.writeFile(cachePath(key),JSON.stringify({key,savedAt:Date.now(),value}),{mode:0o600});}
 catch{ /* disk cache optional; never prevent real data from loading */ }
}

const clean = s => String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const finite = x => x===undefined||x===null||x===''?null:(Number.isFinite(Number(x))&&Number(x)>=0?Number(x):null);
const actualDate = (s,now) => calendarDay(String(s||''))&&String(s)<=now.toISOString().slice(0,10);
const seasons = (sport,now) => {const y=now.getUTCFullYear(),m=now.getUTCMonth();if(sport==='NBA'||sport==='NHL'){const start=m>=8?y:y-1;return [start,start-1];}if(sport==='NFL'){const year=m>=7?y:y-1;return [year,year-1];}return [y,y-1];};
const minutesValue=value=>{if(typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=130)return value;const match=/^(\d{1,3}):(\d{2})$/.exec(String(value||''));return match&&Number(match[2])<60?Number(match[1])+Number(match[2])/60:null;};
const inningsOuts=value=>{const m=/^(\d{1,2})(?:\.([012]))?$/.exec(String(value??''));return m?Number(m[1])*3+Number(m[2]||0):null;};
const makeRow = (sport,{name,id,team,season,date,opponent,home,gameId,stat,value,source}) => ({sport,type:'player',name,playerId:String(id),team,season,date,opponent:opponent||'—',home:home??null,gameId:String(gameId||`${date}:${opponent}`),stat,value,source});
const uniqueRows = rows => [...new Map(rows.map(r=>[JSON.stringify([r.gameId,r.stat,r.value,r.date,r.opponent,r.home,r.minutes,r.opportunity]),r])).values()].sort((a,b)=>b.date.localeCompare(a.date));
const gameCount = rows => new Set(rows.map(r=>r.gameId)).size;
async function getJson(url,fetchImpl,timeoutMs=11000){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeoutMs);
 try{const response=await fetchImpl(url,{signal:ctrl.signal,headers:{Accept:'application/json','User-Agent':'PogePicks/1.7.7 (local personal research)'}});
  if(!response.ok)throw Error(`HTTP ${response.status} from ${new URL(url).hostname}`);
  const data=await response.json();if(!data||typeof data!=='object')throw Error('Invalid response from source.');return data;
 }finally{clearTimeout(timer);}
}
async function getText(url,fetchImpl,timeoutMs=20000){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeoutMs);
 try{const response=await fetchImpl(url,{signal:ctrl.signal,headers:{Accept:'text/csv','User-Agent':'PogePicks/1.7.7'}});
  if(!response.ok)throw Error(`HTTP ${response.status} from ${new URL(url).hostname}`);
  const contentLength=Number(response.headers?.get('content-length')||0);
  if(contentLength>32*1024*1024)throw Error('NFL data file exceeds 32 MB safety limit.');
  const csv=await response.text();if(csv.length>32*1024*1024)throw Error('NFL data download exceeds 32 MB safety limit.');return csv;
 }finally{clearTimeout(timer);}
}
function csvRows(data){
 // Supports quoted commas, double quotes, and CRLF. Full NFL releases share a bounded cache.
 let fields=[],record=[],value='',quote=false;
 for(let i=0;i<data.length;i++){
  const c=data[i];if(c==='"'){if(quote&&data[i+1]==='"'){value+='"';i++;}else quote=!quote;}
  else if(c===','&&!quote){record.push(value);value='';}
  else if((c==='\n'||c==='\r')&&!quote){if(c==='\r'&&data[i+1]==='\n')i++;record.push(value);value='';if(record.some(s=>s.trim()))fields.push(record);record=[];}
  else value+=c;
 }
 record.push(value);if(record.some(s=>s.trim()))fields.push(record);
 const headers=fields.shift()?.map(x=>x.trim().replace(/^\uFEFF/,''))||[];
 return fields.map(arr=>Object.fromEntries(headers.map((key,i)=>[key,arr[i]||''])));
}
const MLB_TEAMS={108:'LAA',109:'ARI',110:'BAL',111:'BOS',112:'CHC',113:'CIN',114:'CLE',115:'COL',116:'DET',117:'HOU',118:'KC',119:'LAD',120:'WSH',121:'NYM',133:'ATH',134:'PIT',135:'SD',136:'SEA',137:'SF',138:'STL',139:'TB',140:'TEX',141:'TOR',142:'MIN',143:'PHI',144:'ATL',145:'CHW',146:'MIA',147:'NYY',158:'MIL'};
export function parseMlbLogs(payload,{name,id,team,season,group,now=new Date()}={}){
 const rows=[];for(const section of payload?.stats||[]){for(const split of section.splits||[]){
  const date=String(split.date||'').slice(0,10),stats=split.stat||{};
  if(!actualDate(date,now)||split.gameType&&split.gameType!=='R')continue;
  const map=group==='pitching'?{strikeouts:'strikeOuts',pitcher_outs:'outs'}:{hits:'hits',total_bases:'totalBases',rbis:'rbi'};
  for(const [stat,key] of Object.entries(map)){const value=stat==='pitcher_outs'?(finite(stats.outs)??inningsOuts(stats.inningsPitched)):stat==='total_bases'?(finite(stats[key])??recordedTotalBases({hits:stats.hits,doubles:stats.doubles,triples:stats.triples,homeRuns:stats.homeRuns})):finite(stats[key]);if(value===null||!Number.isInteger(value))continue;
   const opportunity=Object.fromEntries((group==='pitching'?[['pitches',stats.numberOfPitches],['batters_faced',stats.battersFaced],['games_started',stats.gamesStarted],['earned_runs',stats.earnedRuns],['walks_allowed',stats.baseOnBalls]]:[['plate_appearances',stats.plateAppearances],['at_bats',stats.atBats],['walks',stats.baseOnBalls],['home_runs',stats.homeRuns],['doubles',stats.doubles],['triples',stats.triples],['strikeouts_batting',stats.strikeOuts]]).map(([k,v])=>[k,finite(v)]).filter(([,v])=>v!==null));
   rows.push({...makeRow('MLB',{name,id,team,season,date,opponent:MLB_TEAMS[split.opponent?.id]||split.opponent?.abbreviation||'—',home:typeof split.isHome==='boolean'?split.isHome:null,gameId:split.game?.gamePk||split.game?.id||split.gamePk||`${date}:${split.opponent?.id||''}`,stat,value,source:'MLB Stats API'}),gameTeam:MLB_TEAMS[split.team?.id]||null,appearanceRole:group,...stat==='total_bases'&&finite(stats.totalBases)===null?{derivedFrom:['hits','doubles','triples','home runs']}:{},opportunity});
  }
 }}return uniqueRows(rows);
}
async function mlb({name,id,team,now,fetchImpl}){
 const search=await getJson(`https://statsapi.mlb.com/api/v1/people/search?names=${encodeURIComponent(name)}&sportIds=1`,fetchImpl);
 const exact=(search.people||[]).filter(p=>clean(p.fullName)===clean(name));
 if(exact.length!==1)throw Error(`MLB ID could not be matched uniquely for ${name}.`);
 const person=exact[0],rows=[],used=[],errors=[];
 for(const season of seasons('MLB',now)){
  let found=0;for(const group of ['hitting','pitching']){
   try{const data=await getJson(`https://statsapi.mlb.com/api/v1/people/${person.id}/stats?stats=gameLog&group=${group}&season=${season}&gameType=R`,fetchImpl);
    const batch=parseMlbLogs(data,{name,id,team,season,group,now});rows.push(...batch);found+=batch.length;
   }catch(e){errors.push(e.message);}
  }
  if(found)used.push(season);
 }
 if(!rows.length)throw Error(errors[0]||'MLB Stats API has no game logs for this player.');
 return {rows:uniqueRows(rows),seasons:used,source:'MLB Stats API (public)',providerIds:{espn:String(id),mlb:String(person.id)},partial:errors.length>0,warning:errors.length?'Some MLB batting or pitching requests failed; coverage may be incomplete.':''};
}
export function parseNhlLogs(payload,{name,id,team,season,now=new Date()}={}){
 const games=payload?.gameLog||payload?.games||[],rows=[];
 for(const game of games){const date=String(game.gameDate||'').slice(0,10);if(!actualDate(date,now))continue;
  const opp=typeof game.opponentAbbrev==='object'?game.opponentAbbrev.default:game.opponentAbbrev||game.opponentTeamAbbrev||'—';
  const isGoalie=game.saves!==undefined||game.savePctg!==undefined;
  const mapping=isGoalie?{saves:'saves'}:{goals:'goals',assists:'assists',points:'points',shots_on_goal:'shots'};
  const gid=game.gameId||`${date}:${opp}`,minutes=minutesValue(game.toi||game.timeOnIce),opportunity=Object.fromEntries([['shots_faced',game.shotsAgainst],['power_play_points',game.powerPlayPoints],['shifts',game.shifts],['games_started',game.gamesStarted],['goals_against',game.goalsAgainst],['power_play_goals',game.powerPlayGoals]].map(([k,v])=>[k,finite(v)]).filter(([,v])=>v!==null));
  for(const [stat,key] of Object.entries(mapping)){const value=finite(game[key]);if(value===null)continue;
   rows.push({...makeRow('NHL',{name,id,team,season,date,opponent:opp,home:['H','R','A'].includes(game.homeRoadFlag)?game.homeRoadFlag==='H':null,gameId:gid,stat,value,source:'NHL Web API'}),appearanceRole:isGoalie?'goalie':'skater',minutes,opportunity});
  }
 }
 return uniqueRows(rows);
}
const fullNameNhl = a => [typeof a.firstName==='string'?a.firstName:a.firstName?.default,typeof a.lastName==='string'?a.lastName:a.lastName?.default].filter(Boolean).join(' ');
async function nhl({name,id,team,now,fetchImpl}){
 const years=seasons('NHL',now),responses=await Promise.allSettled(years.map(async year=>{
  const key=`${year}${year+1}`;
  return await getJson(`https://api-web.nhle.com/v1/club/${encodeURIComponent(team)}/roster/${key}`,fetchImpl);
 }));
 const athletes=responses.filter(x=>x.status==='fulfilled').flatMap(x=>[...(x.value.forwards||[]),...(x.value.defensemen||[]),...(x.value.goalies||[])]);
 const matches=[...new Map(athletes.filter(a=>clean(fullNameNhl(a))===clean(name)).map(a=>[String(a.id),a])).values()];
 if(matches.length!==1)throw Error(`NHL player ID could not be matched uniquely for ${name} on ${team}.`);
 const nhlId=matches[0].id,rows=[],used=[],errors=[];
 for(const year of years){const season=Number(`${year}${year+1}`);
  try{const result=await getJson(`https://api-web.nhle.com/v1/player/${nhlId}/game-log/${season}/2`,fetchImpl);
   const parsed=parseNhlLogs(result,{name,id,team,season,now});if(parsed.length){rows.push(...parsed);used.push(season);}
  }catch(e){errors.push(e.message);}
 }
 if(!rows.length)throw Error(errors[0]||'NHL Web API has no logs for this player.');
 return {rows:uniqueRows(rows),seasons:used,source:'NHL Web API (public)',providerIds:{espn:String(id),nhl:String(nhlId)},partial:errors.length>0,warning:errors.length?'Some NHL seasons could not be fetched.':''};
}
export function parseNbaStats(payload,{name,id,team,season,providerPlayerId,now=new Date()}={}){
 const result=payload?.resultSets?.[0]||payload?.resultSet;if(!Array.isArray(result?.headers)||!Array.isArray(result?.rowSet))return [];
 const idx=Object.fromEntries(result.headers.map((h,i)=>[h,i]));
 const map={points:'PTS',rebounds:'REB',assists:'AST',threes:'FG3M',steals:'STL',blocks:'BLK',turnovers:'TOV'};
 const months={JAN:'01',FEB:'02',MAR:'03',APR:'04',MAY:'05',JUN:'06',JUL:'07',AUG:'08',SEP:'09',OCT:'10',NOV:'11',DEC:'12'};
 const rows=[];
 for(const values of result.rowSet){
  const raw=String(values[idx.GAME_DATE]||''),match=/^([A-Z]{3}) (\d{1,2}), (\d{4})$/i.exec(raw);
  const date=match?`${match[3]}-${months[match[1].toUpperCase()]||'00'}-${match[2].padStart(2,'0')}`:/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(raw)?raw.slice(0,10):'';
  if(!calendarDay(date)||!actualDate(date,now))continue;
  if(providerPlayerId&&idx.PLAYER_ID!==undefined&&String(values[idx.PLAYER_ID])!==String(providerPlayerId))continue;
  const outcome=idx.WL===undefined?'':String(values[idx.WL]);if(idx.WL!==undefined&&!['W','L'].includes(outcome))continue;
  const matchup=String(values[idx.MATCHUP]||''),parts=matchup.trim().split(/\s+/),at=parts.includes('@'),vs=parts.includes('vs.');
  const gameTeam=teamCode(parts[0]),opponent=teamCode(parts.at(-1)),gameId=String(values[idx.Game_ID]||values[idx.GAME_ID]||'');
  if(!gameTeam||!opponent||gameTeam===opponent||!at&&!vs||!/^\d{1,20}$/.test(gameId))continue;
  const minutesRaw=idx.MIN===undefined?null:values[idx.MIN];let minutes=null;
  if(minutesRaw!==null&&minutesRaw!==undefined){const text=String(minutesRaw).trim();if(/dnp|inactive|did not play/i.test(text))continue;const clock=/^(\d{1,2}):(\d{2})$/.exec(text);minutes=clock&&Number(clock[2])<60?Number(clock[1])+Number(clock[2])/60:finite(text);if(minutes!==null&&minutes>100)minutes=null;}
  if(minutes===0&&Object.values(map).every(column=>finite(values[idx[column]])===null||finite(values[idx[column]])===0))continue;
  for(const [stat,column] of Object.entries(map)){const value=finite(values[idx[column]]);if(value===null||!Number.isInteger(value))continue;
   rows.push({...makeRow('NBA',{name,id,team,season,date,opponent,home:at?false:true,gameId,stat,value,source:'NBA Stats API'}),gameTeam,final:['W','L'].includes(outcome),minutes,opportunity:Object.fromEntries([['field_goal_attempts','FGA'],['three_point_attempts','FG3A'],['free_throw_attempts','FTA'],['field_goals_made','FGM'],['three_pointers_made','FG3M'],['free_throws_made','FTM']].map(([key,col])=>[key,idx[col]===undefined?null:finite(values[idx[col]])]).filter(([,v])=>v!==null))});}
 }
 const seen=new Map(),conflicts=new Set();for(const row of rows){const key=row.gameId+':'+row.stat,old=seen.get(key);if(old&&(old.value!==row.value||old.date!==row.date||old.opponent!==row.opponent||old.gameTeam!==row.gameTeam))conflicts.add(row.gameId);seen.set(key,row);}
 return uniqueRows(rows.filter(row=>!conflicts.has(row.gameId)));
}
async function nba({name,id,team,now,fetchImpl}){
 // IMPORTANT: ESPN roster athlete IDs are not NBA Stats PERSON_IDs. Resolve by exact name.
 const start=seasons('NBA',now)[0],rosterUrl=new URL('https://stats.nba.com/stats/commonallplayers');
 for(const [k,v] of Object.entries({IsOnlyCurrentSeason:'0',LeagueID:'00',Season:`${start}-${String(start+1).slice(-2)}`}))rosterUrl.searchParams.set(k,v);
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6500);
 let roster;
 try{const res=await fetchImpl(rosterUrl.href,{signal:ctrl.signal,headers:{Accept:'application/json',Origin:'https://www.nba.com',Referer:'https://www.nba.com/','User-Agent':'Mozilla/5.0'}});
  if(!res.ok)throw Error(`NBA Stats player directory HTTP ${res.status}`);roster=await res.json();
 }finally{clearTimeout(timer);}
 const all=roster?.resultSets?.[0]||roster?.resultSet||{};
 if(!Array.isArray(all.headers)||!Array.isArray(all.rowSet))throw Error('NBA Stats player directory is unavailable.');
 const indexes=Object.fromEntries(all.headers.map((h,i)=>[h,i]));
 const found=all.rowSet.filter(row=>clean(row[indexes.DISPLAY_FIRST_LAST]||row[indexes.DISPLAY_LAST_COMMA_FIRST])===clean(name));
 if(found.length!==1)throw Error(`NBA Stats could not uniquely match athlete ${name}; ESPN fallback will be used.`);
 const leagueId=found[0][indexes.PERSON_ID];
 if(!/^\d{1,20}$/.test(String(leagueId||'')))throw Error('NBA Stats returned no valid player ID.');
 const rows=[],used=[],errors=[];
 for(const year of seasons('NBA',now)){
  const season=`${year}-${String(year+1).slice(-2)}`;
  const url=new URL('https://stats.nba.com/stats/playergamelog');
  for(const [k,v] of Object.entries({PlayerID:leagueId,Season:season,SeasonType:'Regular Season',LeagueID:'00'}))url.searchParams.set(k,v);
  try{const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6500);
   let response;try{response=await fetchImpl(url.href,{signal:ctrl.signal,headers:{Accept:'application/json',Origin:'https://www.nba.com',Referer:'https://www.nba.com/','User-Agent':'Mozilla/5.0'}});}finally{clearTimeout(timer);}
   if(!response.ok)throw Error(`NBA Stats API HTTP ${response.status}`);
   const parsed=parseNbaStats(await response.json(),{name,id,team,season,providerPlayerId:leagueId,now});if(parsed.length){rows.push(...parsed);used.push(season);}
  }catch(e){errors.push(e.message);}
 }
 if(!rows.length)throw Error(errors[0]||'NBA Stats API has no logs for this athlete.');
 return {rows:uniqueRows(rows),providerIds:{espn:String(id),nbaStats:String(leagueId)},seasons:used,source:'NBA Stats API (unofficial access)',partial:errors.length>0,warning:errors.length?'Some NBA Stats seasons could not be fetched.':''};
}
const teamAlias={JAX:'JAC',JAC:'JAX',WAS:'WSH',WSH:'WAS',LA:'LAR',LAR:'LA',ARI:'ARZ',ARZ:'ARI'};
function sameTeam(a,b){return a===b||teamAlias[a]===b||teamAlias[b]===a;}
/** Match the ESPN roster identity to nflverse before reading any statistics. */
export function nflverseIdentity(players,id){
 const matches=[...new Set(players.filter(p=>String(p.espn_id)===String(id)).map(p=>p.gsis_id).filter(v=>/^00-\d{7}$/.test(v||'')))];
 if(matches.length!==1)throw Error('nflverse has no unique ESPN-to-GSIS player identity; use the ESPN fallback.');
 return matches[0];
}
export function parseNflverse(statsText,scheduleText,{name,id,team,gsisId=null,now=new Date()}={}){
 const games=Array.isArray(scheduleText)?scheduleText:csvRows(scheduleText),stats=Array.isArray(statsText)?statsText:csvRows(statsText),rows=[],today=now.toISOString().slice(0,10);
 // Production always uses a verified GSIS ID; legacy parser calls require a unique exact name.
 const ids=new Set(stats.filter(e=>clean(e.player_display_name||e.player_name||e.player)===clean(name)).map(e=>e.player_id||clean(name)));
 if(!gsisId&&ids.size!==1)return [];
 for(const entry of stats){
  if(entry.season_type!=='REG'||(gsisId?entry.player_id!==gsisId:clean(entry.player_display_name||entry.player_name||entry.player)!==clean(name)))continue;
  const season=Number(entry.season),week=Number(entry.week),gameTeam=entry.team||entry.recent_team,opp=entry.opponent_team||entry.opponent;
  if(!Number.isInteger(season)||!Number.isInteger(week)||!gameTeam||!opp||sameTeam(gameTeam,opp))continue;
  const matching=games.filter(g=>Number(g.season)===season&&Number(g.week)===week&&(!g.game_type||g.game_type==='REG')&&(!entry.game_id||entry.game_id===g.game_id)&&((sameTeam(g.home_team,gameTeam)&&sameTeam(g.away_team,opp))||(sameTeam(g.away_team,gameTeam)&&sameTeam(g.home_team,opp))));
  if(matching.length!==1)continue;const game=matching[0],date=game.gameday;
  if(!calendarDay(date)||date>=today||finite(game.home_score)===null||finite(game.away_score)===null)continue;
  const opportunity=Object.fromEntries(['attempts','carries','targets','target_share','air_yards_share','completions','passing_air_yards','receiving_air_yards','receiving_yards_after_catch'].map(k=>[k,(/air_yards/.test(k)&&entry[k]!==''&&entry[k]!==undefined&&Number.isFinite(Number(entry[k]))?Number(entry[k]):finite(entry[k]))]).filter(([,v])=>v!==null));
  for(const [stat,k] of Object.entries({pass_yds:'passing_yards',pass_tds:'passing_tds',rush_yds:'rushing_yards',rec_yds:'receiving_yards',receptions:'receptions'})){
   const raw=entry[k],value=stat.endsWith('_yds')&&raw!==''&&raw!==undefined&&Number.isFinite(Number(raw))&&Number(raw)>=-100?Number(raw):finite(raw);if(value===null||!Number.isInteger(value)||value>999)continue;
   rows.push({...makeRow('NFL',{name,id,team,season,date,opponent:opp,home:sameTeam(game.home_team,gameTeam),gameId:game.game_id,stat,value,source:'nflverse'}),gameTeam,final:true,providerPlayerId:entry.player_id||null,opportunity});
  }
 }
 const seen=new Map(),conflicts=new Set();for(const r of rows){const key=r.gameId+':'+r.stat,old=seen.get(key);if(old&&[old.date,old.opponent,old.gameTeam,old.value].join('|')!==[r.date,r.opponent,r.gameTeam,r.value].join('|'))conflicts.add(r.gameId);seen.set(key,r);}
 return uniqueRows(rows.filter(r=>!conflicts.has(r.gameId)));
}
let nflverseCache=null,nflversePending=null;
async function nfl({name,id,team,now,fetchImpl,refresh=false}){
 const years=seasons('NFL',now),bundleKey=years.join(':');
 if(refresh||!nflverseCache||nflverseCache.key!==bundleKey||Date.now()>nflverseCache.expiry){
  if(!nflversePending)nflversePending=(async()=>{
   const requests=[...years.map(y=>`https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_${y}.csv`),'https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv','https://github.com/nflverse/nflverse-data/releases/download/players/players.csv'];
   const parts=await Promise.allSettled(requests.map(url=>getText(url,fetchImpl)));
   if(parts[2].status!=='fulfilled'||parts[3].status!=='fulfilled'||parts.slice(0,2).every(p=>p.status!=='fulfilled'))throw Error('Current nflverse weekly files, schedule or player directory unavailable.');
   const stats=parts.slice(0,2).flatMap(p=>p.status==='fulfilled'?csvRows(p.value):[]),games=csvRows(parts[2].value),players=csvRows(parts[3].value);
   if(!stats.length||!games.length||!players.length)throw Error('nflverse returned an empty source table.');
   return {key:bundleKey,stats,games,players,partial:parts.slice(0,2).some(p=>p.status!=='fulfilled'),retrievedAt:new Date().toISOString(),expiry:Date.now()+TTL};
  })();
  try{nflverseCache=await nflversePending;}finally{nflversePending=null;}
 }
 const gsisId=nflverseIdentity(nflverseCache.players,id),rows=parseNflverse(nflverseCache.stats,nflverseCache.games,{name,id,team,gsisId,now});
 if(!rows.length)throw Error('nflverse did not return completed, dated weekly rows for the selected player.');
 if((now-Date.parse(rows[0].date+'T00:00:00Z'))/86400000>35)throw Error('nflverse player history is older than 35 days; checking ESPN instead.');
 return {rows,providerIds:{espn:String(id),nflverse:gsisId},seasons:[...new Set(rows.map(r=>r.season))].sort((a,b)=>b-a),source:'nflverse current season weekly stats + player IDs + final schedules (public)',retrievedAt:nflverseCache.retrievedAt,partial:nflverseCache.partial,warning:nflverseCache.partial?'One nflverse season could not be fetched; coverage is incomplete.':''};
}
const preferred={NBA:nba,NFL:nfl,MLB:mlb,NHL:nhl};
export async function getAutoPlayerLogs({sport,id,name,team='',refresh=false,fetchImpl=fetch,now=new Date(),espnFallback=espnLogs,thirdSource=getBalldontlieLogs,thirdKey=process.env.BALLDONTLIE_API_KEY}={}){
 if(!preferred[sport])throw Object.assign(Error('Unsupported league.'),{status:400});
 if(!/^\d{1,20}$/.test(String(id||''))||!name?.trim()||!team?.trim())throw Object.assign(Error('Choose a roster player with a team.'),{status:400});
 const key=`${sport}:v4:${id}:${name.trim().normalize('NFKC').toLowerCase()}:${team}`;
 const diskEligible=(fetchImpl===globalThis.fetch && espnFallback===espnLogs);
 let prior=cache.get(key);
 if(diskEligible&&!prior){const stored=await readDisk(key);if(stored){prior={...stored,expires:Math.min(stored.savedAt+TTL,Date.parse(stored.value?.retrievedAt)+TTL)};cache.set(key,prior);}}
 if(!refresh&&prior&&prior.expires>Date.now())return {...prior.value,cached:true};
 let result,warning='';
 try{result=await preferred[sport]({sport,id,name:name.trim(),team,now,fetchImpl,refresh});}
 catch(err){warning=`Dedicated ${sport} source unavailable (${err.message}). `;
  try{const fallback=await espnFallback({sport,id,name,team,refresh,fetchImpl,now});
   if(!Array.isArray(fallback.rows)||!fallback.rows.length)throw Error('No usable games returned.');
   result={...fallback,source:`ESPN ${sport} historical game logs (fallback, unofficial)`,seasons:fallback.seasons,rows:fallback.rows,partial:!!fallback.partial,warning:warning+(fallback.warning||'')};
  }catch(failure){
   if(sport==='NBA'&&thirdKey){
    try{const third=await thirdSource({name,id,team,key:thirdKey,fetchImpl,now});if(third.rows?.length){result={...third,partial:false,warning:warning+'ESPN game logs were unavailable; used your balldontlie key.'};}}
    catch(thirdError){warning+=`balldontlie also failed (${thirdError.message}). `;}
   }
   if(!result&&prior&&prior.savedAt+STALE_TTL>Date.now())return {...prior.value,cached:true,stale:true,warning:`Sources unavailable; showing previously fetched data. ${warning}${failure.message}`};
   if(!result)throw Error(`${warning}Fallback also failed: ${failure.message}. No simulated results substituted.`);
  }
 }
 // 3-pointers missing from every free source: use the optional keyed source, as one complete history (never stitched row by row).
 if(sport==='NBA'&&thirdKey&&!result.rows.some(r=>r.stat==='threes')){
  try{const third=await thirdSource({name,id,team,key:thirdKey,fetchImpl,now});
   if(third.rows?.some(r=>r.stat==='threes'))result={...third,partial:false,warning:`The free sources had no 3-pointer values for this player; this history comes from your balldontlie key.${result.warning?` (${result.warning})`:''}`};}
  catch(thirdError){result={...result,warning:`${result.warning||''} 3-pointers missing; balldontlie also failed (${thirdError.message}).`.trim()};}
 }
 if(result.partial){
  try{const secondary=await espnFallback({sport,id,name,team,refresh,fetchImpl,now}),comparison=richerHistory(result,secondary,{sport,id,name,team,now});
   if(comparison.replace)result={...secondary,rows:comparison.rows,providerIds:{espn:String(id)},source:`ESPN ${sport} complete historical game logs (coverage recovery, unofficial)`,partial:false,warning:'The dedicated source was partial; a complete comparable ESPN history was selected as one source.',sourceSelection:comparison.sourceSelection};
   else result={...result,sourceSelection:comparison.sourceSelection};
  }catch{result={...result,sourceSelection:{selected:'primary',reason:'Supplementary history was unavailable; original partial coverage remains labeled.',method:'One provider history; no invented or stitched observations.'}};}
 }
 const rows=uniqueRows(result.rows||[]);if(!rows.length)throw Error('No completed, dated games returned; no simulated values substituted.');
 const value={sport,playerId:String(id),player:name.trim(),team,providerIds:result.providerIds||{espn:String(id)},rows,games:gameCount(rows),seasons:result.seasons||[],source:result.source,partial:!!result.partial,warning:result.warning||'',sourceSelection:result.sourceSelection||null,cached:false,stale:false,retrievedAt:result.retrievedAt||new Date().toISOString()};
 cache.set(key,{value,expires:Math.min(Date.now()+TTL,Date.parse(value.retrievedAt)+TTL),savedAt:Date.now()});if(cache.size>100)cache.delete(cache.keys().next().value);
 if(diskEligible)await writeDisk(key,value);
 return value;
}
export function resetAutoLogCache(){cache.clear();nflverseCache=null;nflversePending=null;}
export {seasons,csvRows,nba as nbaStatsLogs};
