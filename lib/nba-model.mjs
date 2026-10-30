import {mergeRecordedOpportunity} from './recorded-opportunity.mjs';
/** PogePicks NBA v1: identities and descriptive summaries of recorded games. */
import {TEAMS,normalizeTeamName} from '../public/teams.mjs';
import {createHash} from 'node:crypto';
import {withDataReliability} from './data-reliability.mjs';
export const NBA_API_VERSION='1';
export const NBA_STATS=['points','rebounds','assists','threes','steals','blocks','turnovers'];
export const bad=(message,status=400,code='INVALID_REQUEST')=>{throw Object.assign(Error(message),{status,code});};
export function nbaTeam(value){
 const code=String(value||'').replace(/^nba:/,'').toUpperCase();
 const team=TEAMS.NBA.find(t=>t.code===code);if(!team)bad('Choose one of the 30 NBA teams.');
 return {...team,id:`nba:${team.code}`};
}
export function teamCode(value){
 const normalized=normalizeTeamName(value),alias={losangelesclippers:'laclippers',ny:'NYK',gs:'GSW',no:'NOP',sa:'SAS',utah:'UTA',wsh:'WAS'};
 const found=TEAMS.NBA.find(t=>t.code===String(value||'').toUpperCase()||normalizeTeamName(t.name)===(alias[normalized]||normalized));
 return found?.code||alias[normalized]||null;
}
export function playerId(value){const match=/^espn:(\d{1,20})$/.exec(String(value));if(!match)bad('Use the ESPN-namespaced player ID from an NBA roster, such as espn:123456.');return match[1];}
export function seasonCount(value=2){if(![2,3,5].includes(Number(value)))bad('Choose 2, 3 or 5 seasons.');return Number(value);}
export function calendarDay(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(String(value)))return false;const date=new Date(value+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;}
export function gameProvider(source){return /NBA Stats/i.test(source||'')?'nba-stats':/ESPN/i.test(source||'')?'espn':/Realtime Sports/i.test(source||'')?'realtime-sports':'source-'+createHash('sha256').update(String(source||'unknown')).digest('hex').slice(0,10);}
export function normalizedRoster(value,team){
 if(value?.sport!=='NBA'||value.code!==team.code||!Array.isArray(value.players)||value.players.length>100)bad('NBA roster identity or shape is invalid.',502,'INVALID_SOURCE_DATA');
 const players=new Map(),conflicts=new Set();
 for(const raw of value.players){const id=String(raw?.id||''),name=String(raw?.name||'').trim();if(!/^\d{1,20}$/.test(id)||!name||name.length>120)continue;if(players.has(id)&&players.get(id).name!==name)conflicts.add(id);players.set(id,{id,name,position:String(raw.position||'').slice(0,24),nbaApiId:`espn:${id}`,providerIds:{espn:id}});}
 for(const id of conflicts)players.delete(id);if(!players.size)bad('No unambiguous players were returned for this NBA roster.',502,'INVALID_SOURCE_DATA');
 return {...value,players:[...players.values()].sort((a,b)=>a.name.localeCompare(b.name)),teamId:team.id};
}
export function normalizedPlayer(value,identity,{now=new Date()}={}){
 if(value?.sport!=='NBA'||String(value.playerId)!==String(identity.id)||!Array.isArray(value.rows)||value.rows.length>20000)bad('NBA player response does not match the requested identity.',502,'INVALID_SOURCE_DATA');
 const groups=new Map(),conflicts=new Set(),prepared=[];let rejected=0;
 for(const raw of value.rows){
  if(!raw||!calendarDay(raw.date)||!/^[-a-zA-Z0-9_]{1,100}$/.test(String(raw.gameId||''))||!teamCode(raw.opponent)||raw.didNotPlay===true||/dnp|inactive|cancel|postpon|suspend|abandon/i.test(String(raw.status||''))||!['number','string'].includes(typeof raw.value)||String(raw.value).trim()===''||!Number.isInteger(Number(raw.value))||Number(raw.value)<0||Number(raw.value)>999){rejected++;continue;}
  const row={...raw,opponent:teamCode(raw.opponent),gameTeam:raw.gameTeam?teamCode(raw.gameTeam):null},key=gameProvider(row.source)+':'+row.gameId;
  const metadata=JSON.stringify([row.date,row.opponent,row.home??null,row.gameTeam]);
  if(!groups.has(key))groups.set(key,{metadata,stats:new Map()});const group=groups.get(key);
  if(group.metadata!==metadata||group.stats.has(row.stat)&&group.stats.get(row.stat)!==Number(row.value))conflicts.add(key);
  group.stats.set(row.stat,Number(row.value));prepared.push(row);
 }
 const rows=prepared.filter(r=>!conflicts.has(gameProvider(r.source)+':'+r.gameId));
 if(new Set(rows.map(r=>gameProvider(r.source))).size>1)bad('Mixed provider game identifiers require reconciliation before player research.',502,'INVALID_SOURCE_DATA');
 const result=withDataReliability({...value,rows},identity,{now});
 return {...result,integrity:{rejectedRows:rejected+(value.integrity?.rejectedRows||0),conflictingGames:conflicts.size+(value.integrity?.conflictingGames||0),upstreamRejectedRows:value.integrity?.upstreamRejectedRows??value.health?.rejectedRows??0},partial:!!value.partial||conflicts.size>0||rejected>0,warning:[value.warning,conflicts.size?'Conflicting player games were excluded.':null,rejected?'Invalid game rows were excluded.':null].filter(Boolean).join(' ')};
}
export function normalizedTeamGames(value,team,{now=Date.now()}={}){
 if(value?.sport!=='NBA'||value.team!==team.code||!Array.isArray(value.games)||value.games.length>1500)bad('NBA team response does not match the requested identity.',502,'INVALID_SOURCE_DATA');
 const games=new Map(),conflicts=new Set();let rejected=0;
 for(const raw of value.games){
  const opponent=teamCode(raw?.opponent),time=Date.parse(raw?.startsAt||'');
  if(!raw||raw.sport!=='NBA'||raw.team!==team.code||!opponent||opponent===team.code||!/^[-a-zA-Z0-9_]{1,100}$/.test(String(raw.id))||!calendarDay(raw.date)||!Number.isFinite(time)||time>now||new Date(time).toISOString().slice(0,10)!==raw.date||![2,3].includes(raw.seasonType)||!Number.isInteger(raw.season)||typeof raw.home!=='boolean'&&raw.home!==null||![raw.scoreFor,raw.scoreAgainst].every(n=>Number.isInteger(n)&&n>=0&&n<1000)||raw.scoreFor===raw.scoreAgainst){rejected++;continue;}
  const g={...raw,opponent,total:raw.scoreFor+raw.scoreAgainst,result:raw.scoreFor>raw.scoreAgainst?'W':'L',nbaApiId:`espn:game:${raw.id}`,teamId:team.id,opponentId:`nba:${opponent}`};
  if(games.has(g.id)&&JSON.stringify([g.date,g.opponent,g.home,g.scoreFor,g.scoreAgainst])!==JSON.stringify([games.get(g.id).date,games.get(g.id).opponent,games.get(g.id).home,games.get(g.id).scoreFor,games.get(g.id).scoreAgainst]))conflicts.add(g.id);
  games.set(g.id,g);
 }
 for(const id of conflicts)games.delete(id);
 if(value.games.length&&!games.size)bad('No consistent completed NBA scores were returned.',502,'INVALID_SOURCE_DATA');
 return {...value,teamId:team.id,games:[...games.values()].sort((a,b)=>b.startsAt.localeCompare(a.startsAt)||a.id.localeCompare(b.id)),partial:!!value.partial||rejected>0||conflicts.size>0,integrity:{rejectedGames:rejected+(value.integrity?.rejectedGames||0),conflictingGames:conflicts.size+(value.integrity?.conflictingGames||0)}};
}
export function normalizedSchedule(value,{now=Date.now(),days=14}={}){
 if(value?.sport!=='NBA'||!Array.isArray(value.events)||value.events.length>500)bad('NBA schedule response has an invalid shape.',502,'INVALID_SOURCE_DATA');
 const events=[],seen=new Set();let rejected=0;
 for(const raw of value.events){const home=teamCode(raw?.homeTeam),away=teamCode(raw?.awayTeam),time=Date.parse(raw?.startsAt||'');
  if(!home||!away||home===away||!Number.isFinite(time)){rejected++;continue;}
  if(time<=now||time>now+days*86400000)continue;
  const key=[home,away,new Date(time).toISOString()].join(':');if(seen.has(key))continue;seen.add(key);
  events.push({...raw,homeTeamId:`nba:${home}`,awayTeamId:`nba:${away}`,providerGameId:null,scheduleKey:createHash('sha256').update(key).digest('hex').slice(0,24)});
 }
 return {...value,events:events.sort((a,b)=>a.startsAt.localeCompare(b.startsAt)),partial:!!value.partial||rejected>0};
}
/** Retain only failed/unfetched history windows; a successful empty window can remove old games. */
export function retainedHistory(fresh,previous,key){
 if(!fresh.partial||!previous||!key.startsWith('player:')&&!key.startsWith('team:'))return fresh;
 const player=key.startsWith('player:'),items=player?'rows':'games';if(!Array.isArray(previous[items]))return fresh;
 if(player&&gameProvider(fresh.rows[0]?.source)!==gameProvider(previous.rows[0]?.source))return fresh;
 const signature=r=>player?`${gameProvider(r.source)}:${r.gameId}:${r.stat}`:String(r.id),known=new Set(fresh[items].map(signature));
 const checked=new Set(player?(fresh.seasons||[]).map(String):(fresh.checked||[]).map(r=>`${r.season}:${r.seasonType}`));
 const older=previous[items].filter(r=>!known.has(signature(r))&&!checked.has(player?String(r.season):`${r.season}:${r.seasonType}`)).map(r=>({...r,retainedFromPreviousSnapshot:true,sourceFetchedAt:r.sourceFetchedAt||previous.retrievedAt||previous.fetchedAt||null}));
 if(!older.length)return fresh;
 return {...fresh,[items]:[...fresh[items],...older],containsRetainedHistory:true,warning:[fresh.warning,'Unfetched history windows retain older observations with their original source times.'].filter(Boolean).join(' ')};
}
export function snapshotChanges(previous,current,key){
 if(!previous)return {added:key.startsWith('player:')?current.gameRecords?.length||0:key.startsWith('team:')?current.games?.length||0:0,changed:0,removed:0};
 const items=value=>key.startsWith('player:')?value.gameRecords||[]:key.startsWith('team:')?value.games||[]:[];
 const signature=item=>JSON.stringify(key.startsWith('player:')?[item.date,item.opponentId,item.home,item.teamId,item.stats]:[item.date,item.opponent,item.scoreFor,item.scoreAgainst,item.home]);
 const a=new Map(items(previous).map(g=>[g.id,signature(g)])),b=new Map(items(current).map(g=>[g.id,signature(g)]));
 return {added:[...b].filter(([id])=>!a.has(id)).length,changed:[...b].filter(([id,value])=>a.has(id)&&a.get(id)!==value).length,removed:[...a.keys()].filter(id=>!b.has(id)).length};
}
export function playerRecords(rows){
 const records=new Map();
 for(const row of rows){
  const namespace=gameProvider(row.source),id=`${namespace}:game:${row.gameId}`;
  if(!records.has(id))records.set(id,{id,providerGameId:row.gameId,provider:namespace,date:row.date,opponentId:teamCode(row.opponent)?`nba:${teamCode(row.opponent)}`:null,home:row.home??null,rosterTeamContext:`nba:${row.team}`,teamId:row.gameTeam?`nba:${row.gameTeam}`:null,minutes:row.minutes??null,opportunity:{},retainedFromPreviousSnapshot:row.retainedFromPreviousSnapshot===true,sourceFetchedAt:row.sourceFetchedAt||null,stats:{}});
  mergeRecordedOpportunity(records.get(id),row.opportunity);records.get(id).stats[row.stat]=row.value;
 }
 return [...records.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}
export function formOptions({stat='points',line=null,window=10,opponent=null,location='all'}={}){
 if(!NBA_STATS.includes(stat))bad('Unsupported NBA stat.');
 if(!['5','10','20','all'].includes(String(window)))bad('Choose a 5, 10, 20 or all-game window.');
 if(!['all','home','away'].includes(location))bad('Choose all, home or away.');
 const hasLine=line!==null&&line!=='';
 if(hasLine&&(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(String(line))||!Number.isFinite(Number(line))||Number(line)<0||Number(line)>1000))bad('Use a nonnegative numeric comparison line.');
 const opponentId=opponent?nbaTeam(opponent).id:null;
 return {stat,line:hasLine?Number(line):null,window:String(window),opponentId,location};
}
export function formSummary(records,options={}){
 const {stat,line,window,opponentId,location}=formOptions(options),hasLine=line!==null;
 const filtered=records.filter(r=>Number.isFinite(r.stats[stat])&&(!opponentId||r.opponentId===opponentId)&&(location==='all'||r.home===(location==='home')));
 const sample=window==='all'?filtered:filtered.slice(0,Number(window)),values=sample.map(r=>r.stats[stat]);
 const sorted=[...values].sort((a,b)=>a-b),count=values.length;
 const over=hasLine?values.filter(v=>v>Number(line)).length:null,under=hasLine?values.filter(v=>v<Number(line)).length:null,pushes=hasLine?count-over-under:null,decided=hasLine?over+under:null;
 return {stat,window,location,opponentId,line:hasLine?Number(line):null,sample:count,available:filtered.length,
  average:count?values.reduce((a,b)=>a+b,0)/count:null,median:count?(sorted[Math.floor((count-1)/2)]+sorted[Math.floor(count/2)])/2:null,
  over,under,pushes,decided,overRate:decided?over/decided:null,underRate:decided?under/decided:null,
  records:sample,limitedSample:count<10,interpretation:'Historical fixed-line comparison; no forecast probability or historical sportsbook line is implied.'};
}
