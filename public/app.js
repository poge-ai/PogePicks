import {findUniqueByName} from './player-name.mjs';
import {initParlayBot} from './parlay-bot-view.mjs';
import {initEdgeFinder} from './edge-finder-view.mjs';
import {initLab} from './lab-view.mjs';
import {altPrice} from './alt-lines.mjs';
import {initBulkOdds} from './bulk-odds-view.mjs';
import {dayKey as gameDayKey} from './game-picker.mjs';
import {readLines,writeLines,recordSnapshots} from './closing-lines.mjs';
import {initNbaGames} from './nba-games-view.mjs';
import {initPickList} from './pick-list-view.mjs';
import {prepareGeneratorSections} from './generator-sections.mjs';
import {initSoccer} from './soccer-view.mjs';
import {initGameRefresh} from './live-refresh.mjs';
import {teamAnalysisData,TEAM_SCORE_STAT} from './team-analysis.mjs';
import {initGamePicker,renderWeekSchedule} from './game-picker.mjs';
import {SPORT_KEYS, STATS, STAT_LABELS, PROP_MARKETS, MARKET_TO_STAT, DEFAULT_LINES, outcome, summarize, importGameLogs, availableImportedStats,derivedGameRows} from './analytics.mjs';
import {demoRowsFor} from './demo.mjs';
import {TEAMS, TEAM_COUNTS, teamFor} from './teams.mjs';
import {VERSION, RELEASES, recentReleases} from './release.mjs';
import {initAppearance} from './theme.mjs';
import {quoteAge,quoteSummary} from './freshness.mjs';
import {BOOKMAKERS, resolveBookSelection,sourceForProfile} from './bookmakers.mjs';
import {initSourcePicker} from './source-picker.mjs';
import {SETTINGS_KEY, safePreferences, rowsToCSV, sampleLabel, summaryText} from './qol.mjs';
import {researchEstimate,rollingBacktest,parseWatchlist,addWatchItem,WATCHLIST_KEY,opponentScenario} from './research.mjs';
import {filterBestOdds,usPrice,percentagePoints} from './comparison.mjs';
import {marketOffers,marketCsv as comparisonCsv} from './market-intelligence.mjs';
import {MARKET_CATALOG,marketLabel,selectionLabel} from './markets.mjs';
import {initMarketHistory} from './market-history-view.mjs';
import {matchupHistory,descriptiveProjection,homeAwayHistory} from './projections.mjs';
import {researchExplanation,projectionExplanation} from './research-guide.mjs';
import {initTeamResearch} from './team-view.mjs';
import {initWorkspace} from './workspace.mjs';
import {initComboBuilder} from './combo-view.mjs';
import {initWorkbench} from './workbench-view.mjs';
import {initResearchStudio} from './studio-view.mjs';
import {initNbaApiView} from './nba-api-view.mjs';
import {barChart} from './charts.mjs';
import {initReading} from './reading-view.mjs';
import {initGenerator} from './generator-view.mjs';
import {COMBO_MARKETS} from './combo.mjs';
import {initMatchupLadder} from './matchup-ladder-view.mjs';

const LINE_STEP_KEY='pogepicks_line_step_v179';
let lineIncrement=.5;
try{const value=Number(localStorage.getItem(LINE_STEP_KEY));if([.5,1,5].includes(value))lineIncrement=value;}catch{}

let sourcePicker=null;
let latestOdds=null;
let allComparisons=[];
const botPool=new Map();
let edgeFinder=null;
function selectedBooks(){return sourcePicker?.raw||'us';}
function clearOddsView(){historyView.clear();$('market-mapping').hidden=true;latestOdds=null;allComparisons=[];workbench.marketChanged();document.getElementById('odds-tools').hidden=true;document.getElementById('odds-results').replaceChildren();document.getElementById('odds-footer').hidden=true;document.getElementById('best-odds').hidden=true;document.getElementById('best-odds-body').replaceChildren();$('price-cards').replaceChildren();}
const $ = id => document.getElementById(id);
const storeKey = 'statedge_demo_import_v1';
let saved = null;
try { const raw = localStorage.getItem(storeKey); if (raw && raw.length < 1500000) {
  const parsed = JSON.parse(raw); if (Array.isArray(parsed) && parsed.length && parsed.length <= 10000) saved = parsed;
}} catch { /* private browsing can block storage */ }
let storedPreferences=null;
try{storedPreferences=safePreferences(JSON.parse(localStorage.getItem(SETTINGS_KEY)||'null'));}catch{}
const state = {sport:storedPreferences?.sport||'NBA', mode:storedPreferences?.mode||'team',teamCode:storedPreferences?.teamCode||'CHI',entity:storedPreferences?.entity||'',stat:storedPreferences?.stat||'points',target:storedPreferences?.target??24.5,direction:storedPreferences?.direction||'over',window:storedPreferences?.window||'10',rows:saved || [],isDemo:!saved,dataMode:saved?'import':'demo',importRows:saved||[],liveMeta:null,connected:false,rosters:new Map(),rosterError:'',split:'all',opponent:'all',requestedPlayerKey:''};
state.exampleMode=false;
let preferenceWritesEnabled=false;
let liveLogsToken=0;
let watchlist=[];try{watchlist=parseWatchlist(localStorage.getItem(WATCHLIST_KEY));}catch{}
let pendingPlayerRestore=state.mode==='player' ? storedPreferences : null;
function savePreferences(){
 if(!preferenceWritesEnabled)return;
 try{localStorage.setItem(SETTINGS_KEY,JSON.stringify({sport:state.sport,mode:state.mode,teamCode:state.teamCode,entity:state.entity,stat:state.stat,target:state.target,direction:state.direction,window:state.window,market:$('market-select')?.value||''}));}catch{}
}
function clearSearch(){if($('entity-search'))$('entity-search').value='';}
function refreshEntityOptions(){
 const all=sportChoices(),query=$('entity-search').value.trim().toLocaleLowerCase();
 const found=query?all.filter(p=>p.name.toLocaleLowerCase().includes(query)||p.label.toLocaleLowerCase().includes(query)):all;
 const current=all.find(p=>p.name===state.entity);
 const entries=current&&!found.some(p=>p.name===current.name)?[current,...found]:found;
 options($('entity-select'),entries.map(p=>[p.name,p.label]),entries.length?'':state.mode==='player'?'No matching players / roster not loaded':'No matching teams');
 $('entity-select').value=state.entity;
 text('entity-search-help',query?`${found.length} match${found.length===1?'':'es'} in this ${state.mode==='player'?'team roster':'league'} — choose a result below. ${current&&!found.some(p=>p.name===current.name)?'Your current selection is kept.':''}`:'Filter the dropdown below; your current selection stays active until you choose another.');
}

const format = (n,digits=1) => Number.isFinite(n) ? Number(n.toFixed(digits)).toLocaleString('en-US') : '—';
const percentage = n => n === null ? '—' : `${Math.round(n*100)}%`;
const cap = s => s[0].toUpperCase()+s.slice(1);
const TEAM_LINES={NBA:{points:113.5,rebounds:43.5,assists:24.5},NFL:{points:23.5,pass_yds:239.5,rush_yds:115.5},MLB:{runs:4.5,hits:8.5,total_bases:12.5},NHL:{goals:2.5,shots_on_goal:29.5,saves:26.5}};
const defaultTarget=(sport,mode,stat)=>mode==='team' ? (TEAM_LINES[sport]?.[stat]??DEFAULT_LINES[stat]??0.5) : (DEFAULT_LINES[stat]??0.5);
const statName = s => STAT_LABELS[s] || s.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
const options = (select, entries, placeholder='') => {select.replaceChildren();if(placeholder){const option=new Option(placeholder,'');select.add(option);}for(const [value,label] of entries){select.add(new Option(label,value));}};
const text = (id,value) => {$(id).textContent = String(value);};
const node = (tag, cls, content) => {const el=document.createElement(tag);if(cls)el.className=cls;if(content !== undefined)el.textContent=String(content);return el;};
const svgNode = (tag, attrs={}, value) => {const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [key,val] of Object.entries(attrs))el.setAttribute(key,val);if(value!==undefined)el.textContent=String(value);return el;};
const selected = (id, key, val) => {$(id).querySelectorAll('button').forEach(button => button.classList.toggle('selected',button.dataset[key] === String(val)));};

