import {COMBO_KEY,COMBO_MARKETS,MAX_LEGS,normalizeLeg,addComboLeg,comboTotals,parseSavedCombo,legLabel} from './combo.mjs';

export function initComboBuilder({navigate}={}){
  const $=id=>document.getElementById(id);
  const element=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
  const price=value=>Number.isFinite(value)?`${value>=0?'+':''}${Math.round(value).toLocaleString('en-US')}`:'—';
  const money=value=>Number.isFinite(value)?value.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}):'—';
  let saved={legs:[],stake:10};
  try{saved=parseSavedCombo(localStorage.getItem(COMBO_KEY));}catch{}
  let legs=saved.legs,draft={source:'manual'},storageFailed=false,lastValidStake=saved.stake;
  $('combo-stake').value=saved.stake;
  const stake=()=>$('combo-stake').value.trim()===''?NaN:Number($('combo-stake').value);
  function message(value){$('combo-feedback').textContent=value;$('combo-form-feedback').textContent=value;}
  function persist(){
    try{
      const normalized=legs.map(normalizeLeg);
      const stakeValid=Number.isFinite(stake())&&stake()>=0&&stake()<=1000000;
      if(stakeValid)lastValidStake=stake();
      localStorage.setItem(COMBO_KEY,JSON.stringify({legs:normalized,stake:lastValidStake}));storageFailed=false;
      $('combo-storage-note').textContent=stakeValid?'Saved in this browser.': 'Plays saved. Enter a valid stake to save a new amount; the last valid stake is kept.';
    }catch(error){
      storageFailed=error.name==='QuotaExceededError'||error.name==='SecurityError';
      $('combo-storage-note').textContent=storageFailed?'Browser storage is unavailable. This combo will last for this session.':'This price edit is not saved yet. Correct the invalid odds to update the saved ticket.';
    }
  }
  function renderTotals(){
    const total=comboTotals(legs,stake());
    $('combo-decimal').textContent=total.available?total.decimal.toFixed(3)+'×':'—';
    $('combo-american').textContent=total.available?price(total.american):'—';
    $('combo-return').textContent=money(total.totalReturn);
    $('combo-profit').textContent=money(total.profit);
    $('combo-price-implied').textContent=total.available?`${total.priceImplied<.0001?'<0.01':(100*total.priceImplied).toFixed(2)}% price-implied break-even · not a forecast`:'Add at least two valid plays to see the combined price.';
    $('combo-calculation-status').textContent=!total.available?total.reason:!total.stakeValid?'Enter a stake from $0 to $1,000,000 to calculate returns.':`${legs.length}-play price calculation · potential return includes your stake; profit excludes it.`;
    const warnings=$('combo-warnings');warnings.replaceChildren();
    for(const warning of total.warnings||[])warnings.append(element('li',warning));
    warnings.hidden=!warnings.children.length;
    document.querySelectorAll('[data-combo-count]').forEach(el=>{el.textContent=String(legs.length);});
    $('combo-leg-count').textContent=`${legs.length} / ${MAX_LEGS} plays`;
    $('combo-clear').disabled=legs.length===0;$('combo-copy').disabled=!total.available;
  }
  function render(){
    const list=$('combo-legs');list.replaceChildren();
    if(!legs.length){
      const empty=element('div',undefined,'combo-empty');empty.append(element('span','＋','combo-empty-icon'),element('h3','Start with your first NBA play'),element('p','Add a line from the analyzer or odds explorer, or enter one in the form. No example plays are added automatically.'));
      list.append(empty);
    }
    legs.forEach((leg,index)=>{
      const row=element('article',undefined,'combo-leg');
      const number=element('span',String(index+1),'combo-leg-number');
      const info=element('div',undefined,'combo-leg-info');
      info.append(element('h3',legLabel(leg)),element('p',leg.eventLabel||'Game not specified'));
      const source={manual:'Manual odds',analysis:'From analyzer · user-entered odds',team_research:'From team research · user-entered odds',odds:'The Odds API quote'}[leg.source];
      info.append(element('small',`${source}${leg.bookmaker?' · '+leg.bookmaker:''}${leg.quotedAt?' · '+new Date(leg.quotedAt).toLocaleString():''}`));
      const label=element('label','American odds','combo-leg-price');
      const input=element('input');input.type='text';input.inputMode='decimal';input.value=leg.price;input.setAttribute('aria-label',`American odds for play ${index+1}: ${leg.participant}`);
      input.addEventListener('input',()=>{
        legs[index]={...legs[index],price:input.value,source:'manual',bookmaker:'',quotedAt:''};
        try{normalizeLeg(legs[index]);input.setCustomValidity('');}catch(error){input.setCustomValidity(error.message);}
        renderTotals();persist();
      });
      input.addEventListener('change',()=>{if(input.checkValidity())render();else input.reportValidity();});
      label.append(input);
      const remove=element('button','Remove','subtle-btn');remove.type='button';remove.setAttribute('aria-label',`Remove play ${index+1}: ${leg.participant}`);
      remove.addEventListener('click',()=>{legs.splice(index,1);persist();render();message('Play removed.');const buttons=document.querySelectorAll('#combo-legs .combo-leg>.subtle-btn');(buttons[Math.min(index,buttons.length-1)]||$('combo-participant')).focus({preventScroll:true});});
      row.append(number,info,label,remove);list.append(row);
    });
    renderTotals();
  }
  function add(value){
    try{
      legs=addComboLeg(legs,{...value,id:crypto.randomUUID()});persist();render();
      message(`Added: ${legLabel(legs.at(-1))}.`);return true;
    }catch(error){message(error.message);return false;}
  }
  function marketControls(){
    const market=$('combo-market').value,moneyline=market==='h2h',spread=market==='spreads';
    $('combo-line-group').hidden=moneyline;$('combo-line').required=!moneyline;
    $('combo-side-group').hidden=moneyline||spread;
    $('combo-line-label').textContent=spread?'Handicap (for selected team)':'Target line';
    $('combo-line').min=spread?'-10000':'0';
  }
  function prepare(value){
    if(value.sport!=='NBA'){message('The first combo release supports NBA plays.');return false;}
    if(!Object.hasOwn(COMBO_MARKETS,value.market)){message('That NBA statistic is not supported by the combo form yet.');return false;}
    draft={source:value.source||'analysis',eventId:value.eventId||''};
    $('combo-participant').value=value.participant||'';$('combo-market').value=value.market;
    $('combo-side').value=value.side==='under'?'under':'over';$('combo-line').value=value.line??'';
    $('combo-event').value=value.eventLabel||'';$('combo-price').value='';marketControls();
    navigate?.('combo-add');
    message('Selection ready. Enter an actual American odds price and confirm the game before adding. Historical hit rates are not used as odds.');
    $('combo-price').focus({preventScroll:true});return true;
  }
  const select=$('combo-market');select.replaceChildren();
  for(const [value,label] of Object.entries(COMBO_MARKETS)){const option=element('option',label);option.value=value;select.append(option);}
  $('combo-form').addEventListener('submit',event=>{
    event.preventDefault();
    const value={...draft,sport:'NBA',participant:$('combo-participant').value,market:$('combo-market').value,
      side:$('combo-side').value,line:$('combo-line').value,price:$('combo-price').value,eventLabel:$('combo-event').value};
    if(add(value)){$('combo-form').reset();draft={source:'manual'};marketControls();}
  });
  $('combo-market').addEventListener('change',marketControls);
  $('combo-stake').addEventListener('input',()=>{renderTotals();persist();});
  $('combo-clear').addEventListener('click',()=>{legs=[];persist();render();message('Combo cleared.');});
  $('combo-copy').addEventListener('click',async()=>{
    const total=comboTotals(legs,stake());if(!total.available)return;
    const summary=['PogePicks NBA combo · theoretical price calculation',...legs.map((leg,i)=>`${i+1}. ${legLabel(leg)} | ${price(Number(leg.price))} | ${leg.bookmaker||'manual price'} | ${leg.eventLabel||'game unknown'}`),`Combined: ${price(total.american)} / ${total.decimal.toFixed(3)} decimal`,...total.stakeValid?[`Stake: ${money(stake())} | Return: ${money(total.totalReturn)} | Profit: ${money(total.profit)}`]:[],...total.warnings,'Single-play prices multiplied; not a sportsbook combo quote or a win-probability prediction.'].join('\n');
    try{await navigator.clipboard.writeText(summary);message('Combo summary copied.');}catch{message('Clipboard is unavailable. You can select the play details and copy them manually.');}
  });
  marketControls();render();
  return {prepare,add(value){if(add(value)){navigate?.('combo');return true;}navigate?.('combo');return false;}};
}
