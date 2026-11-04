import {barChart} from './charts.mjs';

const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
const display=n=>Number.isFinite(n)?Number(n.toFixed(1)).toLocaleString():'—';
const percent=n=>Number.isFinite(n)?(n*100).toFixed(1)+'%':'—';

// A local view of the saved evidence, never a new forecast or a price request.
export function researchGames(candidate,{window=10,venue='all',opponentOnly=false,minMinutes=null}={}){
 const model=candidate.model,chart=new Map((model.chart||[]).map(row=>[row.id,row]));
 const source=Array.isArray(model.evidence)&&model.evidence.length?model.evidence:model.chart||[];
 const rows=source.map(row=>({...chart.get(row.id),...row})).filter(row=>Number.isFinite(row.value))
  .filter(row=>venue==='all'||row.home===(venue==='home'))
  .filter(row=>!opponentOnly||Boolean(model.matchup?.opponentId)&&row.opponentId===model.matchup.opponentId)
  .filter(row=>minMinutes===null||Number.isFinite(row.minutes)&&row.minutes>=minMinutes)
  .sort((a,b)=>a.date.localeCompare(b.date)||String(a.id).localeCompare(String(b.id)))
  .map(row=>({...row,opponent:row.opponent||(/^[a-z]+:[A-Z]{2,4}$/.test(row.opponentId||'')?row.opponentId.split(':')[1]:'Unknown')}));
 return window==='all'?rows:rows.slice(-Number(window));
}

export function researchSummary(rows,line,side){
 let hits=0,pushes=0;
 for(const row of rows){if(row.value===line)pushes++;else if(side==='over'?row.value>line:row.value<line)hits++;}
 const values=rows.map(row=>row.value).sort((a,b)=>a-b),games=values.length,decided=games-pushes;
 return {games,hits,pushes,misses:decided-hits,decided,hitRate:decided?hits/decided:null,
  average:games?values.reduce((sum,n)=>sum+n,0)/games:null,
  median:games?(values[Math.floor((games-1)/2)]+values[Math.floor(games/2)])/2:null};
}

function metric(label,value,note){const box=el('div',undefined,'research-stat');box.append(el('span',label),el('strong',value),el('small',note));return box;}
function panel(title){const box=el('section',undefined,'research-panel');box.append(el('h4',title));return box;}