function matchingRows() {
 const source=state.isDemo ? demoRowsFor(state.sport,state.mode,state.entity,state.mode==='team'?teamCodeOfEntity():state.teamCode,state.stat) : derivedGameRows(state.rows,state.sport,state.mode,state.entity,state.stat);
 return source.filter(r=>r.sport===state.sport && r.type===state.mode && r.name===state.entity && r.stat===state.stat && (state.split==='all'||state.dataMode!=='live'||r.home===(state.split==='home'))).sort((a,b)=>b.date.localeCompare(a.date));
}
function shownRows(){const rows=matchingRows();return state.window==='all'?rows:rows.slice(0,Number(state.window));}
function teamCodeOfEntity(){return TEAMS[state.sport]?.find(t=>t.name===state.entity)?.code||state.teamCode;}
function activeRoster(){return state.rosters.get(`${state.sport}:${state.teamCode}`)||[];}
function sportChoices() {
 if(state.mode==='team')return TEAMS[state.sport].map(t=>({name:t.name,label:`${t.name} (${t.code})`}));
 const roster=activeRoster().map(p=>({name:p.name,label:`${p.name}${p.position?` · ${p.position}`:''}`}));
 const imported=state.rows.filter(r=>r.sport===state.sport&&r.type==='player'&&r.team.toUpperCase()===state.teamCode).map(r=>({name:r.name,label:r.name}));
 return [...new Map([...roster,...imported].map(p=>[p.name.toLowerCase(),p])).values()].sort((a,b)=>a.name.localeCompare(b.name));
}
function availableStats(){
 if(!state.entity)return [];
 if(!state.isDemo){const available=availableImportedStats(state.rows,state.sport,state.mode,state.entity);return state.dataMode==='live'&&state.mode==='team'?[...new Set([TEAM_SCORE_STAT[state.sport],...available])]:available;}
 const general=[...(STATS[state.sport]?.[state.mode]||[])];
 if(state.mode!=='player')return general;
 const pos=activeRoster().find(p=>p.name===state.entity)?.position?.toUpperCase()||'';
 if(state.sport==='NFL'){
  if(pos==='QB')return ['pass_yds','pass_tds','rush_yds'];
  if(['WR','TE'].includes(pos))return ['rec_yds','receptions'];
  if(['RB','FB'].includes(pos))return ['rush_yds','rec_yds','receptions'];
  return ['rush_yds','rec_yds','receptions'];
 }
 if(state.sport==='MLB')return ['SP','RP','P'].includes(pos)?['strikeouts']:['hits','total_bases','rbis'];
 if(state.sport==='NHL')return ['G','GK'].includes(pos)?['saves']:['shots_on_goal','goals','assists'];
 return general;
}
function updateTeamFilter(){
 options($('team-select'),TEAMS[state.sport].map(t=>[t.code,`${t.name} (${t.code})`]));
 if(!teamFor(state.sport,state.teamCode))state.teamCode=TEAMS[state.sport][0].code;
 $('team-select').value=state.teamCode;
 $('team-filter').hidden=state.mode!=='player';
 text('catalog-count',`${state.sport} · ${TEAM_COUNTS[state.sport]} official teams`);
}
function updateSelections(preferredEntity,preferredStat,resetLine=true){
 const previous={entity:state.entity,stat:state.stat};
 updateTeamFilter();
 const entries=sportChoices(), names=entries.map(p=>p.name);
 state.entity=names.includes(preferredEntity)?preferredEntity:names.includes(state.entity)?state.entity:state.mode==='team'&&names.includes(teamFor(state.sport,state.teamCode)?.name)?teamFor(state.sport,state.teamCode).name:names[0]||'';
 refreshEntityOptions();
 const available=availableStats();
 const ordered=[...new Set([...(STATS[state.sport]?.[state.mode]||[]),...available])].filter(m=>available.includes(m));
 state.stat=ordered.includes(preferredStat)?preferredStat:ordered.includes(state.stat)?state.stat:ordered[0]||'';
 options($('stat-select'),ordered.map(metric=>[metric,statName(metric)]),ordered.length?'':'No stats available');
 $('stat-select').value=state.stat;
 if(state.stat&&(resetLine===true||resetLine==='changed'&&(state.entity!==previous.entity||state.stat!==previous.stat)))state.target=defaultTarget(state.sport,state.mode,state.stat);
 $('target-input').value=state.target;
 $('target-input').step=String(lineIncrement);
 text('entity-label',state.mode.toUpperCase());
 selected('mode-switch','mode',state.mode);
 selected('direction-switch','direction',state.direction);
 selected('window-switch','window',state.window);
 document.querySelectorAll('#sport-tabs button').forEach(btn=>btn.classList.toggle('selected',btn.dataset.sport===state.sport));
 updateAnalysis();
 maybeLoadLiveLogs();
}
let rosterToken=0;const rosterTimes=new Map();
async function loadRoster(force=false){
 if(state.mode!=='player')return;
 const sport=state.sport,code=state.teamCode,key=`${sport}:${code}`,token=++rosterToken;
 if(!force&&state.rosters.has(key)&&Date.now()-(rosterTimes.get(key)||0)<30*60000) {renderRosterState();updateSelections(null,null,'changed');return;}
 state.rosterError='';text('roster-status',`Loading ${teamFor(sport,code).name} roster…`);
 $('refresh-roster').disabled=true;
 state.rosters.delete(key);updateSelections(null,null,'changed');
 try{
  const result=await request(`/api/roster?sport=${encodeURIComponent(sport)}&team=${encodeURIComponent(code)}${force?'&refresh=1':''}`);
  if(token!==rosterToken||state.sport!==sport||state.teamCode!==code)return;
  state.rosters.set(key,result.players||[]);rosterTimes.set(key,Date.parse(result.updatedAt||result.nbaApi?.fetchedAt||result.footballApi?.fetchedAt)||Date.now());
  text('roster-status',`${result.players.length} players · ${teamFor(sport,code).name}${result.nbaApi?' · PogePicks NBA API':result.footballApi?' · PogePicks NFL API':''} · Source: ESPN (unofficial)${result.cached?' · cached':''}${result.stale?' · OFFLINE ROSTER':''}`);
  state.rosterError='';
 }catch(err){
  if(token!==rosterToken||state.sport!==sport||state.teamCode!==code)return;
  state.rosterError=err.message;
  text('roster-status',`Roster unavailable: ${err.message}`);
 }finally{
  if(token===rosterToken){
    $('refresh-roster').disabled=false;
    const restore=pendingPlayerRestore && pendingPlayerRestore.sport===state.sport && pendingPlayerRestore.teamCode===state.teamCode ? pendingPlayerRestore:null;
    updateSelections(restore?.entity||null,restore?.stat||null,restore?false:'changed');
    if(restore && state.entity===restore.entity && state.stat===restore.stat){state.target=restore.target;$('target-input').value=state.target;updateAnalysis();}
    pendingPlayerRestore=null;preferenceWritesEnabled=true;savePreferences();
  }
 }
}
function renderRosterState(){
 const players=activeRoster();
 text('roster-status',players.length?`${players.length} players · ${teamFor(state.sport,state.teamCode).name} · Live roster directory`:'Select a team to load its player roster.');
}
function switchToImportedOrDemo(){
 state.dataMode=state.importRows.length?'import':'demo';state.rows=state.importRows;state.isDemo=state.dataMode==='demo';state.liveMeta=null;
}
function selectedPlayer(){return activeRoster().find(p=>p.name===state.entity);}
function maybeLoadLiveLogs(){
 if(state.exampleMode)return;
 if(state.dataMode==='import'&&availableImportedStats(state.importRows,state.sport,state.mode,state.entity).length){
  text('live-logs-status','Using your imported game logs. Sync latest logs switches this player to an automatic provider.');return;
 }
 const player=selectedPlayer(),team=teamCodeOfEntity();if(state.mode==='player'&&!player?.id)return;
 const key=state.mode==='team'?`${state.sport}:team:${team}`:`${state.sport}:${state.teamCode}:${player.id}`;
 if(state.requestedPlayerKey===key)return;
 void loadLiveLogs(false);
}
async function loadLiveLogs(refresh=false){
 state.exampleMode=false;
 const teamMode=state.mode==='team',team=teamMode?teamCodeOfEntity():state.teamCode,player=teamMode?{name:state.entity}:selectedPlayer();
 if(!teamMode&&!player?.id){text('live-logs-status','Select a player from a loaded team roster first.');return;}
 if(!team||!player?.name)return;
 const key=teamMode?`${state.sport}:team:${team}`:`${state.sport}:${state.teamCode}:${player.id}`;
 if(!refresh&&key===state.requestedPlayerKey)return;
 const token=++liveLogsToken;state.requestedPlayerKey=key;
 const before={sport:state.sport,team:state.teamCode,entity:state.entity,mode:state.mode};
 state.dataMode='live';state.rows=[];state.isDemo=false;state.liveMeta=null;state.opponent='all';options($('research-opponent'),[],'Choose opponent');
 text('live-logs-status',`Loading real ${state.sport} game logs for ${player.name}…`);
 $('refresh-player-logs').disabled=true;
 updateAnalysis();
 try{
  const q=new URLSearchParams(teamMode?{sport:state.sport,team}:{sport:state.sport,id:player.id,name:player.name,team});if(refresh)q.set('refresh','1');
  const response=await request(`/api/${teamMode?'team-logs':'player-logs'}?${q}`),data=teamMode?teamAnalysisData(response,{sport:before.sport,team,name:before.entity}):response;
  if(token!==liveLogsToken||state.sport!==before.sport||state.teamCode!==before.team||state.entity!==before.entity||state.mode!==before.mode)return;
  if(!Array.isArray(data.rows)||!data.rows.length)throw Error('No final game statistics are available for this selection.');
  state.rows=data.rows;state.liveMeta=data;state.dataMode='live';state.isDemo=false;
  const preferred=state.stat;
  updateSelections(player.name,preferred,'changed');
  text('live-logs-status',`✓ ${data.games} completed games${data.nbaApi?' · PogePicks NBA API':data.footballApi?' · PogePicks NFL API':''} · ${data.source} · latest completed game ${data.health?.latestGame||'unknown'} · downloaded ${data.retrievedAt?new Date(data.retrievedAt).toLocaleString():'unknown'}${data.cached?' · cached':''}${data.stale?' · OFFLINE CACHE':''}${data.freshness?.warning?' · ⚠ '+data.freshness.warning:''}${data.warning?' · '+data.warning:''}${data.games<5?' · Only '+data.games+' games available; do not overinterpret the sample.':''}`);
  renderDataCenter();void refreshRealtimeKeyStatus();return true;
 }catch(e){
  if(token!==liveLogsToken)return;
  state.requestedPlayerKey='';state.dataMode='live';state.rows=[];state.isDemo=false;state.liveMeta=null;updateAnalysis();
  text('live-logs-status',`No verified ${before.sport} logs loaded: ${e.message}. Try syncing later. No simulated results were substituted. Optional CSV backup is available.`);
  renderDataCenter();void refreshRealtimeKeyStatus();return false;
 }finally{if(token===liveLogsToken)$('refresh-player-logs').disabled=false;}
}

