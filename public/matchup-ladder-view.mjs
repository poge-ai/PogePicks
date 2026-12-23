/** Matchup ladder panel (NBA points). All text goes in through textContent; nothing is built from HTML strings. */
import {matchupLadder,cleanThresholds,parsePrice,parseSavedLadder,MAX_RUNGS,DEFAULT_THRESHOLDS} from './matchup-ladder.mjs';
import {TEAMS} from './teams.mjs';

export const LADDER_KEY='pogepicks_matchup_ladder_v1';
const MINUS='\u2212';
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

export function initMatchupLadder({storage=globalThis.localStorage}={}){
  const $=id=>document.getElementById(id);
  const root=$('matchup-ladder');
  if(!root)return {render(){}};
  const element=(tag,value,className)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(className)e.className=className;return e;};
  const codes=TEAMS.NBA.map(team=>team.code);
  let saved;try{saved=parseSavedLadder(storage?.getItem(LADDER_KEY),codes);}catch{saved=parseSavedLadder(null,codes);}
  let opponents=new Set(saved.opponents),thresholds=saved.thresholds,context=null,chipsFor=null;
  const prices={},chips=new Map(),cells=[];
  const save=()=>{try{storage?.setItem(LADDER_KEY,JSON.stringify({opponents:[...opponents],thresholds}));}catch{/* storage can be blocked */}};

  function buildChips(ownTeam){
    const box=$('ladder-teams');box.replaceChildren();chips.clear();
    for(const team of TEAMS.NBA){
      if(team.code===ownTeam)continue;
      const input=element('input');input.type='checkbox';input.value=team.code;input.checked=opponents.has(team.code);
      const count=element('small','0'),label=element('label',undefined,'ladder-chip');
      label.title=team.name;label.append(input,element('span',team.code),count);
      input.addEventListener('change',()=>{if(input.checked)opponents.add(team.code);else opponents.delete(team.code);save();fill();});
      box.append(label);chips.set(team.code,{input,count});
    }
    chipsFor=ownTeam;
  }

  function buildTable(){
    const body=$('ladder-rows');body.replaceChildren();cells.length=0;
    for(const threshold of thresholds){
      const row=element('tr'),cell={threshold};
      const label=element('th',undefined,'ladder-rung');label.scope='row';label.append(element('strong',`${threshold}+`),element('small',`Over ${threshold-.5}`));
      cell.record=element('td');cell.truth=element('td');cell.range=element('td');cell.fair=element('td');
      const priceCell=element('td'),input=element('input');
      input.type='text';input.inputMode='numeric';input.autocomplete='off';input.placeholder=`${MINUS}110`;input.className='ladder-price';
      input.setAttribute('aria-label',`Sportsbook American odds for ${threshold}+ points`);input.value=prices[threshold]??'';
      input.addEventListener('input',()=>{prices[threshold]=input.value;fill();});
      priceCell.append(input);cell.input=input;
      cell.implied=element('td');cell.edge=element('td');cell.verdict=element('td');
      row.append(label,cell.record,cell.truth,cell.range,cell.fair,priceCell,cell.implied,cell.edge,cell.verdict);body.append(row);cells.push(cell);
    }
    $('ladder-thresholds').value=thresholds.join(', ');
  }

  function fill(){
    if(!context?.available)return;
    const clean={};for(const threshold of thresholds)clean[threshold]=parsePrice(prices[threshold]);
    const result=matchupLadder(context.rows,{thresholds,opponents:[...opponents],prices:clean});
    for(const [code,chip] of chips){
      const games=context.rows.filter(row=>String(row.opponent).toUpperCase()===code).length;
      chip.count.textContent=String(games);chip.input.setAttribute('aria-label',`${code}, ${games} recorded games against them`);
    }
    $('ladder-summary').textContent=`${result.againstGames} of ${result.games} loaded games were against the ${result.opponents.length} team${result.opponents.length===1?'':'s'} you picked.`;
    const notes=[...result.warnings];
    if(opponents.size>10)notes.push(`The method uses the bottom 10 defenses; you picked ${opponents.size}.`);
    $('ladder-warnings').textContent=notes.join(' ');
    result.rungs.forEach((rung,index)=>{
      const cell=cells[index],raw=String(prices[rung.threshold]??'').trim(),invalid=raw!==''&&parsePrice(raw)===null;
      cell.record.textContent=rung.vs.games?`${rung.vs.hits} of ${rung.vs.games}`:'\u2014';
      cell.truth.textContent=percent(rung.trueProbability);
      cell.range.textContent=rung.interval?`${percent(rung.interval.low)} to ${percent(rung.interval.high)}`:'\u2014';
      cell.range.title=rung.vs.games?`${SAMPLE_WORDS[rung.reliability]}: ${rung.vs.games} game${rung.vs.games===1?'':'s'}`:'';
      cell.fair.textContent=rung.fairOdds===null?(rung.trueProbability===null?'\u2014':'Cannot price'):americanText(rung.fairOdds);
      cell.implied.textContent=percent(rung.implied);
      cell.edge.textContent=signedPoints(rung.edge);
      cell.input.setAttribute('aria-invalid',String(invalid));
      const [message,tone]=invalid?[`Enter American odds like ${MINUS}600 or +150`,'bad']:VERDICTS[rung.status];
      cell.verdict.textContent=message;cell.verdict.className=`ladder-verdict ${tone}`;
      cell.edge.className=rung.edge===null?'':rung.edge>0?'ladder-up':'ladder-down';
    });
  }

  $('ladder-thresholds').addEventListener('change',event=>{
    const next=cleanThresholds(event.target.value.split(/[\s,]+/).filter(Boolean));
    thresholds=next.length?next:[...DEFAULT_THRESHOLDS];
    $('ladder-threshold-note').textContent=next.length?'':`Use whole points like 15, 20, 25. Showing the default ladder instead.`;
    save();buildTable();fill();
  });
  $('ladder-clear').addEventListener('click',()=>{opponents=new Set();for(const chip of chips.values())chip.input.checked=false;save();fill();});

  return {
    render(next){
      context=next;
      const available=Boolean(next?.available);
      $('ladder-unavailable').hidden=available;$('ladder-body').hidden=!available;
      if(!available){$('ladder-unavailable').textContent=next?.reason||'Choose an NBA player to build a matchup ladder.';return;}
      if(chipsFor!==next.ownTeam)buildChips(next.ownTeam);
      if(!cells.length)buildTable();
      $('ladder-player').textContent=next.player;
      fill();
    }
  };
}
