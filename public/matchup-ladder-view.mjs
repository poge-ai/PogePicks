/** Matchup ladder panel (NBA points). All text goes in through textContent; nothing is built from HTML strings. */
import {matchupLadder,cleanThresholds,parsePrice,parseSavedLadder,bucketForPlayer,weakTeams,DEFAULT_THRESHOLDS,LADDER_STATS} from './matchup-ladder.mjs';
import {POSITION_BUCKETS,BUCKET_LABELS} from './positions.mjs';
import {TEAMS} from './teams.mjs';

export const LADDER_KEY='pogepicks_matchup_ladder_v1';
const MINUS='\u2212';
const MAX_POLLS=150;
const percent=value=>Number.isFinite(value)?`${(value*100).toFixed(1)}%`:'\u2014';
const signedPoints=value=>Number.isFinite(value)?`${value<0?MINUS:'+'}${Math.abs(value*100).toFixed(1)} pts`:'\u2014';
const americanText=value=>Number.isFinite(value)?`${value<0?MINUS:'+'}${Math.abs(value)}`:'\u2014';
const SAMPLE_WORDS={none:'no games','very-small':'very small sample',small:'small sample',moderate:'moderate sample',larger:'larger sample'};
const VERDICTS={
  'no-sample':['Pick teams this player has faced','neutral'],
  'no-price':['Enter the book\u2019s price','neutral'],
  'no-edge':['No edge at this price','bad'],
  'edge-on-paper':['Edge on paper only: the sample is too thin to trust it','warn'],
  'edge-holds':['Edge holds even at the low end of the range','good']
};