/** v1.7.4 QoL major #1: local read-only comparison snapshots for up to three analyses. */
const COMPARE_KEY='statedge_compare_v174';
let comparisonTray=[];
try{const raw=JSON.parse(localStorage.getItem(COMPARE_KEY)||'[]');comparisonTray=Array.isArray(raw)?raw.filter(x=>x&&typeof x==='object'&&['NBA','NFL','MLB','NHL'].includes(x.sport)).slice(0,3):[];}catch{}
function persistComparison(){try{localStorage.setItem(COMPARE_KEY,JSON.stringify(comparisonTray));}catch{}}
function renderCompareTray(){
 const target=$('compare-items');if(!target)return;
 target.replaceChildren();
 if(!comparisonTray.length){target.append(node('p','helper-text','Nothing compared yet. Select a player and line, then choose Add analysis. You can compare up to three snapshots across leagues.'));return;}
 const scroller=node('div','table-scroller'),table=node('table','best-table compare-table'),head=node('thead'),row=node('tr');
 for(const h of ['ANALYSIS','DATA','HIT RATE','GAMES','AVERAGE','ACTION'])row.append(node('th','',h));head.append(row);table.append(head);
 const body=node('tbody');
 for(const entry of comparisonTray){
  const tr=node('tr');
  const desc=`${entry.sport} · ${entry.player} · ${entry.stat} · ${entry.direction} ${entry.target}`;
  [desc,entry.source,entry.rate,`${entry.hits}/${entry.decided} decided`,entry.avg].forEach(v=>tr.append(node('td','',v)));
  const cell=node('td');const remove=node('button','action-btn outline','Remove');remove.type='button';remove.addEventListener('click',()=>{comparisonTray=comparisonTray.filter(x=>x.key!==entry.key);persistComparison();renderCompareTray();});cell.append(remove);tr.append(cell);body.append(tr);
 }
 table.append(body);scroller.append(table);target.append(scroller);
}
function addComparisonSnapshot(){
 const rows=shownRows(),s=summarize(rows,state.target,state.direction);
 if(!state.entity||!state.stat||!s.decided){text('compare-feedback','No decided game data to compare. Select a player with game logs first.');return;}
 const key=JSON.stringify([state.sport,state.entity,state.stat,state.direction,state.target,state.window,state.split]);
 const entry={key,sport:state.sport,player:state.entity,stat:statName(state.stat),direction:cap(state.direction),target:state.target,source:state.dataMode==='demo'?'SIMULATED':state.dataMode==='import'?'CSV imported':(state.liveMeta?.source||'Automatic public feed'),rate:percentage(s.hitRate),hits:s.hits,decided:s.decided,avg:format(s.avg,1),savedAt:new Date().toISOString()};
 comparisonTray=[entry,...comparisonTray.filter(x=>x.key!==key)].slice(0,3);persistComparison();renderCompareTray();
 text('compare-feedback',`✓ ${state.entity} saved to comparison (${comparisonTray.length}/3). Snapshot is not a live forecast.`);
}
/** v1.7.4 QoL major #2: source and game-log data center. */
function renderDataCenter(){
 const status=$('source-center-status'),coverage=$('source-center-coverage');if(!status||!coverage)return;
 const rows=state.rows.filter(x=>x.sport===state.sport&&x.type===state.mode&&x.name===state.entity);
 const unique=new Set(rows.map(r=>r.gameId||`${r.date}:${r.opponent}`));
 const live=state.dataMode==='live',meta=state.liveMeta,health=meta?.health;
 text('source-center-status',live?(meta?'REAL · '+meta.source.toUpperCase():'AWAITING VERIFIED GAMES'):state.dataMode==='import'?'CSV IMPORTED':'SIMULATED EXAMPLE');
 text('source-center-coverage',`${state.sport} · ${state.mode==='team'?'Team':'Player'} · ${unique.size} games · ${meta?.seasons?.join(', ')||'No verified season range'}`);
 text('source-center-refresh',live?(meta?.retrievedAt?`Downloaded ${new Date(meta.retrievedAt).toLocaleString()} · latest completed game ${meta.health?.latestGame||'unknown'} · ${meta.sourceState==='stale'?'OFFLINE / OLDER CACHE':meta.sourceState==='cached'?'CACHE':'PROVIDER FETCH'}${meta.freshness?.warning?' · '+meta.freshness.warning:''}`:'Retrieving data…'):state.dataMode==='import'?'Your own CSV data; refresh by importing another file.':'Choose a team or roster athlete for automatic completed-game history.');
 $('source-center-refresh-btn').disabled=state.mode==='player'&&!selectedPlayer()?.id;
 const wrapper=$('source-health-stats');wrapper.replaceChildren();
 $('source-health-summary').classList.toggle('warning',!!meta?.stale||!!health?.limitedSample||!!health?.rejectedRows);
 if(!health){
  text('source-health-summary',live?'Waiting for completed-game data.':state.dataMode==='import'?'CSV imported: this provider audit applies to automatic game logs.':'Illustrative data: not suitable for real player predictions.');
  text('source-health-footnote','Choose a roster athlete with real game logs to see the source, last recorded game and per-stat coverage.');
  $('copy-data-report').disabled=true;return;
 }
 $('copy-data-report').disabled=false;
 const stateText=meta.stale?'OFFLINE BACKUP (older cached data)':meta.cached?'CACHED DATA':'NEW SOURCE RESPONSE';
 const sample=health.limitedSample?' Small sample; interpret cautiously.':'';
 text('source-health-summary',`${stateText} · ${health.games} completed games · newest record ${health.latestGame||'unknown'} · ${health.rejectedRows} records excluded.${sample}`);
 for(const item of health.coverage){const pill=node('div','health-stat');pill.append(node('span','',statName(item.stat)),node('strong','',`${item.games} / ${item.totalGames} games`),node('small','',`${item.percent}% recorded`));wrapper.append(pill);}
 text('source-health-footnote',`${health.coverage.length} observed stat categories. ${health.missingStatCategories.length?`Not available in this feed: ${health.missingStatCategories.map(statName).join(', ')}. `:''}${health.issues.unverifiedSameDay?`${health.issues.unverifiedSameDay} same-day records held pending confirmed final status. `:''}${meta.warning||''}A blank stat is never treated as zero.`);
}

function persistWatchlist(){try{localStorage.setItem(WATCHLIST_KEY,JSON.stringify(watchlist));}catch{}}
function renderWatchlist(){
 const box=$('watchlist-items');box.replaceChildren();
 if(!watchlist.length){box.append(node('p','helper-text','No saved props yet. Choose a player, line, and direction, then save it here.'));return;}
 for(const item of watchlist){
  const entry=node('div','watchlist-row'),desc=node('div','',`${item.sport} · ${item.entity} · ${statName(item.stat)} · ${cap(item.direction)} ${item.target}`),remove=node('button','action-btn outline','Remove');remove.type='button';
  remove.addEventListener('click',()=>{watchlist=watchlist.filter(x=>!(x.sport===item.sport&&x.entity===item.entity&&x.stat===item.stat&&x.target===item.target&&x.direction===item.direction));persistWatchlist();renderWatchlist();});
  entry.append(desc,remove);box.append(entry);
 }
}
let ladderView=null;
/** Matchup ladder input: every loaded points game for the selected NBA player, regardless of the home/away split or game window. */
function ladderContext(){
 if(state.sport!=='NBA')return {available:false,reason:'The matchup ladder covers NBA points and 3-pointers. Choose NBA to use it.'};
 if(state.mode!=='player'||!state.entity)return {available:false,reason:'Choose an NBA player to build a matchup ladder.'};
 if(state.isDemo||state.dataMode==='demo')return {available:false,reason:'This is fictional example data. Load real game logs to use the matchup ladder.'};
 const rows=derivedGameRows(state.rows,'NBA','player',state.entity,'points');
 if(!rows.length)return {available:false,reason:'No recorded points for this player yet. Wait for the game logs to load.'};
 return {available:true,rows,rowsByStat:{points:rows,threes:derivedGameRows(state.rows,'NBA','player',state.entity,'threes')},player:state.entity,ownTeam:state.teamCode,position:selectedPlayer()?.position||''};
}
function renderResearch(){
 const rows=shownRows(),report=researchEstimate(rows,state.target,state.direction);
 const real=state.dataMode!=='demo',eligible=real&&state.mode==='player';
 const backtest=rollingBacktest(matchingRows(),state.target,state.direction,{minTrain:10});
 text('research-rate',eligible&&report.decided?`${(100*report.empirical).toFixed(1)}% · ${report.hits}/${report.decided}`:'—');
 text('research-interval',eligible&&report.interval?`${(100*report.interval.low).toFixed(0)}–${(100*report.interval.high).toFixed(0)}%`:'—');
 text('research-backtest',eligible&&backtest.tested>=5?`${backtest.brier.toFixed(3)} · ${backtest.tested} test games`:'Too few test games');
 const guide=researchExplanation({report,backtest,real,eligible,direction:state.direction,target:state.target,stat:statName(state.stat||'stat'),window:state.window==='all'?'all selected games':`the last ${state.window} games`});
 text('research-verdict',guide.verdict);
 text('research-summary',guide.summary);
 text('research-rate-meaning',guide.rate);
 text('research-interval-meaning',guide.interval);
 text('research-backtest-meaning',guide.backtest);
 text('research-note',!real?'Fictional example data. No actionable probability or validation available.':!eligible?'Choose a player with real game logs.':report.decided<20?`Small sample (${report.decided} decided games). Not enough evidence for a stable estimate.`:'Historical estimate only. No opponent/pace/injury adjustment or demonstrated calibration; this is NOT a reliable next-game hit probability.');
 $('download-backtest').disabled=!eligible||backtest.tested===0;
 renderMatchupProjection();
 ladderView?.render(ladderContext());
}
function renderMatchupProjection(){
  const box=$('matchup-explainer');
  const source=state.dataMode==='demo'?'Simulated data cannot support real matchup research.':state.mode!=='player'?'Choose a player to research historical matchups.':'';
  const all=matchingRows();
  const rows=all.slice(0,20);
  const projection=source?{available:false,reason:source}:descriptiveProjection(rows,state.target,{multiplier:Number($('projection-factor').value)});
  if(!projection.available){text('projection-baseline','—');text('projection-typical','—');text('projection-margin','—');text('projection-trend',projection.reason||'More games needed.');}
  else{
    text('projection-baseline',format(projection.scenario,1));
    text('projection-typical',`${format(projection.lowerObserved,1)}–${format(projection.upperObserved,1)}`);
    text('projection-margin',`${projection.margin>0?'+':''}${format(projection.margin,1)} from line`);
    text('projection-trend',`Last 5 avg ${format(projection.last5,1)} · Last ${projection.games} avg ${format(projection.mean,1)} · assumed multiplier ×${Number($('projection-factor').value).toFixed(2)}. This is a stat baseline, not a win probability.`);
  }
  const opponent=state.opponent;
  const matchup=source?{available:false,reason:source}:matchupHistory(all,opponent,state.target,state.direction);
  if(!matchup.available){text('matchup-average','—');text('matchup-hits','—');text('matchup-difference','—');text('matchup-note',matchup.reason||'Choose an opponent.');}
  else{
    text('matchup-average',format(matchup.against.average,1));
    text('matchup-hits',matchup.against.decided?`${Math.round(matchup.against.hitRate*100)}% · ${matchup.against.hits}/${matchup.against.decided}`:'—');
    text('matchup-difference',`${matchup.averageDifference>=0?'+':''}${format(matchup.averageDifference,1)} vs own history`);
    text('matchup-note',`${matchup.against.games} past games vs ${matchup.opponent} · most recent ${matchup.against.lastDate||'—'}${matchup.sparse?' · Small head-to-head sample':''}. Past meetings are NOT an opponent defensive ranking.`);
  }
  const location=source?{knownGames:0}:homeAwayHistory(all,state.target,state.direction);
  text('matchup-location',location.knownGames?`Known home/away: Home ${location.home.games} G, ${location.home.hitRate===null?'—':percentage(location.home.hitRate)} hits · Away ${location.away.games} G, ${location.away.hitRate===null?'—':percentage(location.away.hitRate)} hits.`:'Location context unavailable for this data source.');
  const plain=projectionExplanation({projection,matchup,opponent,target:state.target,stat:statName(state.stat||'stat')});
  text('projection-summary',source?source:plain.projection);
  text('scenario-takeaway',source?source:plain.matchup);
  box.textContent=source||'Projections use up to 20 real past games, exponentially weighted toward recent games. The middle 50% band summarizes historical variability—not a forecast interval. Multiplier is a manual scenario, not an injury/minutes adjustment. No next-game hit chance is claimed.';
}
function syncOpponentOptions(){
 const select=$('research-opponent');
 const opponents=state.isDemo?[]:[...new Set(matchingRows().map(row=>row.opponent).filter(value=>value&&value!=='—'))].sort();
 if(!opponents.includes(state.opponent))state.opponent='all';
 if(JSON.stringify([...select.options].map(option=>option.value))!==JSON.stringify(['',...opponents]))options(select,opponents.map(value=>[value,value]),'Choose opponent');
 select.value=state.opponent==='all'?'':state.opponent;
}
function updateAnalysis() {
  syncOpponentOptions();
  const supportedCombo=state.sport==='NBA'&&Boolean(state.entity)&&Object.hasOwn(COMBO_MARKETS,analysisComboMarket()||'');
  $('analysis-combo-prepare').disabled=!supportedCombo;
  text('analysis-combo-note',supportedCombo?'Prepare this line, then enter its current odds. Historical rates are never used as prices.':'The combo pilot supports NBA player props and NBA team points.');
  const unverified=state.isDemo||state.dataMode==='live'&&(!state.liveMeta||state.liveMeta.stale);
  $('data-badge').className='status-pill '+(unverified?'status-demo':'status-live');
  $('data-badge').replaceChildren(node('span','dot '+(unverified?'dot-warn':'dot-good')), document.createTextNode(state.dataMode==='demo'?' SIMULATED DATA':state.dataMode==='live'?state.liveMeta?.stale?' OFFLINE HISTORY':state.liveMeta?' VERIFIED HISTORY':' NO VERIFIED HISTORY':' IMPORTED DATA'));
  text('current-source',state.dataMode==='demo'?'Simulated examples (NOT real results)':state.dataMode==='live'?(state.liveMeta?.source || 'Waiting for automatic provider'): 'Your imported game logs');
  const rows=shownRows(); const s=summarize(rows,state.target,state.direction);
  text('kpi-hit',percentage(s.hitRate));
  text('kpi-hit-detail',s.count ? `${s.hits} hits / ${s.decided} decided${s.pushes?` · ${s.pushes} pushes`:''}` : 'No matching game logs');
  text('kpi-est',s.count?percentage(s.estimate):'—');
  text('kpi-avg',format(s.avg));
  text('kpi-avg-detail',`Across ${s.count} ${s.count===1?'game':'games'}`);
  $('kpi-progress').style.width=(s.hitRate === null?0:s.hitRate*100)+'%';
  $('kpi-est-progress').style.width=(s.estimate===null?0:s.estimate*100)+'%';
  $('kpi-avg-progress').style.width=(s.avg===null||!state.target?0:Math.min(100,s.avg/state.target*80))+'%';
  text('insight-high',format(s.highest));text('insight-low',format(s.lowest));text('insight-med',format(s.median));text('insight-std',format(s.std));
  text('insight-streak', s.streakKind ? `${s.streak} ${s.streakKind}${s.streak===1?'':'s'}` : '—');
  text('chart-subtitle',`${state.entity||'—'} · ${statName(state.stat||'stat')} · ${cap(state.direction)} ${format(state.target)}`);
  text('chart-range-label',`${s.count} GAMES · ${state.window==='all'?'ALL AVAILABLE':`LAST ${state.window}`}`);
  text('game-log-subtitle',`${state.entity||'—'} · ${statName(state.stat||'stat')} · most recent first`);
  text('game-count-badge',`${s.count} GAMES`);
  text('estimate-explainer',s.count ? `Beta(2,2) smoothed estimate: (${s.hits} hits + 2) ÷ (${s.decided} decided + 4) = ${percentage(s.estimate)}. Theoretical fair odds: ${s.fairOdds}. Pushes excluded. Not a calibrated forecast.` : 'Select a player from any league roster to fetch available real game logs. Historical estimates are not calibrated forecasts.');
  text('sample-warning',state.isDemo ? 'Fictional demonstration data only. Results are not real athlete or team statistics.' : state.dataMode==='live'?`${state.liveMeta?.source || 'Automatic provider'}: descriptive completed-game history only. Missing values are not zeros; no calibrated next-game forecast.`:'Based on your uploaded data. This simple model does not adjust for opponent, injuries, minutes, or game conditions.');
  drawChart(rows);
  drawTable(rows);
  const quality=$('sample-size-badge');
  quality.textContent=state.isDemo?'DEMO · '+sampleLabel(s.decided):sampleLabel(s.decided);
  quality.className='sample-quality '+(s.decided<10?'caution':'ready');
  $('export-logs').disabled=state.isDemo||rows.length===0;
  $('export-logs').title=state.isDemo?'Load real game logs to enable CSV export':rows.length?'Export selected imported game logs':'No games in this selection';
  renderResearch();
  renderDataCenter();
  renderCompareTray();
  updateFocusStrip();
  studio.update();
  savePreferences();
}

