/** PogePicks NBA v1: identities and descriptive summaries of recorded games. */
import {TEAMS,normalizeTeamName} from '../public/teams.mjs';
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
export function playerRecords(rows){
 const records=new Map();
 for(const row of rows){
  const namespace=/^NBA Stats/.test(row.source||'')?'nba-stats':'espn',id=`${namespace}:game:${row.gameId}`;
  if(!records.has(id))records.set(id,{id,providerGameId:row.gameId,provider:namespace,date:row.date,opponentId:teamCode(row.opponent)?`nba:${teamCode(row.opponent)}`:null,home:row.home??null,rosterTeamContext:`nba:${row.team}`,teamId:row.gameTeam?`nba:${row.gameTeam}`:null,stats:{}});
  records.get(id).stats[row.stat]=row.value;
 }
 return [...records.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}
export function formSummary(records,{stat='points',line=null,window=10,opponent=null,location='all'}={}){
 if(!NBA_STATS.includes(stat))bad('Unsupported NBA stat.');
 if(!['5','10','20','all'].includes(String(window)))bad('Choose a 5, 10, 20 or all-game window.');
 if(!['all','home','away'].includes(location))bad('Choose all, home or away.');
 const hasLine=line!==null&&line!=='';
 if(hasLine&&(!Number.isFinite(Number(line))||Number(line)<0||Number(line)>1000))bad('Use a nonnegative numeric comparison line.');
 const opponentId=opponent?nbaTeam(opponent).id:null;
 const filtered=records.filter(r=>Number.isFinite(r.stats[stat])&&(!opponentId||r.opponentId===opponentId)&&(location==='all'||r.home===(location==='home')));
 const sample=window==='all'?filtered:filtered.slice(0,Number(window)),values=sample.map(r=>r.stats[stat]);
 const sorted=[...values].sort((a,b)=>a-b),count=values.length;
 const over=hasLine?values.filter(v=>v>Number(line)).length:null,under=hasLine?values.filter(v=>v<Number(line)).length:null,pushes=hasLine?count-over-under:null,decided=hasLine?over+under:null;
 return {stat,window,location,opponentId,line:hasLine?Number(line):null,sample:count,available:filtered.length,
  average:count?values.reduce((a,b)=>a+b,0)/count:null,median:count?(sorted[Math.floor((count-1)/2)]+sorted[Math.floor(count/2)])/2:null,
  over,under,pushes,decided,overRate:decided?over/decided:null,underRate:decided?under/decided:null,
  records:sample,limitedSample:count<10,interpretation:'Historical fixed-line comparison; no forecast probability or historical sportsbook line is implied.'};
}
