/** Pick lab: daily board, simulator, tracker and accuracy scorecard. DOM is built with textContent only. */
import {candidatesFrom} from './parlay-bot.mjs';
import {derivedGameRows} from './analytics.mjs';
import {simulateLine} from './simulator.mjs';
import {scoreLine,rankBoard,teamsInLabel,injuryFor,STAT_FOR_MARKET} from './pick-board.mjs';
import {readTracker,writeTracker,addEntry,gradeEntry,voidEntry,summarize,scorecard,profitOf,STATS,MAX_ENTRIES} from './tracker.mjs';
import {createLabData} from './lab-data.mjs';
import {findUniqueByName} from './player-name.mjs';
import {TEAMS} from './teams.mjs';
import {readLines,closingFor,clvOf,clvSummary} from './closing-lines.mjs';
import {americanFairOdds} from './analytics.mjs';
import {impliedProbability} from './research.mjs';
import {teamColor} from './team-colors.mjs';

const STAT_LABEL={points:'Points',rebounds:'Rebounds',assists:'Assists',threes:'3-pointers'};
const BOARD_LIMIT=25,ANALYZE_LIMIT=8;
const pct=(v,d=0)=>v===null||v===undefined?'\u2014':`${(v*100).toFixed(d)}%`;
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};

export function initLab({getPool=()=>[],storage=globalThis.localStorage,data=createLabData(),now=()=>Date.now()}={}){
  const $=id=>document.getElementById(id),root=$('pick-lab');
  if(!root)return {render(){}};
  const el=(tag,value,className)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(className)e.className=className;return e;};
  let tab='board',lines={},entries=readTracker(storage),injuries=null,injuryError='',analyses=new Map(),busy=false,message='';
  const save=()=>{if(!writeTracker(storage,entries))setMessage('Could not save in this browser (storage blocked or full).');};
  const setMessage=m=>{message=m;const n=$('lab-message');if(n)n.textContent=m;};

  const chip=(code,text)=>{const c=el('span',text||code,'team-chip');const col=teamColor(code);if(col)c.style.setProperty('--team',col);return c;};
  function table(headers,rows){
    const t=el('table',undefined,'edge-table'),head=el('tr');for(const h of headers)head.append(el('th',h));
    const thead=el('thead');thead.append(head);t.append(thead);const body=el('tbody');
    for(const cells of rows){const tr=el('tr');for(const c of cells){const td=el('td');if(c instanceof Node)td.append(c);else td.textContent=c??'';tr.append(td);}body.append(tr);}
    t.append(body);const wrap=el('div',undefined,'table-scroller');wrap.append(t);return wrap;
  }
  const button=(label,onClick,className='action-btn outline')=>{const b=el('button',label,className);b.type='button';b.addEventListener('click',onClick);return b;};

  /* ---------- shared: resolve a player and build a simulation ---------- */
  async function resolve(candidate){
    const codes=teamsInLabel(candidate.eventLabel);
    for(const code of codes){
      const roster=await data.roster(code).catch(()=>[]);
      const hit=findUniqueByName(roster,candidate.participant);
      if(hit)return {id:String(hit.id),name:hit.name||candidate.participant,team:code,position:String(hit.position||hit.pos||'').toUpperCase(),opponent:codes.find(c=>c!==code)||''};
    }
    return null;
  }
  async function simulate(player,{stat,line,side,minutes=''}){
    const rows=await data.logs(player),mine=derivedGameRows(rows.map(r=>({...r,sport:'NBA',type:'player',name:player.name})),'NBA','player',player.name,stat);
    let rankingRows=null;
    try{const r=await data.rankings(),key=stat==='threes'?'threesBuckets':stat==='points'?'buckets':null;rankingRows=key?(r[key]?.[player.position]||null):null;}catch{}
    const result=simulateLine(mine,{stat,line,side,opponentRows:rankingRows,opponent:player.opponent,options:minutes===''?{}:{minutes:Number(minutes)}});
    if(result.available&&!rankingRows)result.opponent={...result.opponent,note:stat==='points'||stat==='threes'?'No opponent adjustment (defense rankings or the player\u2019s position were not available).':'No opponent adjustment: defense rankings cover points and 3-pointers only.'};
    return result;
  }
  function pickInput(base){return {...base,gameDate:base.gameDate||today()};}
  function savePick(input){
    try{entries=addEntry(entries,pickInput(input),{now:now()});save();setMessage(`Saved: ${input.player} ${input.side} ${input.line} ${STAT_LABEL[input.stat]}. Grade it from the Tracker tab after the game.`);renderTab();}
    catch(error){setMessage(error.message);}
  }

  /* ---------- Daily board ---------- */
  function boardRows(){
    const pool=getPool(),candidates=candidatesFrom(pool,{now:now()}).filter(c=>STAT_FOR_MARKET[c.market]);
    const rows=candidates.map(c=>{const a=analyses.get(c.key);return scoreLine(c,{sim:a?.sim||null,injury:a?.injury||injuryFor(injuries,teamsInLabel(c.eventLabel),c.participant)});});
    return {candidates,ranked:rankBoard(rows),excluded:rows.filter(r=>r.excluded)};
  }
  async function analyzeTop(){
    if(busy)return;busy=true;renderTab();
    try{
      if(!injuries){try{injuries=await data.injuries();injuryError='';}catch(error){injuryError=error.message;}}
      const {ranked}=boardRows();let done=0,missing=0;
      for(const row of ranked.slice(0,ANALYZE_LIMIT)){
        if(analyses.get(row.key)?.sim)continue;
        const player=await resolve(row);if(!player){missing++;analyses.set(row.key,{sim:{available:false}});continue;}
        try{const sim=await simulate(player,{stat:STAT_FOR_MARKET[row.market],line:row.point,side:row.side});analyses.set(row.key,{sim,player});done++;}
        catch{analyses.set(row.key,{sim:{available:false},player});missing++;}
      }
      setMessage(`Analyzed ${done} lines${missing?`; ${missing} had no usable game history`:''}.`);
    }finally{busy=false;renderTab();}
  }
  async function saveBoardRow(row){
    const a=analyses.get(row.key);let player=a?.player||null;
    if(!player)player=await resolve(row).catch(()=>null);
    savePick({player:row.participant,playerId:player?.id||'',team:player?.team||'',opponent:player?.opponent||'',stat:STAT_FOR_MARKET[row.market],side:row.side,line:row.point,price:String(row.price),
      modelProb:row.simChance,marketProb:row.implied,modelGames:a?.sim?.games??null});
  }
  function renderBoard(out){
    const {candidates,ranked,excluded}=boardRows();
    out.append(el('p',candidates.length?`${candidates.length} priced lines from the odds you have loaded. Ranked by the blended chance versus the best price. "Analyze top ${ANALYZE_LIMIT}" adds each player's simulation and the injury report; it makes one request per player and takes a little while.`:'No odds loaded yet. Open Line shopping, choose a game and request prices, then come back.','helper-text'));
    if(!candidates.length)return;
    out.append(button(busy?'Working\u2026':`Analyze top ${ANALYZE_LIMIT}`,analyzeTop,'action-btn'));
    if(injuryError)out.append(el('p',`Injury report unavailable: ${injuryError}`,'helper-text edge-warn'));
    out.append(table(['Player','Line','Game','Best price','Books fair','Simulator','Blended','Edge','Notes',''],ranked.slice(0,BOARD_LIMIT).map(r=>{
      const codes=teamsInLabel(r.eventLabel),game=el('span');codes.forEach((c,i)=>{if(i)game.append(' @ ');game.append(chip(c));});if(!codes.length)game.textContent=r.eventLabel||'\u2014';
      return [r.participant,`${r.side} ${r.point} ${STAT_LABEL[STAT_FOR_MARKET[r.market]]}`,game,`${r.price>0?'+':''}${r.price} ${r.bookmaker}`,pct(r.fair),pct(r.simChance),pct(r.blended),
        el('span',`${r.edge>=0?'+':''}${(r.edge*100).toFixed(1)}%`,r.edge>0?'edge-up':'edge-down'),r.flags.join('; ')||r.basis,button('Save',()=>saveBoardRow(r))];
    })));
    if(excluded.length)out.append(el('p',`Hidden (listed Out): ${excluded.map(r=>r.participant).filter((n,i,a)=>a.indexOf(n)===i).join(', ')}.`,'helper-text'));
    out.append(el('p','Not a forecast. The blend is half the books\u2019 average fair price and half a simulation of the player\u2019s recent games; neither knows lineups, minutes or matchups beyond what is flagged. The 50/50 split is a modelling choice, not a measured optimum.','helper-text'));
  }

  /* ---------- Simulator ---------- */
  const sim={team:'',players:[],playerId:'',result:null,player:null,error:'',loading:false,form:{stat:'points',line:'',side:'over',opp:'',price:'',mins:''}};
  async function loadTeam(code){sim.team=code;sim.players=[];sim.playerId='';sim.result=null;sim.error='';
    if(code){sim.loading=true;renderTab();try{sim.players=await data.roster(code);}catch(e){sim.error=`Roster unavailable: ${e.message}`;}sim.loading=false;}renderTab();}
  async function runSim(){
    const p=sim.players.find(x=>String(x.id)===sim.playerId),f=sim.form,line=Number(f.line);
    if(!p){sim.error='Choose a team and player.';return renderTab();}
    if(f.line===''||!Number.isFinite(line)||line<0){sim.error='Enter a line such as 24.5.';return renderTab();}
    sim.loading=true;sim.error='';sim.result=null;renderTab();
    try{
      const player={id:String(p.id),name:p.name,team:sim.team,position:String(p.position||p.pos||'').toUpperCase(),opponent:f.opp};
      sim.player=player;sim.result=await simulate(player,{stat:f.stat,line,side:f.side,minutes:f.mins.trim()});
    }catch(e){sim.error=`No usable game history: ${e.message}`;}
    sim.loading=false;renderTab();
  }
  function field(label,input){const l=el('label',label);l.append(input);return l;}
  async function checkData(box){
    const p=sim.players.find(x=>String(x.id)===sim.playerId);if(!p)return;
    box.replaceChildren(el('p','Checking each source\u2026','helper-text'));
    try{
      const r=await fetch(`/api/diagnose-threes?${new URLSearchParams({id:String(p.id),name:p.name,team:sim.team})}`,{headers:{Accept:'application/json'}}).then(async x=>{const b=await x.json();if(!x.ok)throw Error(b.error||`HTTP ${x.status}`);return b;});
      box.replaceChildren(el('p',r.verdict,'helper-text'));
      for(const c of r.checks){const d=el('details');d.open=c.status!=='ok';d.append(el('summary',`${c.status==='ok'?'\u2713':'\u2717'} ${c.source}: ${c.headline}`));for(const line of c.details)d.append(el('p',line,'helper-text'));box.append(d);}
    }catch(error){box.replaceChildren(el('p',`Could not run the check: ${error.message}`,'helper-text edge-warn'));}
  }
  function renderSim(out){
    const f=sim.form,controls=el('div',undefined,'edge-controls');
    const team=el('select');team.append(new Option('Team\u2026',''));for(const t of TEAMS.NBA)team.append(new Option(t.name,t.code));team.value=sim.team;team.addEventListener('change',()=>loadTeam(team.value));
    const player=el('select');player.append(new Option(sim.loading&&!sim.players.length?'Loading\u2026':'Player\u2026',''));for(const p of sim.players)player.append(new Option(p.name,String(p.id)));player.value=sim.playerId;player.addEventListener('change',()=>{sim.playerId=player.value;});
    const stat=el('select');for(const s of STATS)stat.append(new Option(STAT_LABEL[s],s));stat.value=f.stat;stat.addEventListener('change',()=>{f.stat=stat.value;});
    const line=el('input');line.type='number';line.step='0.5';line.min='0';line.inputMode='decimal';line.value=f.line;line.addEventListener('input',()=>{f.line=line.value;});
    const side=el('select');side.append(new Option('Over','over'),new Option('Under','under'));side.value=f.side;side.addEventListener('change',()=>{f.side=side.value;});
    const opp=el('select');opp.append(new Option('Opponent (optional)',''));for(const t of TEAMS.NBA)if(t.code!==sim.team)opp.append(new Option(t.name,t.code));opp.value=f.opp;opp.addEventListener('change',()=>{f.opp=opp.value;});
    const price=el('input');price.placeholder='-110';price.value=f.price;price.maxLength=8;price.addEventListener('input',()=>{f.price=price.value;});
    const mins=el('input');mins.type='number';mins.min='5';mins.max='48';mins.step='1';mins.inputMode='numeric';mins.placeholder='e.g. 34';mins.value=f.mins;mins.addEventListener('input',()=>{f.mins=mins.value;});
    controls.append(field('Team',team),field('Player',player),field('Stat',stat),field('Line',line),field('Side',side),field('Opponent',opp),field('Expected minutes (optional)',mins),field('Book price (optional)',price),button(sim.loading?'Working\u2026':'Simulate',runSim,'action-btn'));
    out.append(controls);
    if(sim.playerId){const box=el('div',undefined,'lab-diag');out.append(button('Check this player\u2019s data sources',()=>checkData(box)),box);}
    if(sim.error)out.append(el('p',sim.error,'helper-text edge-warn'));
    const r=sim.result;
    if(r&&!r.available)out.append(el('p',r.reason||'Not enough data.','helper-text edge-warn'));
    if(r?.available){
      const tiles=el('div',undefined,'lab-tiles'),tile=(k,v,sub)=>{const t=el('div',undefined,'lab-tile');t.append(el('small',k),el('strong',v));if(sub)t.append(el('span',sub));tiles.append(t);};
      tile(`${r.side==='over'?'Over':'Under'} ${r.line} ${STAT_LABEL[r.stat]}`,pct(r.pDecided,1),r.interval?`95% range ${pct(r.interval.low)}\u2013${pct(r.interval.high)}`:'');
      tile('Fair odds',americanFairOdds(r.pDecided),'no vig');
      tile('Typical game',r.median.toFixed(1),`mean ${r.mean.toFixed(1)} \u00b7 middle 80%: ${r.p10}\u2013${r.p90}`);
      tile('Based on',`${r.games} games`,`${r.sims.toLocaleString()} simulated games`);
      out.append(tiles,el('p',r.opponent?.note||'','helper-text'));
      if(r.minutes?.note)out.append(el('p',r.minutes.note+(r.minutes.flag?' Set expected minutes above to see how the chance changes.':''),'helper-text'+(r.minutes.flag?' edge-warn':'')));
      if(r.minutes?.projected)out.append(el('p',`Expected minutes ${r.minutes.projected} versus a recent-weighted ${r.minutes.baseline.toFixed(1)}: all results scaled by x${r.minutes.factor.toFixed(2)}. This assumes output per minute stays the same.`,'helper-text'));
      const market=f.price.trim()?impliedProbability(f.price.trim().replace('\u2212','-')):null;
      if(market)out.append(el('p',`At ${f.price}, the price needs ${pct(market,1)} to break even. The simulation says ${pct(r.pDecided,1)}: ${r.pDecided>market?'+':''}${((r.pDecided-market)*100).toFixed(1)} points. Treat a large gap as a warning that the model is missing something (injuries, minutes), not as a sure edge.`,'helper-text'));
      out.append(el('p',`${r.caveat||''}`,'helper-text'));
      out.append(button('Save as pick',()=>savePick({player:sim.player.name,playerId:sim.player.id,team:sim.team,opponent:f.opp,stat:r.stat,side:r.side,line:r.line,price:f.price||null,modelProb:r.pDecided,
        marketProb:market,modelGames:r.games})));
    }
  }

  /* ---------- Tracker ---------- */
  async function gradeAll(){
    if(busy)return;busy=true;renderTab();let graded=0,waiting=0,skipped=0;
    try{
      const byPlayer=new Map();
      for(const e of entries)if(e.status==='pending'&&e.gameDate<=today()){if(!e.playerId||!e.team){skipped++;continue;}byPlayer.set(e.playerId,e);}
      for(const [id,e] of byPlayer){
        let rows;try{rows=await data.logs({id,name:e.player,team:e.team});}catch{waiting++;continue;}
        const tagged=rows.map(r=>({...r,sport:'NBA',type:'player',name:e.player}));
        entries=entries.map(x=>{if(x.playerId!==id||x.status!=='pending')return x;const g=gradeEntry(x,derivedGameRows(tagged,'NBA','player',e.player,x.stat));if(g.status!=='pending')graded++;return g;});
      }
      save();setMessage(`Graded ${graded} pick${graded===1?'':'s'}.${waiting?` ${waiting} player log${waiting===1?'':'s'} could not be loaded.`:''}${skipped?` ${skipped} pick${skipped===1?'':'s'} cannot be graded automatically (player not identified); use Void or re-save from the board.`:''}`);
    }finally{busy=false;renderTab();}
  }
  function renderTracker(out){
    const s=summarize(entries),tiles=el('div',undefined,'lab-tiles'),tile=(k,v,sub)=>{const t=el('div',undefined,'lab-tile');t.append(el('small',k),el('strong',v));if(sub)t.append(el('span',sub));tiles.append(t);};
    tile('Record',`${s.wins}\u2013${s.losses}${s.pushes?`\u2013${s.pushes}`:''}`,`${s.pending} pending`);tile('Hit rate',pct(s.hitRate,1),`${s.decided} decided`);
    tile('Profit',s.profit===null?'\u2014':`${s.profit>=0?'+':'-'}$${Math.abs(s.profit).toFixed(2)}`,s.roi===null?'needs price and stake':`ROI ${pct(s.roi,1)}`);
    out.append(tiles,el('div',undefined,'lab-actions'));
    out.lastChild.append(button(busy?'Working\u2026':'Grade finished games',gradeAll,'action-btn'),button('Clear graded',()=>{entries=entries.filter(e=>e.status==='pending');save();renderTab();}));
    out.append(el('p',`Picks are stored only in this browser (up to ${MAX_ENTRIES}). Grading reads final game logs; it never guesses a result.`,'helper-text'));
    if(!entries.length){out.append(el('p','No saved picks yet. Save one from the Daily board or the Simulator.','helper-text'));return;}
    out.append(table(['Pick','Game','Price','Chance saved','Result','Profit','Vs close',''],entries.map(e=>{
      const prof=profitOf(e),pc=el('span');pc.append(`${e.player} `);if(e.team)pc.append(chip(e.team));
      return [pc,`${e.side} ${e.line} ${STAT_LABEL[e.stat]}`+` \u00b7 ${e.gameDate}`,e.price?`${e.price}${e.stake?` \u00b7 $${e.stake}`:''}`:'\u2014',pct(e.modelProb),
        el('span',e.status==='pending'?'Pending':e.actual?`${e.status} (${e.actual.value})`:e.status,`pick-${e.status}`),prof===null?'\u2014':`${prof>=0?'+':'-'}$${Math.abs(prof).toFixed(2)}`,clvText(e),
        (()=>{const w=el('span');if(e.status==='pending')w.append(button('Void',()=>{entries=entries.map(x=>x.id===e.id?voidEntry(x,now()):x);save();renderTab();}));w.append(button('Remove',()=>{entries=entries.filter(x=>x.id!==e.id);save();renderTab();}));return w;})()];
    })));
    renderScorecard(out);
  }
  function clvText(e){
    const c=closingFor(lines,e),r=clvOf(e,c);
    if(!r)return '\u2014';
    return `${r.points>=0?'+':''}${(r.points*100).toFixed(1)} pts${r.near?'':' (early)'}`;
  }
  function renderClv(out){
    const v=clvSummary(entries,lines);
    out.append(el('h4','Closing-line value'),el('p',v.verdict,'helper-text'));
    if(v.n)out.append(table(['Picks with a close','Average vs close','Beat the close'],[[String(v.n),`${v.average>=0?'+':''}${(v.average*100).toFixed(1)} pts`,pct(v.beatShare)]]));
    out.append(el('p','Closing prices come only from odds this browser loaded shortly before tip-off, so they are partial. A pick beats the close when its saved price needed a lower chance than the market\u2019s last chance (no-vig when both sides were quoted, otherwise the best price including margin).','helper-text'));
  }
  function renderScorecard(out){
    const c=scorecard(entries);out.append(el('h4','Accuracy scorecard'));
    if(!c.n){out.append(el('p',c.verdict+' Save picks from the Simulator or an analyzed board line, then grade them after the games.','helper-text'));renderClv(out);return;}
    out.append(el('p',c.verdict,'helper-text'));
    out.append(table(['Graded picks','Brier score','Said on average','Actually hit','Market Brier (same picks)'],[[String(c.n),c.brier.toFixed(3),pct(c.averageChance,1),pct(c.hitRate,1),c.marketBrier===null?'\u2014':`${c.marketBrier.toFixed(3)} (${c.marketN})`]]));
    out.append(table(['Said chance','Picks','Said','Happened'],c.calibration.map(b=>[b.range,String(b.n),pct(b.said),pct(b.happened)])));
    out.append(el('p','Brier score: 0 is perfect, 0.25 is what always saying 50% scores. The market comparison uses the price\u2019s break-even chance, which includes the book\u2019s margin. ','helper-text'));
    renderClv(out);
  }

  /* ---------- shell ---------- */
  function renderTab(){
    for(const b of root.querySelectorAll('[data-lab-tab]'))b.setAttribute('aria-pressed',String(b.dataset.labTab===tab));
    const out=$('lab-output');out.replaceChildren();
    if(tab==='board')renderBoard(out);else if(tab==='sim')renderSim(out);else renderTracker(out);
    $('lab-message').textContent=message;
  }
  for(const b of root.querySelectorAll('[data-lab-tab]'))b.addEventListener('click',()=>{tab=b.dataset.labTab;message='';renderTab();});
  return {render(){entries=readTracker(storage);lines=readLines(storage);renderTab();}};
}