function updateFocusStrip(){
 const name=state.entity||'Choose a player or team';
 text('focus-title',`${state.sport} · ${name}`);
 text('focus-detail',`${state.stat?statName(state.stat):'Choose a stat'} · ${cap(state.direction)} ${format(state.target)} · ${state.window==='all'?'All available':`L${state.window}`} · ${state.dataMode==='live'?'Verified game logs':state.dataMode==='import'?'Imported CSV':'SIMULATED DATA (not for betting)'}`);
}
function analysisComboMarket(){return state.mode==='team'?(state.stat==='points'?'team_points':null):Object.keys(PROP_MARKETS.NBA).find(key=>MARKET_TO_STAT[key]===state.stat);}
function drawChart(descRows) {
  barChart($('performance-chart'),{rows:[...descRows].reverse(),line:state.target,direction:state.direction,label:`${state.entity||'Player'} · historical ${statName(state.stat||'stat')} · ${state.direction} ${state.target}`});
}
function drawTable(rows) {
  const tbody=$('game-rows');tbody.replaceChildren();
  if(!rows.length){const row=node('tr');const cell=node('td','', 'No game logs match this selection.');cell.colSpan=5;row.append(cell);tbody.append(row);return;}
  for(const r of rows.slice(0,25)) {
    const row=node('tr'), result=outcome(r.value,state.target,state.direction);
    const cells=[r.date,r.opponent,cap(result),format(r.value),format(state.target)];
    cells.forEach((v,index)=>{const cell=node('td',index===2?`${result}-label`:'',index===2?`${result==='hit'?'●':result==='push'?'◆':'○'} ${v}`:v);row.append(cell);});
    tbody.append(row);
  }
}

function apiMessage(title,body,isError=false) {
  const section=$('api-message');section.style.display='flex';section.replaceChildren(node('div','empty-symbol',isError?'!':'◈'));
  const wrap=node('div');wrap.append(node('strong',isError?'api-error':'',title),node('p','',body));section.append(wrap);
}
async function request(url) {
  const res=await fetch(url,{headers:{Accept:'application/json'}});
  const data=await res.json();if(!res.ok)throw Error(data.error||`HTTP ${res.status}`);
  return data;
}
let eventsLoading=false, oddsLoading=false, eventsToken=0, scheduleToken=0;
async function checkStatus(force = false) {
  $('api-badge').textContent = 'CHECKING API';
  $('fetch-odds').disabled = true;
  $('fetch-events').disabled = true;
  $('check-connection').disabled = true;
  text('diagnostics-status','Checking provider connection (no odds-request credits used)...');
  try {
    const status = await request(`/api/diagnostics${force ? '?refresh=1' : ''}`);
    state.connected = Boolean(status.verified);
    $('odds-key-settings').open=!state.connected;
    text('key-config-label',status.configured?'KEY SAVED':'NOT CONFIGURED');
    $('api-badge').className = 'status-pill ' + (status.verified ? 'status-live' : status.configured ? 'status-demo' : '');
    $('api-badge').replaceChildren(node('span',`dot ${status.verified?'dot-good':status.configured?'dot-warn':''}`),document.createTextNode(status.verified ? ' API VERIFIED' : status.configured ? ' API NEEDS ATTENTION' : ' API NOT CONNECTED'));
    text('diagnostics-status',status.message);
    $('fetch-events').disabled = !state.connected;
    $('fetch-odds').disabled = !state.connected;
    if(state.connected) await fetchEvents();
    else apiMessage('Live odds unavailable',status.message,true);
  } catch(error) {
    state.connected=false;
    $('api-badge').textContent='SERVER ERROR';
    text('diagnostics-status','Website server error: ' + error.message);
    apiMessage('Cannot contact the local server','Try restarting PogePicks with the launcher. '+error.message,true);
  } finally { $('check-connection').disabled=false; }
}

function updateMarketOptions(preferred='') {
  const select=$('market-select');options(select,Object.entries(MARKET_CATALOG[state.sport]));
  if(MARKET_CATALOG[state.sport][preferred])select.value=preferred;
}
function localStart(value){
 const date=new Date(value);
 if(Number.isNaN(date.getTime()))return 'Date unavailable';
 return date.toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
}
async function fetchSchedule(force=false,{background=false}={}){
 const token=++scheduleToken,sport=state.sport;
 $('refresh-schedule').disabled=true;
 if(!background){text('schedule-state',`Checking ${sport} schedule…`);$('schedule-items').replaceChildren();}
 try{
  const query=new URLSearchParams({sport:SPORT_KEYS[sport],days:'7'});if(force)query.set('refresh','1');
  const result=await request(`/api/schedule?${query}`);
  if(token!==scheduleToken||sport!==state.sport)return;
  const games=result.events||[];
  const list=$('schedule-items');list.replaceChildren();
  text('schedule-state',(games.length?`${games.length} upcoming games · next ${result.windowDays} days · times on your device · checked ${new Date(result.fetchedAt).toLocaleString()} · ${result.verifiedSource}${result.cached?' · cached':''}`:`No upcoming ${sport} games verified in the next ${result.windowDays} days (checked ${new Date(result.fetchedAt).toLocaleString()}).`)+(result.warning?` ⚠ ${result.warning}`:''));
  renderWeekSchedule(list,games,{days:7});return true;
 }catch(error){
  if(token!==scheduleToken||sport!==state.sport)return;
  $('schedule-items').replaceChildren();text('schedule-state',`Schedule unavailable: ${error.message}`);return false;
 }finally{if(token===scheduleToken)$('refresh-schedule').disabled=false;}
}

