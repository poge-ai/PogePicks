import {TEAMS,teamFor} from './teams.mjs';
import {SCORE_UNITS,TEAM_LINES,TOTAL_LINES,filterTeamGames,scoreSummary,headToHeadGames} from './team-research.mjs';

export function initTeamResearch(initialSport='NBA',{prepareCombo}={}){
  const $=id=>document.getElementById(id);
  let sport=initialSport,data=[null,null],failures=[],token=0,controller=null;
  const fmt=value=>Number.isFinite(value)?value.toFixed(1):'—';
  const txt=(id,value)=>{$(id).textContent=value;};
  const element=(tag,value,className)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(className)e.className=className;return e;};
  const settings=()=>({window:$('team-history-window').value,location:$('team-history-location').value,seasonType:$('team-history-season').value,
    market:$('team-history-market').value,line:$('team-history-line').value.trim()===''?NaN:Number($('team-history-line').value)});
  function choices(select,teams,selected){
    select.replaceChildren(...teams.map(team=>{const option=element('option',team.name);option.value=team.code;return option;}));
    select.value=selected;
  }
  function clear(message){
    ++token;controller?.abort();data=[null,null];failures=[];
    $('team-history-load').disabled=false;$('team-history-refresh').disabled=true;
    txt('team-history-status',message);render();
  }
  function setSport(next){
    sport=next;
    const own=TEAMS[sport].find(t=>['CHI','CHC'].includes(t.code))||TEAMS[sport][0];
    const opponents=TEAMS[sport].filter(t=>t.code!==own.code);
    choices($('team-history-team'),TEAMS[sport],own.code);
    choices($('team-history-opponent'),opponents,(opponents.find(t=>t.code==='BOS')||opponents[0]).code);
    txt('team-history-league',sport);
    $('team-combo-actions').hidden=sport!=='NBA';
    $('team-history-line').value=$('team-history-market').value==='total'?TOTAL_LINES[sport]:TEAM_LINES[sport];
    clear('Choose two teams, then load their completed scores. No API key required.');
  }
  function selectedNames(){return [teamFor(sport,$('team-history-team').value),teamFor(sport,$('team-history-opponent').value)];}
  function counts(summary){
    if(!summary.lineValid)return 'Enter a valid line to compare past scores.';
    return `Over ${summary.over} · Under ${summary.under} · Push ${summary.pushes} · ${summary.decided} decided games${summary.overRate===null?'':` · Over ${(summary.overRate*100).toFixed(0)}% / Under ${(summary.underRate*100).toFixed(0)}% of decided games`}.`;
  }
  function drawSummary(id,games,name,options){
    const box=$(id);box.replaceChildren();
    box.append(element('h3',name));
    if(games===null){box.append(element('p','Load completed scores to see this team’s history.','helper-text'));return;}
    const summary=scoreSummary(games,options);
    box.append(element('p',`${summary.games} games · ${summary.wins}W–${summary.losses}L${summary.ties?`–${summary.ties}T`:''}`,'helper-text'));
    const metrics=element('div',undefined,'team-score-metrics');
    for(const [label,value] of [['Scored / game',summary.scored],['Allowed / game',summary.allowed],['Combined / game',summary.total]]){
      const item=element('div');item.append(element('span',label),element('strong',fmt(value)),element('small',SCORE_UNITS[sport]));metrics.append(item);
    }
    box.append(metrics,element('p',counts(summary),'team-line-summary'));
  }
  function table(id,games,name,options){
    const box=$(id);box.replaceChildren();
    if(!games?.length){box.append(element('p','No completed games available for these filters.','helper-text'));return;}
    const table=element('table',undefined,'team-scores-table');
    table.append(element('caption',`${name} · scores from the named team’s perspective · ${SCORE_UNITS[sport]} · dates in your device timezone`));
    const head=element('thead'),headRow=element('tr');
    for(const label of ['Date','Opponent','Scored','Allowed','Combined','Result','Your line']){const th=element('th',label);th.scope='col';headRow.append(th);}head.append(headRow);table.append(head);
    const body=element('tbody');
    for(const game of games){
      const row=element('tr'),value=options.market==='total'?game.total:game.scoreFor;
      const result=Number.isFinite(options.line)&&options.line>=0?(value>options.line?'Over':value<options.line?'Under':'Push'):'—';
      const date=element('td',new Date(game.startsAt).toLocaleDateString());date.append(element('small',`${game.seasonType===3?'Playoffs':'Regular'} · ${game.finalLabel}`));
      row.append(date);
      for(const cell of [`${game.home===null?'Neutral vs':game.home?'vs':'@'} ${game.opponentName}`,game.scoreFor,game.scoreAgainst,game.total,game.result,result])row.append(element('td',cell));
      body.append(row);
    }
    table.append(body);box.append(table);
  }
  function render(){
    const options=settings(),[team,opponent]=selectedNames();
    const depth=Number($('team-history-depth').value);
    const first=data[0]?filterTeamGames(data[0].games,options):null;
    const second=data[1]?filterTeamGames(data[1].games,options):null;
    txt('team-history-line-label',options.market==='total'?`COMBINED GAME LINE (${SCORE_UNITS[sport].toUpperCase()})`:`TEAM SCORE LINE (${SCORE_UNITS[sport].toUpperCase()})`);
    drawSummary('team-history-summary-a',first,team.name,options);
    drawSummary('team-history-summary-b',second,opponent.name,options);
    table('team-history-table-a',first,team.name,options);table('team-history-table-b',second,opponent.name,options);
    const all=headToHeadGames(data[0]?.games||[],data[1]?.games||[],team.code,opponent.code);
    // H2H uses the full returned history, not only the recent-game window.
    const meetings=filterTeamGames(all,{...options,window:'all'});
    drawSummary('team-history-h2h-summary',data.some(Boolean)?meetings:null,`${team.name} vs ${opponent.name}`,options);
    txt('team-history-h2h-note',!data.some(Boolean)?'Load both teams to compare their past meetings.':meetings.length===0?
      `No meetings found in the requested ${depth}-season history for these filters. This does not mean the teams have never met.${failures.length||data.some(d=>d?.partial)?' Source coverage is incomplete.':''}`:
      `${meetings.length} meetings in the requested ${depth}-season history; showing all matching meetings, independent of the recent-game window.${meetings.length<5?' Small head-to-head sample.':''}${failures.length||data.some(d=>d?.partial)?' Incomplete source coverage may omit meetings.':''}`);
    table('team-history-h2h-table',meetings,`${team.name} head-to-head`,options);
    txt('team-history-filter-note',`Recent tables: ${options.window==='all'?'all returned games':`last ${options.window} games`} after ${options.seasonType==='regular'?'regular-season':'regular-season + playoff'} and ${options.location==='all'?'all-location':options.location} filters. Head-to-head home/away is from ${team.name}’s perspective.`);
    const source=$('team-history-sources');source.replaceChildren();
    data.forEach((d,i)=>{if(d)source.append(element('p',`${i===0?team.name:opponent.name}: ${d.source} · requested seasons ${d.seasons.join(', ')} · latest completed game ${d.latestGame||'none returned'} · fetched ${new Date(d.fetchedAt).toLocaleString()}${d.cached?' · cached (5-minute refresh window)':''} · ${d.excluded} unusable/non-final/exhibition entries excluded.${d.warning?' '+d.warning:''}`));});
  }
  async function load(refresh=false){
    controller?.abort();controller=new AbortController();const signal=controller.signal,requestToken=++token;
    data=[null,null];failures=[];render();
    $('team-history-load').disabled=true;$('team-history-refresh').disabled=true;
    txt('team-history-status','Loading completed scores for both teams…');
    const teams=[$('team-history-team').value,$('team-history-opponent').value],depth=$('team-history-depth').value;
    const results=await Promise.allSettled(teams.map(async team=>{
      const params=new URLSearchParams({sport,team,seasons:depth});if(refresh)params.set('refresh','1');
      const response=await fetch('/api/team-logs?'+params,{signal,headers:{Accept:'application/json'}});
      const payload=await response.json();
      if(!response.ok)throw Error(payload.error||'Team scores unavailable.');
      if(payload.team!==team||payload.sport!==sport||!Array.isArray(payload.games))throw Error('Team score response did not match your selection.');
      return payload;
    }));
    if(requestToken!==token)return;
    results.forEach((r,i)=>{if(r.status==='fulfilled')data[i]=r.value;else failures.push(`${teamFor(sport,teams[i]).name}: ${r.reason.message}`);});
    txt('team-history-status',failures.length?failures.join(' '):`Completed scores loaded for both teams.${data.some(d=>d.partial)?' Some season coverage is incomplete; see source details.':''}`);
    $('team-history-load').disabled=false;$('team-history-refresh').disabled=!data.some(Boolean);render();
  }
  $('team-history-team').addEventListener('change',()=>{
    const previous=$('team-history-opponent').value;
    const teams=TEAMS[sport].filter(t=>t.code!==$('team-history-team').value);
    choices($('team-history-opponent'),teams,teams.some(t=>t.code===previous)?previous:teams[0].code);
    clear('Team changed. Load scores for this matchup.');
  });
  $('team-history-opponent').addEventListener('change',()=>clear('Opponent changed. Load scores for this matchup.'));
  $('team-history-depth').addEventListener('change',()=>clear('History depth changed. Load scores again; older seasons may have different rosters or incomplete coverage.'));
  $('team-history-load').addEventListener('click',()=>void load());
  $('team-history-refresh').addEventListener('click',()=>void load(true));
  for(const id of ['team-history-window','team-history-location','team-history-season'])$(id).addEventListener('change',render);
  $('team-history-market').addEventListener('change',()=>{$('team-history-line').value=$('team-history-market').value==='total'?TOTAL_LINES[sport]:TEAM_LINES[sport];render();});
  $('team-history-line').addEventListener('input',render);
  $('team-combo-prepare').addEventListener('click',()=>{
    if(sport!=='NBA')return;
    const options=settings(),[team,opponent]=selectedNames();
    if(!Number.isFinite(options.line)||options.line<0){txt('team-history-status','Enter a valid line before preparing a combo play.');return;}
    prepareCombo?.({sport,participant:options.market==='total'?`${team.name} vs ${opponent.name}`:team.name,
      market:options.market==='total'?'totals':'team_points',side:$('team-combo-side').value,line:options.line,
      eventLabel:`${team.name} vs ${opponent.name}`,source:'team_research'});
  });
  setSport(initialSport);
  return {setSport,refresh:()=>data.some(Boolean)?load(false):Promise.resolve()};
}
