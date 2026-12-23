import {madeAttempts,recordedOpportunity,recordedTotalBases} from './recorded-opportunity.mjs';
/** League-aware, best-effort reader for ESPN's UNOFFICIAL public athlete gamelogs.
 * Treat missing/ambiguous values as unknown. Never coerce DNP or absent stats to 0.
 * ESPN may rename category labels/endpoints: a live failure must not become simulated data.
 */
const PATH={NBA:'basketball/nba',NFL:'football/nfl',MLB:'baseball/mlb',NHL:'hockey/nhl'};
const cache=new Map(),TTL=5*60*1000;
const clean=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const isPitching=x=>/pitch/i.test(x);
const isReceiving=x=>/receiv/i.test(x);
const isRushing=x=>/rush/i.test(x);
const isPassing=x=>/pass/i.test(x);
const isBatting=x=>/bat|hitt|offense/i.test(x);
const isGoalie=x=>/goalkeep|goali|goalten/i.test(x);
const direct={
 NBA:{pts:'points',reb:'rebounds',ast:'assists',fg3m:'threes','3pt':'threes','3pm':'threes',fg3:'threes',threepointfieldgoalsmade:'threes',threepointfieldgoalsmadethreepointfieldgoalsattempted:'threes','3ptm':'threes',threepointersmade:'threes',threes:'threes',stl:'steals',blk:'blocks',to:'turnovers',tov:'turnovers',min:'minutes'},
 NFL:{passingyards:'pass_yds',rushingyards:'rush_yds',receivingyards:'rec_yds',passingtouchdowns:'pass_tds',receptions:'receptions',rec:'receptions'},
 MLB:{totalbases:'total_bases',tb:'total_bases',rbi:'rbis',rbis:'rbis'},
 NHL:{sog:'shots_on_goal',shotsongoal:'shots_on_goal',shots:'shots_on_goal',g:'goals',a:'assists',sv:'saves',saves:'saves',goals:'goals',assists:'assists'}
};
function statFor(sport,label,category=''){
 const k=clean(label),c=clean(category);
 if(sport==='NBA')return direct.NBA[k]||({points:'points',rebounds:'rebounds',assists:'assists',threepointersmade:'threes',turnovers:'turnovers'}[k])||null;
 if(sport==='NFL'){
  if(direct.NFL[k])return direct.NFL[k];
  if(['yds','yards','yd'].includes(k))return isPassing(c)?'pass_yds':isRushing(c)?'rush_yds':isReceiving(c)?'rec_yds':null;
  if(['td','tds','touchdowns'].includes(k))return isPassing(c)?'pass_tds':null;
  if(['recs','receptions'].includes(k))return 'receptions';
 }
 if(sport==='MLB'){
  if(direct.MLB[k])return direct.MLB[k];
  if(['h','hits'].includes(k))return isPitching(c)?null:isBatting(c)?'hits':null;
  if(['ip','inningspitched','outs'].includes(k))return isPitching(c)?'pitcher_outs':null;
  if(['so','k','ks','strikeouts'].includes(k))return isPitching(c)?'strikeouts':null;
  if(['tb'].includes(k))return isPitching(c)?null:'total_bases';
 }
 if(sport==='NHL'){
  if(k==='pts'||k==='points')return 'points';
  if(['sv','saves','save'].includes(k))return 'saves';
  if(['sa','shotsagainst'].includes(k))return null;
  if(['g','goals','a','assists'].includes(k))return direct.NHL[k];
  if(['sog','shotsongoal','shots'].includes(k))return isGoalie(c)?null:'shots_on_goal';
 }
 return null;
}
function number(raw,sport,stat,label=''){
 if(stat==='pitcher_outs'&&['ip','inningspitched'].includes(clean(label))){const m=/^(\d{1,2})(?:\.([012]))?$/.exec(String(raw??''));return m?Number(m[1])*3+Number(m[2]||0):null;}
 if(raw===null||raw===undefined||typeof raw==='object')return null;
 const txt=String(raw).trim();
 if(!txt||/^(dnp|did not play|inactive|out|--|n\/a|-)$/i.test(txt))return null;
 if(stat==='threes'&&/[-/]/.test(txt))return madeAttempts(txt)?.made??null;
 if(/^\d+-\d+$/.test(txt))return null; // Composites like completions/attempts are NOT stat values
 const n=Number(txt);return Number.isFinite(n)&&n>=(stat.endsWith('_yds')?-100:0)&&n<20000?n:null;
}
const records=v=>Array.isArray(v)?v:v&&typeof v==='object'?Object.entries(v).map(([id,entry])=>({...entry,eventId:entry?.eventId||entry?.id||id})):[];
export function parseLeagueGamelog(payload,{sport,playerId,name,team='',season,now=new Date()}={}){
 if(!PATH[sport]||!payload||typeof payload!=='object')throw Error('Unrecognized league game-log response.');
 if(payload.athlete?.id&&String(payload.athlete.id)!==String(playerId))throw Error(`${sport} game-log athlete ID did not match the selected roster player.`);
 if(payload.season?.year&&Number(payload.season.year)!==Number(season))throw Error(`${sport} game-log season did not match the requested season.`);
 const events=new Map(records(payload.events||payload.games||payload.gameLog).map(x=>[String(x.eventId||x.id),x]));
 const fallbackLabels=payload.labels||payload.statNames||[];
 const rows=new Map(),conflictingGames=new Set();const cutoff=now.toISOString().slice(0,10);
 for(const type of payload.seasonTypes||[]){
  const t=String(type.displayName||type.name||'');
  if((type.id&&String(type.id)!=='2')||(!type.id&&/postseason|playoffs|preseason/i.test(t)))continue;
  for(const cat of type.categories||[]){
   const category=String(cat.displayName||cat.name||cat.type||'');
   const labels=cat.labels||cat.statNames||fallbackLabels;
   for(const game of records(cat.events||cat.games)){
    const id=String(game.eventId||game.id||'');const meta=events.get(id)||game;
    const date=String(meta.gameDate||meta.eventDate||meta.date||game.gameDate||game.date||'').slice(0,10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>cutoff)continue;
    if(meta?.completed===false||meta?.status?.type?.completed===false)continue;
    if((meta.didNotPlay===true||game.didNotPlay===true||/dnp|inactive|cancel|postpon|suspend|abandon/i.test(String(meta.status?.type?.name||meta.status?.type?.description||''))))continue;
    const opp=meta.opponent||game.opponent||{};
    const opponent=String(opp.abbreviation||opp.displayName||meta.opponentAbbreviation||game.opponentAbbreviation||'—');
    const ha=String(meta.atVs||meta.homeAway||meta.home_away||game.homeAway||'').toLowerCase();
    const home=['vs','home','h'].includes(ha)?true:['@','away','road','a'].includes(ha)?false:null;
    const stats=Array.isArray(game.stats)?game.stats:Array.isArray(game.values)?game.values:[];
    const fieldValues=Array.isArray(labels)?labels.map((l,i)=>[typeof l==='object'?(l.abbreviation||l.name||l.displayName):l,stats[i]]):[];
    if(game.stats&&!Array.isArray(game.stats))fieldValues.push(...Object.entries(game.stats));
    const minutePair=fieldValues.find(([k])=>['min','minutes','toi','timeonice'].includes(clean(k))),rawMinutes=minutePair?.[1],clock=/^(\d{1,3}):(\d{2})$/.exec(String(rawMinutes??'')),minutes=clock&&Number(clock[2])<60?Number(clock[1])+Number(clock[2])/60:rawMinutes!==undefined&&Number.isFinite(Number(rawMinutes))&&Number(rawMinutes)>=0?Number(rawMinutes):null;if(minutes===0)continue;const opportunity=recordedOpportunity(sport,category,fieldValues);
    let derivedBases=false;if(sport==='MLB'&&isBatting(category)&&!fieldValues.some(([label,raw])=>statFor(sport,label,category)==='total_bases'&&number(raw,sport,'total_bases')!==null)){const fields=Object.fromEntries(fieldValues.map(([k,v])=>[clean(k),v])),value=recordedTotalBases({hits:fields.h??fields.hits,doubles:fields['2b']??fields.doubles,triples:fields['3b']??fields.triples,homeRuns:fields.hr??fields.homeruns});if(value!==null){fieldValues.push(['TB',value]);derivedBases=true;}}
    const perGame=new Set();
    for(const [label,raw] of fieldValues){
     const stat=statFor(sport,label,category);if(!stat||stat==='minutes'||perGame.has(stat))continue;
     const value=number(raw,sport,stat,label);if(value===null)continue;
     perGame.add(stat);
     const dedupKey=`${id||date+opponent}:${stat}`;
     // MLB has batting & pitching groups; only supported metrics are disjoint across those groups.
     if(rows.has(dedupKey)){if(rows.get(dedupKey).value!==value)conflictingGames.add(id);continue;}
     rows.set(dedupKey,{sport,type:'player',name,playerId:String(playerId),team,opponent,date,gameId:id,stat,value,home,season,...derivedBases&&stat==='total_bases'?{derivedFrom:['hits','doubles','triples','home runs']}:{},appearanceRole:sport==='MLB'?(isPitching(category)?'pitching':isBatting(category)?'hitting':null):sport==='NHL'?(isGoalie(category)?'goalie':'skater'):null,minutes,opportunity,...({final:meta.completed===true||meta.status?.type?.completed===true||['W','L',...sport==='NFL'?['T']:[]].includes(meta.gameResult),gameTeam:meta.team?.abbreviation||null}),source:'ESPN public athlete gamelog (unofficial)'});
    }
   }
  }
 }
 return [...rows.values()].filter(row=>!conflictingGames.has(row.gameId)).sort((a,b)=>b.date.localeCompare(a.date));
}
function seasonsFor(sport,now){const y=now.getUTCFullYear(),month=now.getUTCMonth();const latest=['NBA','NHL'].includes(sport)?(month>=8?y+1:y):sport==='NFL'?(month>=7?y:y-1):y;return [latest,latest-1];}
export async function getPlayerGameLogs({sport,id,name,team='',refresh=false,fetchImpl=fetch,now=new Date()}={}){
 if(!PATH[sport])throw Object.assign(Error('Unsupported sport.'),{status:400});
 if(!/^\d{1,20}$/.test(String(id||''))||typeof name!=='string'||!name.trim())throw Object.assign(Error('Select a named athlete from a loaded team roster.'),{status:400});
 const cacheKey=JSON.stringify([sport,id,name.trim(),team,seasonsFor(sport,now)]),old=cache.get(cacheKey);
 if(!refresh&&old&&Date.now()<old.expires)return {...old.value,cached:true};
 const seasons=seasonsFor(sport,now),outcomes=await Promise.allSettled(seasons.map(async season=>{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
  try{
   const url=`https://site.web.api.espn.com/apis/common/v3/sports/${PATH[sport]}/athletes/${encodeURIComponent(id)}/gamelog?season=${season}`;
   const response=await fetchImpl(url,{signal:controller.signal,headers:{Accept:'application/json'}});
   if(!response.ok)throw Error(`ESPN returned HTTP ${response.status} for ${sport} ${season}`);
   return parseLeagueGamelog(await response.json(),{sport,playerId:id,name:name.trim(),team,season,now});
  }finally{clearTimeout(timer);}
 }));
 const fulfilled=outcomes.filter(x=>x.status==='fulfilled');
 if(!fulfilled.length)throw Error(outcomes[0]?.reason?.message||'Gamelog service unavailable.');
 const combined=new Map();for(const outcome of fulfilled)for(const row of outcome.value){const key=`${row.gameId||row.date+row.opponent}:${row.stat}`;if(!combined.has(key))combined.set(key,row);}
 const rows=[...combined.values()].sort((a,b)=>b.date.localeCompare(a.date));
 const games=new Set(rows.map(r=>r.gameId||`${r.date}:${r.opponent}`)).size;
 const partial=fulfilled.length<seasons.length;
 const value={sport,playerId:String(id),player:name.trim(),rows,games,seasons,source:`ESPN ${sport} athlete gamelogs (unofficial, key-free)`,retrievedAt:new Date().toISOString(),partial,warning:partial?'One season was unavailable; coverage may be incomplete.':'',cached:false};
 cache.set(cacheKey,{value,expires:Date.now()+TTL});if(cache.size>160)cache.delete(cache.keys().next().value);
 return value;
}
export function clearMultiLogsCache(){cache.clear();}
export {statFor,seasonsFor};