async function fetchEvents(force=false,{background=false}={}) {
  if(!state.connected||eventsLoading)return;
  eventsLoading=true; const token=++eventsToken;
  $('fetch-events').disabled=true;
  text('fetch-events','Loading...');
  if(!background)clearOddsView();
  const sport=state.sport,previousEvent=$('event-select').value,previousGame=JSON.stringify(oddsGamePicker.selectedEvent);
  try { const response=await request(`/api/events?sport=${encodeURIComponent(SPORT_KEYS[sport])}&days=7${force?'&refresh=1':''}`);
    if(token!==eventsToken||sport!==state.sport)return;
    const events=response.events||[];
    oddsGamePicker.setData(response);bulkOdds.refreshOptions();if(!background)bulkOdds.autoOpen();if(background&&previousEvent===$('event-select').value&&previousGame===JSON.stringify(oddsGamePicker.selectedEvent))return true;clearOddsView();
    if (events.length) {apiMessage('Select a matchup and market',`${events.length} matchups matched the independent schedule. ${response.unverifiedCount||0} provider events were excluded because their date, time, or teams could not be confirmed. Press “Get current odds” to request prices.${response.scheduleWarning?` Note: ${response.scheduleWarning}`:''}`);}
    else apiMessage('No verified odds matchups',`The Odds API currently has no ${sport} games that match the independent schedule. ${response.unverifiedCount||0} unmatched events were hidden. Check the schedule panel below for the official fixture list.${response.scheduleWarning?` Note: ${response.scheduleWarning}`:''}`);
  } catch(error){if(token!==eventsToken||sport!==state.sport)return;apiMessage('Could not load games',error.message,true);oddsGamePicker.clear('No events available');clearOddsView();return false;}
  finally{if(token===eventsToken){eventsLoading=false;$('fetch-events').disabled=!state.connected;text('fetch-events','Refresh events');}}
}
async function fetchOddsFor(item){
 const profile=workbench.state.profiles.find(p=>p.id===workbench.state.activeProfileId),selection=sourceForProfile(selectedBooks(),profile).effective;
 return request(`/api/event-odds?${new URLSearchParams({sport:SPORT_KEYS[item.sport],eventId:item.eventId,market:item.market,books:selection.id})}`);
}
function ingestBulk(item,response){
 const outcomes=response.outcomes||[],engine=marketOffers(workbench.filterQuotes(outcomes),{freshOnly:$('hide-stale').checked});
 storeOffers(engine.offers,{eventId:item.eventId,market:item.market,eventLabel:item.label,sport:item.sport,startsAt:response.event?.startsAt||item.startsAt});
}
async function fetchOdds(refresh=false) {
  if(oddsLoading)return;
  const eventId=$('event-select').value,market=$('market-select').value;
  if(!eventId){apiMessage('Choose a matchup','Select an upcoming game first.',true);return;}
  const requestedSport=state.sport,requestedBooks=selectedBooks(),requestedSettings=researchSettingsSignature;
  oddsLoading=true;$('fetch-odds').disabled=true;text('fetch-odds','Loading...');
  clearOddsView();
  try {
    let selection;
    try{const profile=workbench.state.profiles.find(p=>p.id===workbench.state.activeProfileId);selection=sourceForProfile(requestedBooks,profile).effective;}
    catch(error){apiMessage('Choose a sportsbook',error.message,true);return;}
    const query = new URLSearchParams({sport:SPORT_KEYS[state.sport],eventId,market,books:selection.id});
    if(refresh===true)query.set('refresh','1');
    const response=await request(`/api/event-odds?${query}`);
    if(state.sport!==requestedSport||$('event-select').value!==eventId||$('market-select').value!==market||selectedBooks()!==requestedBooks||researchSettingsSignature!==requestedSettings)return;
    const outcomes=response.outcomes||[];
    if(!outcomes.length){clearOddsView();apiMessage('No lines from the selected sportsbooks',`The provider returned no ${marketLabel(state.sport,market)} prices for ${response.selection||'this selection'} at this event. Try another site or market. Exchange player props may be unavailable. No other site was substituted.`);if(market!=='h2h'){const next=node('a','generator-next-step','Choose team moneylines →');next.href='#odds';next.dataset.helpAction='moneylines';$('api-message').lastElementChild.append(next);}return;}
    $('api-message').style.display='none';
    latestOdds={outcomes,market,sport:requestedSport,eventId,books:selection.id,event:response.event,rejected:response.rejected,eventLabel:$('event-select').selectedOptions[0]?.textContent||''};$('odds-tools').hidden=false;$('best-odds').hidden=false;
    renderOddsView();workbench.marketChanged();
    void historyView.load({sport:SPORT_KEYS[requestedSport],eventId,market,historyWarning:response.historyWarning});
    $('odds-footer').hidden=false;
    text('odds-footer',`${response.sourceCount||0} providers · ${response.selection} · The Odds API · Retrieved ${new Date(response.fetchedAt).toLocaleString()} · Credits left: ${response.remaining ?? 'not reported'}. Availability varies by provider, market and plan. Prices change; no guarantees.`);
  } catch(error){if(state.sport!==requestedSport||$('event-select').value!==eventId||$('market-select').value!==market||selectedBooks()!==requestedBooks||researchSettingsSignature!==requestedSettings)return;apiMessage('Could not load market prices',error.message,true);$('odds-footer').hidden=true;}
  finally{oddsLoading=false;$('fetch-odds').disabled=!state.connected;text('fetch-odds','Get current odds');}
}
function addQuoteToCombo(quote,{participant,market,line,side}){
 if(latestOdds?.sport!=='NBA')return;
 comboBuilder.add({sport:'NBA',participant,market,line,side,price:quote.price,eventId:latestOdds.eventId,
   eventLabel:latestOdds.eventLabel,bookmaker:quote.bookmaker,quotedAt:quote.updatedAt||'',source:'odds'});
}
/** Keeps the latest offers for one game and market where the Pick lab, +EV page, parlay bot and ladder can read them. */
function storeOffers(offers,{eventId,market,eventLabel,sport,startsAt}){
 botPool.set(`${eventId}|${market}`,offers.map(o=>({...o,eventId,eventLabel,sportKey:sport})));
 if(botPool.size>250)botPool.delete(botPool.keys().next().value);
 if(sport==='NBA'){try{writeLines(localStorage,recordSnapshots(readLines(localStorage),offers,{startsAt}));}catch{/* storage can be blocked */}}
}
function renderOddsView(){
 if(!latestOdds)return;
 const engine=marketOffers(workbench.filterQuotes(latestOdds.outcomes),{freshOnly:$('hide-stale').checked});
 allComparisons=engine.offers;
 storeOffers(engine.offers,{eventId:latestOdds.eventId,market:latestOdds.market,eventLabel:latestOdds.eventLabel,sport:latestOdds.sport,startsAt:latestOdds.event?.startsAt});
 edgeFinder?.render();ladderView?.render(ladderContext());
 text('tools-comparison-note',workbench.state.preferences?.strictRules?'Strict comparison: incomplete or unreviewed terms are isolated by book.':workbench.state.rules.length?'Recorded settlement-rule groups are kept separate. Unreviewed groups remain price-only comparisons.':'Unreviewed settlement terms: price-only comparison. Add reviewed policies in Research tools.');
 const q=quoteSummary(engine.allQuotes.map(best=>({best})));
 text('freshness-summary',`${q.recent} recent · ${q.aging} aging · ${q.stale} stale · ${q.unknown} unknown. ${engine.excluded} quotes excluded before ranking; ${engine.rejected+(latestOdds.rejected||0)} invalid/ambiguous records rejected. No-vig requires complete same-book prices with known times ≤20 minutes old.`);
 text('best-odds-summary',`${allComparisons.length} exact selection/line contracts · ${$('hide-stale').checked?'known, non-stale timestamps only':'all snapshots, including potentially unavailable old prices'}. Different lines and 2-way/3-way results stay separate.`);
 renderBestOdds();displayOdds();renderMarketMapping();
}
async function copyPlainText(value){
 try{await navigator.clipboard.writeText(value);return true;}
 catch{const area=node('textarea');area.value=value;area.style.cssText='position:fixed;top:-1000px';document.body.append(area);area.select();const copied=document.execCommand('copy');area.remove();return copied;}
}
function selectedComparisons(){
 return filterBestOdds([...allComparisons],{search:$('odds-player-search').value,side:$('best-side-filter').value,sort:$('best-sort-filter').value});
}
function renderBestOdds(){
 const rows=selectedComparisons(),body=$('best-odds-body');
 renderPriceCards(rows);
 const open=new Set([...body.querySelectorAll('[data-offer-key]')].filter(row=>!row.hidden).map(row=>row.dataset.offerKey));body.replaceChildren();
 text('best-odds-count',`Showing ${Math.min(rows.length,80)} of ${rows.length} contracts`);
 if(!rows.length){const tr=node('tr'),td=node('td','','No eligible quotes. Check freshness settings, market or search; an unknown timestamp is not a verified fresh price.');td.colSpan=9;tr.append(td);body.append(tr);return;}
 for(const item of rows.slice(0,80)){
  const tr=node('tr','best-odds-row quote-'+item.best.age.status);
  const fair=item.noVigConsensus==null?'Unavailable':`${usPrice(Math.round(item.noVigPrice))} · ${(100*item.noVigConsensus).toFixed(1)}% (${item.noVigBooks} books)`;
  for(const value of [item.participant,`${marketLabel(state.sport,item.market)} · ${selectionLabel(item)}`,item.best.bookmaker,usPrice(item.best.price),`${(100*item.best.implied).toFixed(1)}%`,fair,percentagePoints(item.advantage),item.providers])tr.append(node('td','',value));
  const cell=node('td'),button=node('button','expand-ranks',`Details · ${item.best.age.status}`);button.type='button';
  button.setAttribute('aria-expanded',String(open.has(item.key)));cell.append(button,node('small','quote-status',item.best.updatedAt?localStart(item.best.updatedAt):'Time unknown'));tr.append(cell);
  const detail=node('tr','ranking-row');detail.dataset.offerKey=item.key;detail.hidden=!open.has(item.key);
  const td=node('td');td.colSpan=9;
  td.append(node('p','helper-text',`${item.participant} · ${selectionLabel(item)} · ${item.best.termsLabel||item.settlement}. Fair prices use proportional margin removal, not a winning forecast.`));
  const table=node('table','ranked-table'),head=node('tr');
  for(const value of ['Book','Price','Break-even','Fair (no-vig)','Book margin','Updated'])head.append(node('th','',value));table.append(head);
  for(const quote of item.ranking){
   const row=node('tr');
   const fairQuote=quote.noVigProbability==null?'Unavailable':`${usPrice(Math.round(quote.noVigPrice))} · ${(100*quote.noVigProbability).toFixed(2)}%`;
   for(const value of [quote.bookmaker,usPrice(quote.price),`${(100*quote.implied).toFixed(2)}%`,fairQuote,quote.bookOverround==null?'—':`${(100*quote.bookOverround).toFixed(2)}%`,quote.updatedAt?localStart(quote.updatedAt):'Unknown'])row.append(node('td','',value));table.append(row);
  }
  td.append(table);detail.append(td);button.addEventListener('click',()=>{detail.hidden=!detail.hidden;button.setAttribute('aria-expanded',String(!detail.hidden));});
  if(comboQuoteAllowed(item.best)){
   const add=node('button','combo-quote-add','+ Combo');add.type='button';add.setAttribute('aria-label',`Add ${item.participant} ${selectionLabel(item)} to combo`);
   add.addEventListener('click',()=>addQuoteToCombo(item.best,{participant:item.participant,market:item.market,line:item.point,side:item.side}));cell.append(add);
  }
  body.append(tr,detail);
 }
}
function renderPriceCards(rows){
 const box=$('price-cards');box.replaceChildren();
 for(const [index,item] of rows.slice(0,80).entries()){
  const card=node('article','price-shopping-card quote-'+item.best.age.status),head=node('div','price-shopping-head'),identity=node('div'),price=node('strong','shopping-price',usPrice(item.best.price));
  identity.append(node('small','',`#${index+1} · ${marketLabel(state.sport,item.market)}`),node('h4','',item.participant));head.append(identity,price);card.append(head,node('p','selection-chip '+item.side,selectionLabel(item)));
  const books=node('div','book-price-chips');for(const q of item.ranking.slice(0,5))books.append(node('span',q===item.best?'best-book':'',`${q.bookmaker} ${usPrice(q.price)}`));card.append(books);
  const meta=node('div','price-shopping-meta');meta.append(node('span','',`${item.providers} ${item.providers===1?'book':'books'} · ${item.best.age.status}`),node('strong','',item.advantage==null?'One quote':`${percentagePoints(item.advantage)} price gap`));card.append(meta,node('small','snapshot-source',`Best quote: ${item.best.updatedAt?localStart(item.best.updatedAt):'unknown time'} · ${item.best.termsLabel||item.settlement}`));
  if(['stale','unknown'].includes(item.best.age.status))card.append(node('small','quote-warning',`${item.best.age.label} · snapshot availability unverified`));
  const detail=node('details','shopping-details');detail.append(node('summary','','All quotes & fair price'));detail.append(node('p','helper-text',item.noVigConsensus==null?'No synchronized complete same-book market available for a fair price.':`Proportional no-vig consensus: ${usPrice(Math.round(item.noVigPrice))} (${(100*item.noVigConsensus).toFixed(1)}%), ${item.noVigBooks} books. This is market pricing, not a forecast.`));
  for(const q of item.ranking)detail.append(node('p','helper-text',`${q.bookmaker} · ${usPrice(q.price)} · ${q.age.status} · ${q.updatedAt?localStart(q.updatedAt):'unknown time'}`));card.append(detail);
  if(comboQuoteAllowed(item.best)){const add=node('button','combo-quote-add','＋ Add to NBA combo');add.type='button';add.addEventListener('click',()=>addQuoteToCombo(item.best,{participant:item.participant,market:item.market,line:item.point,side:item.side}));card.append(add);}box.append(card);
 }
 if(!rows.length)box.append(node('p','helper-text','No eligible prices match these filters.'));
}
function comboQuoteAllowed(quote){return latestOdds?.sport==='NBA'&&(quote.market!=='h2h'||(quote.providerSettlement||quote.settlement)==='h2h:2-way');}
function displayOdds(){
 const search=$('odds-player-search').value,sort=$('odds-sort').value;
 const rows=filterBestOdds([...allComparisons],{search,side:sort==='over'||sort==='under'?sort:'both',sort:sort==='over'||sort==='under'?'price':'player'});
 $('odds-results').replaceChildren();text('odds-count',`${rows.length} eligible contracts · showing up to 48`);
 const grid=node('div','odds-card-grid');
 for(const offer of rows.slice(0,48)){
  const card=node('article','odds-card');
  card.append(node('h4','',offer.participant),node('p','odds-line',`${marketLabel(state.sport,offer.market)} · ${selectionLabel(offer)}`));
  card.append(node('strong','market-best-price',usPrice(offer.best.price)),node('p','helper-text',`${offer.best.bookmaker} · ${offer.best.age.label} · ${offer.providers} returned books`));
  if(offer.market==='h2h')card.append(node('p','helper-text',(offer.best.providerSettlement||offer.settlement)==='h2h:3-way'?'Three-way result · Draw included':'Two-way moneyline · verify tie/overtime rules'));
  if(offer.noVigConsensus!==null)card.append(node('p','helper-text',`No-vig fair price ${usPrice(Math.round(offer.noVigPrice))} · ${(100*offer.noVigConsensus).toFixed(1)}% market estimate (${offer.noVigBooks} complete books).`));
  if(offer.bestLineAtPrice)card.append(node('p','market-line-badge',`Best threshold among returned lines priced ${usPrice(offer.best.price)}`));
  const metric=MARKET_TO_STAT[offer.market],history=metric&&findUniqueByName(state.rows.filter(r=>r.sport===state.sport&&r.type==='player'&&r.stat===metric),offer.participant);
  if(history){
   const analyze=node('button','apply-line','Analyze this line');analyze.type='button';
   analyze.addEventListener('click',()=>{state.mode='player';state.entity=history.name;state.direction=offer.side;updateSelections(history.name,metric,false);state.target=offer.point;$('target-input').value=state.target;updateAnalysis();workspaces.go('analyzer');});card.append(analyze);
  }
  if(comboQuoteAllowed(offer.best)){
   const add=node('button','combo-quote-add',`+ ${selectionLabel(offer)} to combo`);add.type='button';add.setAttribute('aria-label',`Add ${offer.participant} ${selectionLabel(offer)} to NBA combo`);
   add.addEventListener('click',()=>addQuoteToCombo(offer.best,{participant:offer.participant,market:offer.market,line:offer.point,side:offer.side}));card.append(add);
  }
  grid.append(card);
 }
 $('odds-results').append(grid);
}
function renderMarketMapping(){
 const body=$('market-mapping-body');body.replaceChildren();
 const books=new Map();for(const q of latestOdds.outcomes){if(!books.has(q.bookmakerKey))books.set(q.bookmakerKey,[]);books.get(q.bookmakerKey).push(q);}
 for(const [key,quotes] of [...books].slice(0,60)){
  const row=node('tr'),fresh=quotes.filter(q=>['recent','aging'].includes(quoteAge(q.updatedAt).status)).length;
  for(const value of [quotes[0].bookmaker,key,latestOdds.market,marketLabel(state.sport,latestOdds.market),quotes.length,`${fresh} timed ≤20m`,[...new Set(quotes.map(q=>q.settlement))].join(', ')])row.append(node('td','',value));body.append(row);
 }
 $('market-mapping').hidden=false;
}
function saveDownload(contents,filename,type='text/csv;charset=utf-8'){
 const url=URL.createObjectURL(new Blob([contents],{type}));const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function onSportChange(sport,{demo=false}={}) {
  state.exampleMode=demo;
  if(!SPORT_KEYS[sport])return;
  ++rosterToken;++eventsToken;eventsLoading=false;++scheduleToken;
  pendingPlayerRestore=null;preferenceWritesEnabled=true;clearSearch();
  ++liveLogsToken;state.requestedPlayerKey='';if(state.dataMode==='live')switchToImportedOrDemo();
  text('live-logs-status',`Switch to Player to automatically load ${sport} athlete game logs. Availability depends on public league data sources and ESPN fallback.`);
  state.sport=sport;state.teamCode=TEAMS[sport].find(t=>t.code==='CHI')?.code||TEAMS[sport].find(t=>t.code==='CHC')?.code||TEAMS[sport][0].code;state.entity='';state.stat='';
  teamResearchView.setSport(sport);
  updateMarketOptions();
  updateSelections(null,null);
  fetchSchedule();
  if(state.mode==='player')loadRoster();
  oddsGamePicker.clear('Select a matchup');clearOddsView();
  if(state.connected){apiMessage('Loading upcoming games',`Checking available ${sport} matchups.`);fetchEvents();}
  else apiMessage('Connect real sportsbook lines','Save your API key in the connection form to load upcoming games and bookmaker prices.');
}
function initBookmakerFilter(){
 sourcePicker=initSourcePicker({select:$('bookmaker-preset'),custom:$('bookmaker-custom'),choices:$('bookmaker-options'),note:$('bookmaker-note'),summary:$('bookmaker-summary'),onChange:()=>{clearOddsView();apiMessage('Price source selected','Choose a matchup and market, then select Get current odds to request your chosen sites.');}});
 $('bookmaker-polymarket').addEventListener('click',()=>sourcePicker.set({preset:'custom:polymarket',keys:['polymarket']}));
 $('bookmaker-popular').addEventListener('click',()=>sourcePicker.set({preset:'custom',keys:['draftkings','fanduel','betmgm']}));
}
function configureEvents() {
  $('sport-tabs').addEventListener('click',e=>{const button=e.target.closest('button[data-sport]');if(button)onSportChange(button.dataset.sport);});
  $('mode-switch').addEventListener('click',e=>{const button=e.target.closest('button[data-mode]');if(!button)return;++rosterToken;++liveLogsToken;state.requestedPlayerKey='';if(state.dataMode==='live')switchToImportedOrDemo();pendingPlayerRestore=null;preferenceWritesEnabled=true;clearSearch();state.exampleMode=false;state.mode=button.dataset.mode;if(state.mode==='team')text('live-logs-status','Loading verified completed team scores. Additional team metrics can be imported through CSV.');state.entity='';state.stat='';updateSelections(null,null);if(state.mode==='player')loadRoster();});
  $('team-select').addEventListener('change',e=>{++liveLogsToken;state.requestedPlayerKey='';if(state.dataMode==='live')switchToImportedOrDemo();state.teamCode=e.target.value;state.entity='';state.stat='';clearSearch();loadRoster();});
  $('refresh-roster').addEventListener('click',()=>loadRoster(true));
  $('entity-search').addEventListener('input',refreshEntityOptions);
  $('clear-entity-search').addEventListener('click',()=>{clearSearch();refreshEntityOptions();$('entity-search').focus();});
  document.addEventListener('keydown',event=>{
    if(event.key!=='/'||event.ctrlKey||event.metaKey||event.altKey||event.target.closest('input,select,textarea,[contenteditable="true"]')||document.querySelector('dialog[open]'))return;
    event.preventDefault();workspaces.go('analyzer');$('entity-search').focus();
  });
  $('entity-select').addEventListener('change',e=>{++liveLogsToken;state.requestedPlayerKey='';if(state.dataMode==='live')switchToImportedOrDemo();state.exampleMode=false;state.entity=e.target.value;state.stat='';clearSearch();updateSelections(e.target.value,null);});
  $('stat-select').addEventListener('change',e=>{state.stat=e.target.value;state.target=defaultTarget(state.sport,state.mode,state.stat);$('target-input').value=state.target;updateAnalysis();});
  $('target-input').addEventListener('input',e=>{const num=Number(e.target.value);if(!Number.isFinite(num)||e.target.value==='')return;state.target=Math.max(0,num);updateAnalysis();});
  $('target-input').addEventListener('blur',e=>{e.target.value=state.target;});
  $('line-minus').addEventListener('click',()=>{state.target=Math.max(0,Math.round((state.target-lineIncrement)*100)/100);$('target-input').value=state.target;updateAnalysis();});
  $('line-plus').addEventListener('click',()=>{state.target=Math.round((state.target+lineIncrement)*100)/100;$('target-input').value=state.target;updateAnalysis();});
  $('line-step').value=String(lineIncrement);$('target-input').step=String(lineIncrement);
  $('line-step').addEventListener('change',e=>{const amount=Number(e.target.value);if(![.5,1,5].includes(amount))return;lineIncrement=amount;$('target-input').step=String(amount);try{localStorage.setItem(LINE_STEP_KEY,String(amount));}catch{};});
  $('direction-switch').addEventListener('click',e=>{const button=e.target.closest('button[data-direction]');if(!button)return;state.direction=button.dataset.direction;selected('direction-switch','direction',state.direction);updateAnalysis();});
  $('window-switch').addEventListener('click',e=>{const button=e.target.closest('button[data-window]');if(!button)return;state.window=button.dataset.window;selected('window-switch','window',state.window);updateAnalysis();});
  $('market-select').addEventListener('change',savePreferences);
  $('copy-analysis').addEventListener('click',async()=>{
    const summary=summarize(shownRows(),state.target,state.direction);
    const report=summaryText({sport:state.sport,mode:state.mode,entity:state.entity,stat:statName(state.stat||'stat'),direction:state.direction,target:state.target,window:state.window,summary,isDemo:state.isDemo,dataMode:state.dataMode});
    try{await navigator.clipboard.writeText(report);text('analysis-action-result','✓ Analysis summary copied, including its data-source disclaimer.');}
    catch {const area=node('textarea');area.value=report;area.style.cssText='position:fixed;top:-1000px';document.body.append(area);area.select();const copied=document.execCommand('copy');area.remove();text('analysis-action-result',copied?'✓ Summary copied.':'Clipboard blocked. Please use a browser that allows local clipboard access.');}
  });
  $('analysis-combo-prepare').addEventListener('click',()=>{
    if(state.sport!=='NBA'||!state.entity)return;
    comboBuilder.prepare({sport:'NBA',participant:state.entity,market:analysisComboMarket(),side:state.direction,line:state.target,source:'analysis'});
  });
  $('reset-analysis').addEventListener('click',()=>{
    state.window='10';state.direction='over';state.target=defaultTarget(state.sport,state.mode,state.stat);$('target-input').value=state.target;
    selected('window-switch','window','10');selected('direction-switch','direction','over');updateAnalysis();
    text('analysis-action-result','✓ Over / Last 10 / default target restored. Team, player, imported data and key were kept.');
  });
  $('export-logs').addEventListener('click',()=>{
    const rows=shownRows();if(state.isDemo||!rows.length){text('analysis-action-result','Load real game logs or import CSV before exporting.');return;}
    const csv=rowsToCSV(rows);const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=`pogepicks-${state.sport.toLowerCase()}-${state.stat||'stats'}-${state.window==='all'?'all':`l${state.window}`}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
    text('analysis-action-result',`✓ Exported ${rows.length} real game-log rows.`);
  });
  $('refresh-player-logs').addEventListener('click',()=>loadLiveLogs(true));
  $('source-center-refresh-btn').addEventListener('click',()=>loadLiveLogs(true));
  $('copy-data-report').addEventListener('click',async()=>{
    const meta=state.liveMeta;if(!meta?.health)return;
    const h=meta.health;const summary=[`PogePicks v${VERSION} · Data source audit`,`${state.sport} · ${state.entity} · ${meta.source}`,`Status: ${meta.sourceState} · Downloaded: ${meta.retrievedAt}`,`Completed games: ${h.games} · Latest game: ${h.latestGame||'none'}`,`Excluded rows: ${h.rejectedRows}`, ...h.coverage.map(x=>`${statName(x.stat)}: ${x.games}/${x.totalGames} games (${x.percent}%)`),`Missing categories: ${h.missingStatCategories.join(', ')||'none'}`,`Warnings: ${meta.warning||'none'}`,'Descriptive source quality, NOT a next-game probability estimate.'].join('\n');
    text('source-health-summary',await copyPlainText(summary)?'✓ Data quality report copied.':'Clipboard permission unavailable.');
  });
  $('add-to-compare').addEventListener('click',addComparisonSnapshot);
  $('clear-comparison').addEventListener('click',()=>{comparisonTray=[];persistComparison();renderCompareTray();text('compare-feedback','Comparison cleared.');});
  $('jump-to-research').addEventListener('click',()=>workspaces.go('research'));
  $('reset-context').addEventListener('click',()=>{state.split='all';state.opponent='all';$('split-select').value='all';$('research-opponent').value='';$('projection-factor').value='1';updateAnalysis();text('context-reset-state','✓ Location, opponent, and projection scenario reset.');});
  $('research-opponent').addEventListener('change',e=>{state.opponent=e.target.value||'all';renderResearch();studio.update();});
  $('projection-factor').addEventListener('change',renderMatchupProjection);
  $('split-select').addEventListener('change',e=>{state.split=e.target.value;updateAnalysis();});
  $('watch-current').addEventListener('click',()=>{
   if(!state.entity||!state.stat)return;
   const item={sport:state.sport,team:state.teamCode,entity:state.entity,stat:state.stat,target:state.target,direction:state.direction,addedAt:new Date().toISOString()};
   watchlist=addWatchItem(watchlist,item);persistWatchlist();renderWatchlist();text('watchlist-state','✓ Saved on this browser.');
  });
  $('download-backtest').addEventListener('click',()=>{
   const res=rollingBacktest(matchingRows(),state.target,state.direction,{minTrain:10});
   const data=['date,predicted,actual',...res.predictions.map(x=>`${x.date},${x.predicted.toFixed(6)},${x.actual}`)].join('\r\n');
   const url=URL.createObjectURL(new Blob([data],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='pogepicks-walkforward-backtest.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  $('fetch-events').addEventListener('click',()=>fetchEvents(true));
  $('refresh-schedule').addEventListener('click',()=>fetchSchedule(true));
  $('fetch-odds').addEventListener('click',()=>fetchOdds(true));
  initBookmakerFilter();
  $('odds-player-search').addEventListener('input',renderOddsView);
  $('odds-sort').addEventListener('change',renderOddsView);
  $('hide-stale').addEventListener('change',renderOddsView);
  $('best-side-filter').addEventListener('change',renderBestOdds);
  $('best-sort-filter').addEventListener('change',renderBestOdds);
  $('export-best-odds').addEventListener('click',()=>{if(!latestOdds)return;saveDownload(comparisonCsv(selectedComparisons(),{sport:state.sport,marketLabel:marketLabel(state.sport,latestOdds.market)}),'pogepicks-market-intelligence-v1.9.1.csv');text('best-odds-action','✓ Exported ranked, exact-line odds to CSV.');});
  $('copy-best-odds').addEventListener('click',async()=>{const rows=selectedComparisons().slice(0,60),t=['PogePicks · Selected best-odds lines (same prop and side)',...rows.map(r=>`${r.participant} | ${marketLabel(state.sport,r.market)} ${selectionLabel(r)} | ${cap(r.side)} | ${r.best.bookmaker} ${usPrice(r.best.price)} | ${(r.best.implied*100).toFixed(1)}% break-even | ${percentagePoints(r.advantage)} better than worst | ${r.providers} books`),'Prices are provider snapshots and can change. Advantage refers only to price, not predictive edge.'].join('\n');text('best-odds-action',await copyPlainText(t)?'✓ Comparison copied.':'Clipboard is unavailable.');});
  $('clear-odds-search').addEventListener('click',()=>{$('odds-player-search').value='';renderOddsView();$('odds-player-search').focus();});

  $('market-select').addEventListener('change',()=>{clearOddsView();savePreferences();});
  $('check-connection').addEventListener('click',()=>checkStatus(true));
  $('key-toggle').addEventListener('click',()=>{
    const input=$('api-key-input'),show=input.type==='password';
    input.type=show?'text':'password';
    text('key-toggle',show?'Hide':'Show');
    $('key-toggle').setAttribute('aria-pressed',String(show));
  });
  $('key-form').addEventListener('submit',async event=>{
    event.preventDefault();
    const key=$('api-key-input').value.trim();
    if(!key){text('key-result','Enter your personal The Odds API key first.');return;}
    $('key-save').disabled=true;text('key-save','Saving…');
    try {
      const r=await fetch('/api/configure',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key})});
      const result=await r.json();
      if(!r.ok)throw Error(result.error||`HTTP ${r.status}`);
      $('api-key-input').value='';$('api-key-input').type='password';text('key-toggle','Show');
      text('key-result', result.verified?'✓ Key saved and verified. Upcoming matchups can now load.':'Key saved, but verification failed: '+result.message);
      await checkStatus(true);
    } catch(err){text('key-result',`Could not connect: ${err.message}`);}
    finally{$('key-save').disabled=false;text('key-save','Save & verify');}
  });
  $('key-remove').addEventListener('click',async()=>{
    if(!confirm('Remove the saved API key for all PogePicks releases using this computer account?'))return;
    $('key-remove').disabled=true;
    try {
      const r=await fetch('/api/configure',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'clear'})});
      const result=await r.json();if(!r.ok)throw Error(result.error||`HTTP ${r.status}`);
      $('api-key-input').value='';text('key-result',result.message);await checkStatus(true);
      oddsGamePicker.clear('Connect an API key to load events');$('odds-results').replaceChildren();$('odds-footer').hidden=true;
    }catch(err){text('key-result',`Could not remove key: ${err.message}`);}
    finally{$('key-remove').disabled=false;}
  });
  $('upload-btn').addEventListener('click',()=>$('csv-file').click());
  $('csv-file').addEventListener('change',async e=>{
    const file=e.target.files?.[0];if(!file)return;
    if(file.size>1200000){text('import-result','File too large; maximum 1.2 MB.');return;}
    try {const rows=importGameLogs(await file.text());if(!rows.length)throw Error('The CSV file has no data rows.');
      ++liveLogsToken;state.requestedPlayerKey='';state.rows=rows;state.importRows=rows;state.isDemo=false;state.dataMode='import';state.liveMeta=null;
      try{localStorage.setItem(storeKey,JSON.stringify(rows));}catch{/* storage may be unavailable */}
      const first=rows[0];state.mode=first.type;
      onSportChange(first.sport);
      if(first.type==='player'){const team=TEAMS[first.sport].find(t=>t.code===first.team.toUpperCase()||t.name===first.team);if(team)state.teamCode=team.code;updateTeamFilter();loadRoster();}
      updateSelections(first.name,first.stat);
      text('import-result',`✓ Imported ${rows.length.toLocaleString()} stat rows from “${file.name}”. This replaces the demo data.`);
    }catch(error){text('import-result',`Error: ${error.message}`);}
    finally{e.target.value='';}
  });
  $('reset-btn').addEventListener('click',()=>{++liveLogsToken;state.requestedPlayerKey='';state.rows=[];state.importRows=[];state.isDemo=true;state.dataMode='demo';state.liveMeta=null;try{localStorage.removeItem(storeKey);}catch{}state.sport='NBA';state.mode='team';onSportChange('NBA',{demo:true});text('import-result','Simulated examples restored. No fictional franchises or fake athlete names are added.');});
  $('sample-csv-btn').addEventListener('click',()=>{
    const csv=['sport,type,name,team,opponent,date,stat,value','NBA,player,Sample Athlete,CHI,BOS,2026-10-25,points,27','NBA,player,Sample Athlete,CHI,BOS,2026-10-25,rebounds,8','NBA,player,Sample Athlete,CHI,BOS,2026-10-25,assists,6','NBA,player,Sample Athlete,CHI,NYK,2026-10-23,points,22','NBA,player,Sample Athlete,CHI,NYK,2026-10-23,rebounds,11','NBA,player,Sample Athlete,CHI,NYK,2026-10-23,assists,5','NBA,team,Chicago Bulls,CHI,BOS,2026-10-25,points,113'].join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='pogepicks-example.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);
  });
}
function initReleaseNotes() {
  text('sidebar-version',`v${VERSION} · local starter`);
  text('top-version',`v${VERSION}`);
  text('footer-version',`v${VERSION}`);
  text('release-version',`v${VERSION}`);
  text('release-date','October 28, 2026');
  const list=$('release-changes');list.replaceChildren();
  for(const release of recentReleases(RELEASES,VERSION)) {
    const li=node('li','release-group');li.append(node('h3','',`v${release.version}`));
    const ul=node('ul');for(const change of release.changes)ul.append(node('li','',change));li.append(ul);list.append(li);
    const preview=node('details','release-preview'),summary=node('summary','',`v${release.version} · ${release.version===VERSION?'Current release':'Previous release'}`);preview.append(summary);
    const previewList=node('ul');for(const change of release.changes)previewList.append(node('li','',change));preview.append(previewList);$('overview-release-notes').append(preview);
  }
  const dialog=$('release-dialog');
  const dismiss=()=>{if(dialog.open)dialog.close();try{localStorage.setItem(`pogepicks_seen_v${VERSION}`,'1');}catch{}};
  $('release-dismiss').addEventListener('click',dismiss);
  document.querySelectorAll('[data-show-release]').forEach(button=>button.addEventListener('click',()=>dialog.showModal()));
  dialog.addEventListener('close',()=>{try{localStorage.setItem(`pogepicks_seen_v${VERSION}`,'1');}catch{}});
  let seen=false;try{seen=localStorage.getItem(`pogepicks_seen_v${VERSION}`)==='1';}catch{}
  if(!seen) dialog.showModal();
}
// Optional data-provider settings; never send keys to the browser after save.
async function refreshRealtimeKeyStatus(){
 try{const status=await request('/api/status');
  text('credential-storage-status',status.credentialStorage?.warning||'API keys save privately for this computer and user account and are reused across releases. They are never stored in your browser.');
  const service=status.dataService||{};
  const auth=status.realtimeAuth||{};
  const message=!status.realtimeConfigured?'No Realtime Sports API key saved. Free public league sources remain active.':auth.verified?`✓ Realtime Sports API key VERIFIED. Last successful player sync: ${service.lastSuccess?new Date(service.lastSuccess).toLocaleString():'not yet tested'}; player data coverage varies.`:auth.code==='AUTH_REJECTED'?'Provider rejected the key (401). Check your Realtime Sports API account; public fallback remains available.':auth.code==='RATE_LIMITED'?'Provider quota exceeded. This does not mean the key is invalid.':'Key saved; provider authentication not verified. Click Test connection to learn why.';
  text('realtime-key-status',message);
 }
 catch{ text('realtime-key-status','Could not check local server status.');}
}
$('realtime-key-form')?.addEventListener('submit',async event=>{
 event.preventDefault();const key=$('realtime-key-input').value.trim();
 if(!key){text('realtime-key-status','Enter your developer API key first.');return;}
 text('realtime-key-status','Saving key on this computer…');
 try{const response=await fetch('/api/realtime-configure',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key})});const result=await response.json();if(!response.ok)throw Error(result.error||'Could not save key');$('realtime-key-input').value='';state.requestedPlayerKey='';text('realtime-key-status',result.message);text('realtime-test-detail',result.verified?'Authentication passed. This does not guarantee particular player stats or current game availability.':result.code?`Diagnostic: ${result.code}. Public league feeds remain available.`:'');await refreshRealtimeKeyStatus();}
 catch(error){text('realtime-key-status',`Setup failed: ${error.message}`);}
});
$('realtime-key-test')?.addEventListener('click',async()=>{
 const btn=$('realtime-key-test');btn.disabled=true;
 text('realtime-key-status','Testing the saved Realtime Sports API key using the provider sports endpoint…');
 try{const response=await request('/api/realtime-verify');
   text('realtime-key-status',response.message||'No provider response');
   text('realtime-test-detail',response.verified?`✓ VERIFIED · ${response.remaining??'unknown'} API calls remaining${response.limit?` of ${response.limit}`:''} · player game-log coverage checked separately.`:`${response.code||'UNVERIFIED'} · An unavailable provider does not prove your key is wrong.`);
 }catch(error){text('realtime-key-status',`Verification failed: ${error.message}`);}
 finally{btn.disabled=false;}
});
$('realtime-key-clear')?.addEventListener('click',async()=>{
 try{const response=await fetch('/api/realtime-configure',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'clear'})});const result=await response.json();if(!response.ok)throw Error(result.error||'Removal failed');state.requestedPlayerKey='';text('realtime-key-status','Optional key removed. Existing free sources remain enabled.');text('realtime-test-detail','No extra key required for public league feeds.');}
 catch(error){text('realtime-key-status',`Could not remove key: ${error.message}`);}
});
void refreshRealtimeKeyStatus();
let researchSettingsSignature='';
const workbench=initWorkbench({getMarket:()=>latestOdds,navigate:target=>workspaces.go(target),onChange:()=>{if(latestOdds)renderOddsView();const state=workbench.state,profile=state.profiles.find(p=>p.id===state.activeProfileId)||null,signature=JSON.stringify([profile,state.rules,state.preferences?.strictRules,state.preferences?.ruleReviewDays]);if(signature!==researchSettingsSignature){researchSettingsSignature=signature;document.dispatchEvent(new CustomEvent('pogepicks:researchsettingschange',{detail:{profile}}));}},onMarketResponse:response=>{if(latestOdds&&response.event.id===latestOdds.eventId&&response.market===latestOdds.market&&response.selectionId===latestOdds.books&&response.outcomes.every(q=>q.sport===latestOdds.sport)){latestOdds.outcomes=response.outcomes;renderOddsView();}},onApplyProfile:profile=>{
 const known=profile.books.filter(key=>BOOKMAKERS.some(book=>book.key===key));sourcePicker.set({preset:known.length&&known.length<=10&&known.length===profile.books.length?(known.length===1?'custom:'+known[0]:'custom'):profile.region,keys:known.slice(0,10)});clearOddsView();workspaces.go('odds');apiMessage('Profile applied','Review your price sources, choose a game and market, then Get current odds. No price request has been made yet.');
}});
const studio=initResearchStudio({getContext:()=>({sport:state.sport,entity:state.entity,stat:state.stat,statLabel:statName(state.stat),target:state.target,direction:state.direction,split:state.dataMode==='live'?state.split:'all',opponent:state.opponent,isDemo:state.isDemo,rows:matchingRows(),source:state.dataMode==='live'?(state.liveMeta?.source||'Verified game logs'):'Imported CSV'}),navigate:target=>workspaces.go(target)});
const historyView=initMarketHistory();
const oddsGamePicker=initGamePicker({day:$('event-day'),select:$('event-select'),note:$('event-days-note'),onChange:()=>clearOddsView()});
const comboBuilder=initComboBuilder({navigate:target=>workspaces.go(target)});
const teamResearchView=initTeamResearch(state.sport,{prepareCombo:value=>comboBuilder.prepare(value)});
ladderView=initMatchupLadder({getLoadedPrice:({player,stat,threshold})=>altPrice([...botPool.values()].flat().filter(o=>o.sportKey==='NBA'),{player,stat,threshold})});
configureEvents();
if(!TEAMS[state.sport].some(t=>t.code===state.teamCode))state.teamCode=TEAMS[state.sport][0].code;
updateMarketOptions(storedPreferences?.market||'');
updateSelections(storedPreferences?.entity||null,storedPreferences?.stat||null,!storedPreferences);
initPickList();
prepareGeneratorSections();
const generatorView=initGenerator();
const baseballView=initGenerator({league:'MLB',prefix:'baseball'});
const hockeyView=initGenerator({league:'NHL',prefix:'hockey'});
const footballView=initGenerator({league:'NFL',prefix:'football'});
const soccerView=initSoccer();
initReading();
initNbaApiView();
initAppearance();
window.addEventListener('pogepicks:themechange',()=>updateAnalysis());
initReleaseNotes();
renderWatchlist();
renderCompareTray();
renderDataCenter();
if(state.mode==='player')loadRoster();else{preferenceWritesEnabled=true;savePreferences();}
fetchSchedule();checkStatus();
const workspaces=initWorkspace();
initGameRefresh({getPage:()=>workspaces.active,refreshGames:async()=>workspaces.active==='soccer'?soccerView.refreshGames({background:true}):workspaces.active==='football'?footballView.refreshGames({background:true}):workspaces.active==='generator'?generatorView.refreshGames({background:true}):workspaces.active==='baseball'?baseballView.refreshGames({background:true}):workspaces.active==='hockey'?hockeyView.refreshGames({background:true}):(await Promise.all([fetchSchedule(false,{background:true}),state.connected?fetchEvents(false,{background:true}):true])).every(r=>r!==false),refreshScores:()=>workspaces.active==='teams'?teamResearchView.refresh():state.mode==='team'&&state.dataMode==='live'&&!$('refresh-player-logs').disabled?loadLiveLogs(true):Promise.resolve()});

setInterval(()=>{if(latestOdds&&!document.hidden&&workspaces.active==='odds')renderOddsView();},60_000);

initParlayBot({
 getPool:()=>[...botPool.values()].flat().filter(o=>o.sportKey==='NBA'),
 addLeg:c=>comboBuilder.add({sport:'NBA',participant:c.participant,market:c.market,line:c.point,side:c.side,price:c.price,eventId:c.eventId,eventLabel:c.eventLabel,bookmaker:c.bookmaker,quotedAt:c.updatedAt||'',source:'odds'})
});

edgeFinder=initEdgeFinder({getPool:()=>[...botPool.values()].flat().filter(o=>o.sportKey==='NBA')});
window.addEventListener('pogepicks:lab-tab',event=>{if(event.detail?.tab==='edges')edgeFinder.render();});

/* The slate's "Prices from" menu shares the Line shopping source choice, so the two never disagree. */
function syncSlateSource(){
 const raw=selectedBooks(),menu=$('slate-source'),note=$('slate-source-note');if(!menu)return;
 if(['us','us_ex','all_us'].includes(raw)){menu.value=raw;note.hidden=true;return;}
 menu.value='';const single=!raw.includes(',')&&!['us','us_ex','all_us'].includes(raw);
 note.hidden=false;note.textContent=single?'Only one price source is selected, so price edges cannot be measured and the bot can only list the most likely legs. Choose US sportsbooks.':'A custom set of sources is selected. Choose US sportsbooks for the widest comparison.';
}
$('slate-source')?.addEventListener('change',event=>{const preset=event.target.value;if(preset)sourcePicker.set({preset,keys:[]});syncSlateSource();});
document.addEventListener('pogepicks:sourceschange',syncSlateSource);syncSlateSource();

const pickLab=initLab({getPool:()=>[...botPool.values()].flat().filter(o=>o.sportKey==='NBA')});pickLab.render();
window.addEventListener('pogepicks:workspace',event=>{if(event.detail?.workspace==='lab')pickLab.render();});

const bulkOdds=initBulkOdds({
 getGames:()=>oddsGamePicker.availableGames,ensureGames:()=>fetchEvents(true),dayOf:when=>gameDayKey(when),
 getSport:()=>state.sport,getCatalog:()=>MARKET_CATALOG[state.sport]||{},labels:Object.fromEntries(Object.values(MARKET_CATALOG).flatMap(c=>Object.entries(c).map(([k,v])=>[k,typeof v==='string'?v:v?.label||k]))),
 canRun:()=>state.connected&&!oddsLoading,runOne:fetchOddsFor,ingest:ingestBulk,
 afterRun:()=>{edgeFinder?.render();ladderView?.render(ladderContext());return [...botPool.values()].flat().filter(o=>o.sportKey===state.sport).length;}
});
$('event-day').addEventListener('change',()=>bulkOdds.describe());$('event-select').addEventListener('change',()=>bulkOdds.describe());

const nbaGames=initNbaGames();
window.addEventListener('pogepicks:workspace',event=>{if(event.detail?.workspace==='games')nbaGames.open();});
