/**
 * "Why are this player's 3-pointers missing?" Tests each real source on its own and reports what it returned.
 * Nothing here substitutes or estimates data: every line of the report is something a source actually sent (or did not).
 */
import {parseNbaGamelog} from './game-logs.mjs';
import {parseLeagueGamelog} from './multi-game-logs.mjs';
import {nbaStatsLogs} from './auto-provider-logs.mjs';

const clean=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const THREE_COLUMNS=new Set(['3pt','3pm','fg3m','fg3','threepointfieldgoalsmade','threepointfieldgoalsmadethreepointfieldgoalsattempted','threepointersmade','threes']);
const gamesWith=(rows,stat)=>new Set(rows.filter(r=>r.stat===stat).map(r=>r.gameId||`${r.date}:${r.opponent}`)).size;
const allGames=rows=>new Set(rows.map(r=>r.gameId||`${r.date}:${r.opponent}`)).size;

/** Which column of an ESPN gamelog payload holds made threes, and what its first cells look like. */
export function inspectEspnColumns(payload){
  const sets={};for(const key of ['labels','names','displayNames','statNames'])if(Array.isArray(payload?.[key]))sets[key]=payload[key].map(x=>typeof x==='object'?(x?.abbreviation||x?.name||x?.displayName):x);
  let columns=sets.labels||sets.names||sets.statNames||sets.displayNames||[];
  // Some responses carry the column list inside each category instead of at the top level.
  const perCategory=(payload?.seasonTypes||[]).flatMap(t=>t.categories||[]).find(c=>Array.isArray(c.labels)||Array.isArray(c.names));
  if(!columns.length&&perCategory)columns=(perCategory.labels||perCategory.names).map(x=>typeof x==='object'?(x?.abbreviation||x?.name||x?.displayName):x);
  const index=columns.findIndex(c=>THREE_COLUMNS.has(clean(c)));
  const samples=[];
  for(const type of payload?.seasonTypes||[])for(const category of type.categories||[])for(const game of category.events||[]){
    if(Array.isArray(game.stats)&&index>=0&&samples.length<3)samples.push(String(game.stats[index]));
  }
  return {columnSets:Object.keys(sets),columns,threesIndex:index,threesColumn:index>=0?columns[index]:null,samples,topLevelKeys:Object.keys(payload||{}).slice(0,20)};
}

export async function diagnoseThrees({id,name,team='',fetchImpl=fetch,now=new Date()}={}){
  const checks=[];
  const year=now.getUTCFullYear(),season=now.getUTCMonth()>=8?year+1:year;
  // 1. ESPN athlete gamelog (the main source for rosters and logs)
  const espn={source:'ESPN athlete game log',status:'problem',headline:'',details:[]};checks.push(espn);
  try{
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
    let response;try{response=await fetchImpl(`https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/${encodeURIComponent(id)}/gamelog?season=${season}`,{signal:ctrl.signal,headers:{Accept:'application/json'}});}finally{clearTimeout(timer);}
    if(!response.ok){espn.status='unreachable';espn.headline=`ESPN answered HTTP ${response.status}.`;}
    else{
      const payload=await response.json(),info=inspectEspnColumns(payload);
      espn.details.push(`Columns ESPN sent: ${info.columns.join(', ')||'none'}.`);
      if(info.threesIndex<0){espn.headline='ESPN sent no 3-pointer column.';espn.details.push(`Top-level fields: ${info.topLevelKeys.join(', ')}.`);}
      else{
        espn.details.push(`3-pointers are in the "${info.threesColumn}" column; first cells: ${info.samples.join(', ')||'none'}.`);
        let rows=[];const errors=[];
        for(const [label,parse] of [['game-log parser',()=>parseNbaGamelog(payload,{playerId:id,name,team,season})],['league parser',()=>parseLeagueGamelog(payload,{sport:'NBA',playerId:id,name,team,season,now})]]){
          try{const r=parse();espn.details.push(`${label}: ${allGames(r)} games, ${gamesWith(r,'threes')} with 3-pointers.`);if(r.length>rows.length)rows=r;}
          catch(error){errors.push(`${label}: ${error.message}`);}
        }
        for(const e of errors)espn.details.push(`Parse error \u2013 ${e}`);
        const total=allGames(rows),threes=gamesWith(rows,'threes');
        if(threes>0){espn.status='ok';espn.headline=`ESPN has 3-pointers for ${threes} of ${total} games this season.`;}
        else espn.headline=total?`ESPN returned ${total} games but none could be read as 3-pointers.`:'ESPN returned no games for this season (the player may not have played yet).';
      }
    }
  }catch(error){espn.status='unreachable';espn.headline=`Could not reach ESPN: ${error.name==='AbortError'?'timed out':error.message}.`;}

  // 2. NBA Stats (the preferred source for NBA logs)
  const nba={source:'NBA Stats game log',status:'problem',headline:'',details:[]};checks.push(nba);
  try{
    const result=await nbaStatsLogs({name,id,team,now,fetchImpl});
    const total=allGames(result.rows),threes=gamesWith(result.rows,'threes');
    nba.details.push(`Seasons read: ${(result.seasons||[]).join(', ')||'none'}.`);
    if(threes>0){nba.status='ok';nba.headline=`NBA Stats has 3-pointers for ${threes} of ${total} games.`;}
    else nba.headline=`NBA Stats returned ${total} games but no 3-pointer values.`;
  }catch(error){nba.status=/HTTP|abort|timed|fetch|network|ECONN|ENOTFOUND|EAI_AGAIN|refused|reset|socket|unavailable/i.test(error.message)?'unreachable':'problem';nba.headline=`NBA Stats failed: ${error.name==='AbortError'?'timed out':error.message}`;}

  const working=checks.filter(c=>c.status==='ok');
  const verdict=working.length?`${working.map(c=>c.source).join(' and ')} can supply this player's 3-pointers.${working.length<checks.length?' The other source failed, so the site relies on the one that works.':''}`
    :checks.every(c=>c.status==='unreachable')?'No source could be reached from this computer. Check your internet connection or firewall; the sources are ESPN and NBA Stats.'
    :'Neither source returned readable 3-pointer data for this player. The details show what each one sent or why it failed. Nothing was estimated.';
  return {player:name,id:String(id),season,checks,verdict,checkedAt:new Date().toISOString()};
}