export function playerResearch(candidate,{label='Statistic',league='NBA'}={}){
 const c=candidate,root=el('div',undefined,'player-research'),main=el('section',undefined,'research-history'),aside=el('aside',undefined,'research-sidebar');
 main.append(el('h4','Game log','research-section-title'));
 const controls=el('div',undefined,'research-history-controls'),windows=el('div',undefined,'research-windows');
 windows.setAttribute('role','group');windows.setAttribute('aria-label','Game history window');
 const state={window:10,venue:'all',opponentOnly:false,minMinutes:null},buttons=[];
 for(const [value,title] of [[5,'L5'],[10,'L10'],[20,'L20'],['all','All loaded']]){
  const button=el('button',title);button.type='button';button.dataset.window=value;button.setAttribute('aria-pressed',String(value===10));
  button.addEventListener('click',()=>{state.window=value;for(const b of buttons)b.setAttribute('aria-pressed',String(b===button));draw();});buttons.push(button);windows.append(button);
 }
 controls.append(windows);
 const venueLabel=el('label','Venue'),venue=el('select');venue.setAttribute('aria-label','Game history venue');
 for(const [value,title] of [['all','All venues'],['home','Home'],['away','Away']]){const option=el('option',title);option.value=value;venue.append(option);}
 venue.addEventListener('change',()=>{state.venue=venue.value;draw();});venueLabel.append(venue);controls.append(venueLabel);
 const opponent=el('button','Head to head','research-opponent');opponent.type='button';opponent.disabled=!c.model.matchup?.opponentId;opponent.setAttribute('aria-pressed','false');
 opponent.title=opponent.disabled?'No verified opponent is attached to this research.':'Only recorded games against the selected opponent';
 opponent.addEventListener('click',()=>{state.opponentOnly=!state.opponentOnly;opponent.setAttribute('aria-pressed',String(state.opponentOnly));draw();});controls.append(opponent);
 if(researchGames(c,{window:'all'}).some(row=>Number.isFinite(row.minutes))){
  const minutesLabel=el('label','Minimum minutes'),minutes=el('input');minutes.type='number';minutes.min='0';minutes.step='any';minutes.placeholder='Any';minutes.setAttribute('aria-label','Minimum recorded minutes');
  minutes.addEventListener('input',()=>{state.minMinutes=minutes.value.trim()===''?null:Number(minutes.value);draw();});minutesLabel.append(minutes);controls.append(minutesLabel);
 }
 main.append(controls);
 const stats=el('div',undefined,'research-history-stats'),caption=el('p',undefined,'research-history-caption');caption.setAttribute('role','status');
 const wrap=el('div',undefined,'generator-chart chart-wrap research-game-chart'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');wrap.append(svg);
 const legend=el('div',undefined,'research-chart-legend');for(const [title,cls] of [['Hit','hit'],['Miss','miss'],['Push','push']])legend.append(el('span',title,'research-key '+cls));
 main.append(stats,caption,wrap,legend,el('p','Filters describe recorded games at this fixed line. The saved model estimate and offered prices do not change.','helper-text'));

 const outcomes=panel('Historical outcomes'),ring=el('div',undefined,'research-outcome-ring'),ringCenter=el('div'),outcomeLegend=el('div',undefined,'research-outcome-legend');
 ringCenter.append(el('strong','—'),el('span','Historical hit rate'));ring.append(ringCenter);outcomes.append(ring,outcomeLegend);aside.append(outcomes);
 const matchup=panel('Matchup context'),nav=el('div',undefined,'research-context-nav'),content=el('div',undefined,'research-context-content');nav.setAttribute('role','group');nav.setAttribute('aria-label','Player matchup context');
 const contextButtons=[];
 function showContext(view){
  content.replaceChildren();
  if(view==='Matchup'){
   const h2h=c.model.matchup?.headToHead;
   content.append(el('p',c.player.opponent?`${c.player.team} vs ${c.player.opponent}`:'Opponent not selected','research-matchup-title'));
   content.append(metric('Head-to-head hit rate',percent(h2h?.hitRate),`${h2h?.games??0} recorded games · ${h2h?.pushes??0} pushes`));
   const location=c.model.context?.location;
   for(const [key,title] of [['home','Home average'],['away','Away average']])content.append(metric(title,display(location?.[key]?.average),`${location?.[key]?.games??0} recorded games · ${label}`));
   content.append(el('p','Historical context only; these samples do not adjust the model.','helper-text'));
  }else if(view==='Defense'){
   const team=c.teamContext?.opponent,recent=team?.windows?.find(w=>w.window===10);
   content.append(el('p',team?.available?`${team.team} · recorded team scoring`:'Opponent team history unavailable','research-matchup-title'));
   const scoreLabel=league==='MLB'?'Runs':league==='NHL'?'Goals':'Points';
   if(team?.available&&recent){content.append(metric(`${scoreLabel} allowed / game`,display(recent.allowed),`${recent.games} recorded games`),metric(`${scoreLabel} scored / game`,display(recent.scored),'Full-game team scores'));
    content.append(el('p',[team.stale?'Offline snapshot':null,team.partial?'Partial history':null,team.source].filter(Boolean).join(' · '),'helper-text'));}
   content.append(el('p','Position defense ranks and court-zone tracking are not supplied by the current feed. Team scores are not a player defensive matchup rating.','helper-text'));
  }else if(view==='Defender'){
   content.append(el('p','Defender tracking unavailable','research-matchup-title'),el('p','The connected history does not identify who guarded this player, matchup possessions or defender-specific efficiency. No defender assignment is inferred.','helper-text'));
  }else{
   content.append(el('p','Availability not verified','research-matchup-title'),el('p',`Latest recorded appearance: ${c.model.latestGame||'unavailable'}. Past appearances do not confirm today’s lineup, injuries or minutes. Check an official team injury report before using this research.`,'helper-text'));
  }
 }
 for(const title of ['Matchup','Defense','Defender','Injuries']){const button=el('button',title);button.type='button';button.setAttribute('aria-pressed',String(title==='Matchup'));button.addEventListener('click',()=>{for(const b of contextButtons)b.setAttribute('aria-pressed',String(b===button));showContext(title);});contextButtons.push(button);nav.append(button);}
 matchup.append(nav,content);showContext('Matchup');aside.append(matchup);
 const opportunity=c.model.context?.opportunity||[];
 if(opportunity.length){const role=panel('Recorded workload');for(const item of opportunity){const row=el('div',undefined,'research-workload-row');row.append(el('span',item.field.replaceAll('_',' ')),el('strong',display(item.recentMean)),el('small',`Recent 3 appearances · prior ${display(item.priorMean)} · ${item.recorded} total records`));role.append(row);}aside.append(role);}
 root.append(main,aside);
 function draw(){
  const rows=researchGames(c,state),summary=researchSummary(rows,c.line,c.side);
  stats.replaceChildren(metric('Historical hit rate',percent(summary.hitRate),`${summary.hits} of ${summary.decided} decided`),metric('Average',display(summary.average),label),metric('Median',display(summary.median),`${summary.pushes} pushes`));
  caption.textContent=`${rows.length} matching games · ${c.side==='over'?'Over':'Under'} ${c.line} ${label} · oldest to newest`;
  barChart(svg,{rows,line:c.line,direction:c.side,label:`${c.player.name} · ${label} · fixed line ${c.line}`});
  const hit=summary.games?summary.hits/summary.games*100:0,miss=summary.games?(summary.hits+summary.misses)/summary.games*100:0;
  ring.style.background=summary.games?`conic-gradient(var(--chart-hit) 0% ${hit}%, var(--chart-miss) ${hit}% ${miss}%, var(--chart-push) ${miss}% 100%)`:'var(--border)';
  ringCenter.querySelector('strong').textContent=percent(summary.hitRate);ring.setAttribute('role','img');ring.setAttribute('aria-label',`${summary.hits} hits, ${summary.misses} misses, ${summary.pushes} pushes across ${summary.games} recorded games`);
  outcomeLegend.replaceChildren();for(const [title,count,cls] of [['Hits',summary.hits,'hit'],['Misses',summary.misses,'miss'],['Pushes',summary.pushes,'push']]){const row=el('div');row.append(el('span',title,'research-key '+cls),el('strong',String(count)));outcomeLegend.append(row);}
 }
 return {element:root,draw};
}
