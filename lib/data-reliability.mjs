/** PogePicks: descriptive data integrity report, NOT a prediction confidence grade. */
const SUPPORTED={
 NBA:['points','rebounds','assists','threes','steals','blocks','turnovers'],
 NFL:['pass_yds','pass_tds','rush_yds','rec_yds','receptions'],
 MLB:['hits','total_bases','rbis','strikeouts','pitcher_outs'],
 NHL:['shots_on_goal','goals','assists','points','saves']
};
const norm=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const validDay=s=>{if(!/^\d{4}-\d\d-\d\d$/.test(s||''))return false;const d=new Date(`${s}T00:00:00Z`);return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s;};
export function auditPlayerLogs(result,{sport,id,name,team,now=new Date()}={}){
 if(!SUPPORTED[sport])throw Error('Unsupported sport for data audit.');
 const all=Array.isArray(result?.rows)?result.rows:[];
 const today=now.toISOString().slice(0,10),stats=new Set(SUPPORTED[sport]);
 const keys=new Map(),conflicts=new Set(),rows=[],issues={invalidDate:0,unverifiedSameDay:0,invalidValue:0,identityMismatch:0,unknownStat:0,duplicate:0};
 for(const row of all){
  if(!row||row.sport!==sport||row.type!=='player'||String(row.playerId)!==String(id)||norm(row.name)!==norm(name)||String(row.team||'').toUpperCase()!==String(team).toUpperCase()){issues.identityMismatch++;continue;}
  if(!validDay(row.date)||row.date>today){issues.invalidDate++;continue;}
  // Many public logs do not include a final-status flag; current-day stats cannot be assumed completed.
  if(row.date===today&&row.final!==true&&!['final','completed','closed'].includes(String(row.status||'').toLowerCase())){issues.unverifiedSameDay++;continue;}
  if(!stats.has(row.stat)){issues.unknownStat++;continue;}
  if(row.value===null||row.value===undefined||row.value===''||!Number.isFinite(Number(row.value))||Number(row.value)<(sport==='NFL'&&row.stat.endsWith('_yds')?-100:0)){issues.invalidValue++;continue;}
  const game=String(row.gameId||`${row.date}:${row.opponent||''}`),key=`${game}:${row.stat}`;
  if(keys.has(key)){issues.duplicate++;const previous=keys.get(key);if(Number(previous.value)!==Number(row.value)||previous.date!==row.date||previous.opponent!==row.opponent||previous.home!==row.home)conflicts.add(game);continue;}keys.set(key,row);
  rows.push({...row,gameId:game,value:Number(row.value)});
 }
 for(let i=rows.length-1;i>=0;i--)if(conflicts.has(rows[i].gameId))rows.splice(i,1);issues.conflictingGames=conflicts.size;
 rows.sort((a,b)=>b.date.localeCompare(a.date));
 const games=new Set(rows.map(r=>r.gameId)),observed=Object.fromEntries([...stats].map(stat=>[stat,0]));
 for(const row of rows)observed[row.stat]++;
 const coverage=Object.entries(observed).filter(([,count])=>count>0).map(([stat,count])=>({stat,games:count,totalGames:games.size,percent:games.size?Math.round(count/games.size*100):0})).sort((a,b)=>b.games-a.games||a.stat.localeCompare(b.stat));
 const issuesCount=all.length-rows.length;
 return {rows,report:{checkedRows:all.length,acceptedRows:rows.length,rejectedRows:issuesCount,issues,games:games.size,earliestGame:rows.at(-1)?.date||null,latestGame:rows[0]?.date||null,coverage,missingStatCategories:SUPPORTED[sport].filter(s=>observed[s]===0),limitedSample:games.size<10,updatedAt:now.toISOString(),summary:games.size?`${games.size} completed historical games. ${coverage.length} supported stat categories have records.${issuesCount?` ${issuesCount} invalid or unverified records excluded.`:''}`:'No verified completed game rows available.'}};
}
export function withDataReliability(value,selection,{now=new Date()}={}){
 const audit=auditPlayerLogs(value, {...selection,now});
 if(!audit.rows.length)throw Error('Provider returned no safely verifiable completed-game records.');
 return {...value,partial:!!value.partial||audit.report.issues.conflictingGames>0,rows:audit.rows,games:audit.report.games,health:audit.report,sourceState:value.stale?'stale':value.cached?'cached':'fresh'};
}