export function initMatchupLadder({storage=globalThis.localStorage,fetchImpl=globalThis.fetch?.bind(globalThis),pollMs=4000,getLoadedPrice=()=>null}={}){
  const $=id=>document.getElementById(id);
  const root=$('matchup-ladder');
  if(!root)return {render(){}};
  const element=(tag,value,className)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(className)e.className=className;return e;};
  const codes=TEAMS.NBA.map(team=>team.code);
  let saved;try{saved=parseSavedLadder(storage?.getItem(LADDER_KEY),codes);}catch{saved=parseSavedLadder(null,codes);}
  let stat='points',opponents=new Set(saved.opponents),thresholdsBy={points:saved.thresholds,threes:saved.threesThresholds},context=null,chipsFor=null,lastPlayer=null;
  let rankings=null,requested=false,pollTimer=null,polls=0;
  const prices={},chips=new Map(),cells=[];
  const info=()=>LADDER_STATS[stat],thresholds_=()=>thresholdsBy[stat];
  const save=()=>{try{storage?.setItem(LADDER_KEY,JSON.stringify({opponents:[...opponents],thresholds:thresholdsBy.points,threesThresholds:thresholdsBy.threes}));}catch{/* storage can be blocked */}};

  const select=$('ladder-position');
  select.replaceChildren(...[['','Choose a position'],...POSITION_BUCKETS.map(code=>[code,`${code} \u00b7 ${BUCKET_LABELS[code]}`])].map(([value,label])=>{const option=element('option',label);option.value=value;return option;}));

  function buildChips(ownTeam){
    const box=$('ladder-teams');box.replaceChildren();chips.clear();
    for(const team of TEAMS.NBA){
      if(team.code===ownTeam)continue;
      const input=element('input');input.type='checkbox';input.value=team.code;input.checked=opponents.has(team.code);
      const count=element('small','0'),rank=element('span',undefined,'ladder-rank'),label=element('label',undefined,'ladder-chip');
      label.title=team.name;label.append(input,element('span',team.code),count,rank);
      input.addEventListener('change',()=>{if(input.checked)opponents.add(team.code);else opponents.delete(team.code);save();fill();});
      box.append(label);chips.set(team.code,{input,count,rank,label,name:team.name});
    }
    chipsFor=ownTeam;
  }

  function buildTable(){
    const body=$('ladder-rows');body.replaceChildren();cells.length=0;
    for(const threshold of thresholds_()){
      const row=element('tr'),cell={threshold};
      const label=element('th',undefined,'ladder-rung');label.scope='row';label.append(element('strong',`${threshold}+`),element('small',`Over ${threshold-.5}`));
      cell.record=element('td');cell.truth=element('td');cell.range=element('td');cell.fair=element('td');
      const priceCell=element('td'),input=element('input');
      input.type='text';input.inputMode='numeric';input.autocomplete='off';input.placeholder=`${MINUS}110`;input.className='ladder-price';
      input.setAttribute('aria-label',`Sportsbook American odds for ${threshold}+ ${info().label}`);input.value=prices[`${stat}:${threshold}`]??'';
      input.addEventListener('input',()=>{prices[`${stat}:${threshold}`]=input.value;fill();});
      priceCell.append(input);cell.input=input;
      cell.implied=element('td');cell.edge=element('td');cell.verdict=element('td');
      row.append(label,cell.record,cell.truth,cell.range,cell.fair,priceCell,cell.implied,cell.edge,cell.verdict);body.append(row);cells.push(cell);
    }
    $('ladder-thresholds').value=thresholds_().join(', ');$('ladder-thresholds-label').textContent=`${stat==='threes'?'3-pointers':'Points'} ladder`;$('ladder-caption').textContent=`Hit rate at each ${info().label} line against the picked teams, compared with the sportsbook price`;
  }

  function fill(){
    if(!context?.available)return;
    const rows=context.rowsByStat?.[stat]||(stat==='points'?context.rows:[]),thresholds=thresholds_(),clean={},loaded={};for(const threshold of thresholds){clean[threshold]=parsePrice(prices[`${stat}:${threshold}`]);if(clean[threshold]===null){const found=getLoadedPrice({player:context.player,stat,threshold});if(found){loaded[threshold]=found;clean[threshold]=found.price;}}}
    const result=matchupLadder(rows,{thresholds,opponents:[...opponents],prices:clean});
    for(const [code,chip] of chips){
      const games=rows.filter(row=>String(row.opponent).toUpperCase()===code).length;
      chip.count.textContent=String(games);chip.input.setAttribute('aria-label',`${code}, ${games} recorded games against them`);
    }
    $('ladder-summary').textContent=`${result.againstGames} of ${result.games} loaded games were against the ${result.opponents.length} team${result.opponents.length===1?'':'s'} you picked.`;
    const notes=[...result.warnings];
    if(!rows.length)notes.push(`No recorded ${info().label} for this player yet.`);
    if(opponents.size>10)notes.push(`The method uses the bottom 10 defenses; you picked ${opponents.size}.`);
    $('ladder-warnings').textContent=notes.join(' ');
    result.rungs.forEach((rung,index)=>{
      const cell=cells[index],raw=String(prices[`${stat}:${rung.threshold}`]??'').trim(),invalid=raw!==''&&parsePrice(raw)===null;
      cell.record.textContent=rung.vs.games?`${rung.vs.hits} of ${rung.vs.games}`:'\u2014';
      cell.truth.textContent=percent(rung.trueProbability);
      cell.range.textContent=rung.interval?`${percent(rung.interval.low)} to ${percent(rung.interval.high)}`:'\u2014';
      cell.range.title=rung.vs.games?`${SAMPLE_WORDS[rung.reliability]}: ${rung.vs.games} game${rung.vs.games===1?'':'s'}`:'';
      cell.fair.textContent=rung.fairOdds===null?(rung.trueProbability===null?'\u2014':'Cannot price'):americanText(rung.fairOdds);
      const auto=loaded[rung.threshold];
      cell.input.placeholder=auto?americanText(auto.price):`${MINUS}110`;
      cell.input.title=auto?`Using the best loaded price: ${americanText(auto.price)} at ${auto.bookmaker||'a book'}. Type a price to override.`:'';
      cell.implied.textContent=percent(rung.implied)+(auto?' (loaded)':'');
      cell.edge.textContent=signedPoints(rung.edge);
      cell.input.setAttribute('aria-invalid',String(invalid));
      const [message,tone]=invalid?[`Enter American odds like ${MINUS}600 or +150`,'bad']:VERDICTS[rung.status];
      cell.verdict.textContent=message;cell.verdict.className=`ladder-verdict ${tone}`;
      cell.edge.className=rung.edge===null?'':rung.edge>0?'ladder-up':'ladder-down';
    });
  }

  /* ---- defense rankings (computed on the server from ESPN box scores) ---- */
  function rankingText(bucket,rows){
    if(!rankings)return 'Loading defense rankings\u2026';
    const hasRows=Object.keys(rankings[info().buckets]||{}).length>0;
    if(rankings.status==='building'){
      const {done,total}=rankings.progress||{};
      return `Computing defense rankings from ESPN box scores${total?`: ${done} of ${total} games`:'\u2026'}${hasRows?' Showing the previous rankings meanwhile.':' This can take a few minutes the first time.'}`;
    }
    if(rankings.status==='error')return `Defense rankings are unavailable${rankings.error?` (${rankings.error})`:''}. You can still pick teams yourself.`;
    if(!hasRows)return 'No defense rankings yet. You can pick teams yourself.';
    if(!bucket)return 'Choose a position to see which defenses are weakest against it.';
    if(!rows.length)return `Not enough games yet to rank defenses against ${BUCKET_LABELS[bucket].toLowerCase()}.`;
    const day=rankings.asOf?new Date(rankings.asOf).toLocaleDateString():'unknown date';
    return `${stat==='threes'?'3-pointers made':'Points'} each defense allowed to ${BUCKET_LABELS[bucket].toLowerCase()} over its last ${rankings.windowGames} games (${rankings.coverage?.games??'?'} games, ESPN box scores, updated ${day}).${rankings.warning?' '+rankings.warning:''}`;
  }
  function renderRankings(){
    const bucket=select.value,rows=bucket?(rankings?.[info().buckets]?.[bucket]||[]):[];
    for(const [code,chip] of chips){
      const row=rows.find(item=>item.team===code);
      chip.rank.textContent=row?`#${row.rank}`:'';
      chip.label.title=row?`${chip.name}: rank ${row.rank} of ${rows.length} against ${bucket}, allowing ${row.allowed.toFixed(1)} ${info().label} per game${row.weak?' (a bottom-10 defense)':''}`:chip.name;
    }
    $('ladder-ranking-status').textContent=rankingText(bucket,rows);
    $('ladder-ranking-list').replaceChildren(...rows.map(row=>element('li',`${row.team} \u00b7 ${row.allowed.toFixed(1)} ${info().label} per game \u00b7 ${row.games} games`,row.weak?'weak':undefined)));
    $('ladder-use-weak').disabled=!weakTeams(rankings,bucket,{exclude:[context?.ownTeam],stat}).length;
  }
  async function loadRankings(){
    try{
      const response=await fetchImpl('/api/defense-by-position',{headers:{Accept:'application/json'}});
      if(!response.ok)throw Error('unavailable');
      const body=await response.json();
      if(!body||typeof body!=='object'||typeof body.status!=='string')throw Error('invalid');
      rankings=body;
    }catch{rankings={status:'error',error:'the ranking service could not be reached',buckets:rankings?.buckets||{}};}
    renderRankings();
    clearTimeout(pollTimer);
    if(rankings.status==='building'&&polls++<MAX_POLLS)pollTimer=setTimeout(loadRankings,pollMs);
  }

  $('ladder-stat').addEventListener('change',event=>{stat=event.target.value in LADDER_STATS?event.target.value:'points';$('ladder-pick-note').textContent='';$('ladder-threshold-note').textContent='';buildTable();fill();renderRankings();});
  select.addEventListener('change',()=>{$('ladder-pick-note').textContent='';renderRankings();});
  $('ladder-use-weak').addEventListener('click',()=>{
    const bucket=select.value,weak=weakTeams(rankings,bucket,{exclude:[context?.ownTeam],stat});
    const league=(rankings?.[info().buckets]?.[bucket]||[]).filter(row=>row.weak).length;
    opponents=new Set(weak);for(const [code,chip] of chips)chip.input.checked=opponents.has(code);
    save();fill();
    $('ladder-pick-note').textContent=`Picked ${weak.length} weak defense${weak.length===1?'':'s'} against ${BUCKET_LABELS[bucket].toLowerCase()}${league>weak.length?`. This player\u2019s own team is also in the bottom 10, so it is skipped`:''}.`;
  });
  $('ladder-thresholds').addEventListener('change',event=>{
    const next=cleanThresholds(event.target.value.split(/[\s,]+/).filter(Boolean));
    thresholdsBy[stat]=next.length?next:[...info().defaults];
    $('ladder-threshold-note').textContent=next.length?'':`Use whole numbers like ${info().defaults.join(', ')}. Showing the default ladder instead.`;
    save();buildTable();fill();
  });
  $('ladder-clear').addEventListener('click',()=>{opponents=new Set();for(const chip of chips.values())chip.input.checked=false;$('ladder-pick-note').textContent='';save();fill();});

  return {
    render(next){
      context=next;
      const available=Boolean(next?.available);
      $('ladder-unavailable').hidden=available;$('ladder-body').hidden=!available;
      if(!available){$('ladder-unavailable').textContent=next?.reason||'Choose an NBA player to build a matchup ladder.';return;}
      if(chipsFor!==next.ownTeam)buildChips(next.ownTeam);
      if(!cells.length)buildTable();
      if(next.player!==lastPlayer){lastPlayer=next.player;select.value=bucketForPlayer(next.position)||'';$('ladder-pick-note').textContent='';}
      $('ladder-player').textContent=next.player;
      if(!requested&&fetchImpl){requested=true;loadRankings();}
      fill();renderRankings();
    }
  };
}
