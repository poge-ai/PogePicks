/** Parlay bot panel. Messages are built with textContent only; nothing is assembled from HTML strings. */
import {answer,parlaySummary,NOT_A_FORECAST,STAT_LABEL} from './parlay-bot.mjs';

const MINUS='\u2212';
const priceText=n=>`${n<0?MINUS:'+'}${Math.abs(Math.round(n))}`;
const SUGGESTIONS=['Build me a 3 leg parlay','Build me a 3 leg threes parlay','What are the best plays tonight?','Build a safe 4 leg parlay'];

export function initParlayBot({getPool=()=>[],addLeg=()=>false,now=()=>Date.now()}={}){
  const $=id=>document.getElementById(id),root=$('parlay-bot');
  if(!root)return {};
  const log=$('bot-log'),input=$('bot-input');
  const el=(tag,value,className)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(className)e.className=className;return e;};
  const say=(who,...nodes)=>{const m=el('div',undefined,`bot-msg ${who}`);m.append(...nodes);log.append(m);log.scrollTop=log.scrollHeight;return m;};

  function legRow(c,{withAdd}){
    const row=el('li',undefined,'bot-leg');
    row.append(el('strong',`${c.participant} ${c.side} ${c.point} ${STAT_LABEL[c.market]||c.market}`),
      el('span',`${priceText(c.price)}${c.bookmaker?` at ${c.bookmaker}`:''}`,'bot-price'),
      el('small',`${c.edge>0?`${(c.edge*100).toFixed(1)}% better than the books\u2019 fair price`:'No price edge'} \u00b7 ${c.eventLabel||'game'} \u00b7 fair chance ${(c.fair*100).toFixed(0)}% from ${c.fairBooks} book${c.fairBooks===1?'':'s'}`));
    if(withAdd){const add=el('button','+ Combo','bot-add');add.type='button';add.setAttribute('aria-label',`Add ${c.participant} ${c.side} ${c.point} to the combo builder`);
      add.addEventListener('click',()=>{add.textContent=addLeg(c)?'Added':'Not added';add.disabled=true;});row.append(add);}
    return row;
  }

  function render(reply){
    const body=el('div');
    for(const line of reply.lines||[])body.append(el('p',line));
    if(reply.kind==='parlay'){
      body.append(el('p',`${reply.result.legs.length}-leg parlay from ${reply.scope}.`,'bot-head'));
      const list=el('ul',undefined,'bot-legs');for(const c of reply.legs)list.append(legRow(c,{withAdd:true}));body.append(list);
      body.append(el('p',parlaySummary(reply.result.math),'bot-math'));
      for(const warning of reply.result.warnings)body.append(el('p',warning,'bot-warn'));
      const all=el('button','Add all legs to the combo builder','bot-add-all');all.type='button';
      all.addEventListener('click',()=>{let added=0;for(const c of reply.legs)if(addLeg(c))added++;all.textContent=`${added} of ${reply.legs.length} legs added`;all.disabled=true;});
      body.append(all,el('p',NOT_A_FORECAST,'bot-note'));
    }else if(reply.kind==='picks'){
      body.append(el('p',`From ${reply.scope}:`,'bot-head'));
      const list=el('ul',undefined,'bot-legs');for(const c of reply.picks)list.append(legRow(c,{withAdd:true}));body.append(list);
      body.append(el('p',NOT_A_FORECAST,'bot-note'));
    }
    say('bot',body);
  }

  function ask(text){
    const value=String(text||'').trim();if(!value)return;
    say('me',el('p',value.slice(0,400)));
    let reply;try{reply=answer(value,getPool(),{now:now()});}catch{reply={kind:'note',lines:['Something went wrong reading the loaded prices. Reload the odds and try again.']};}
    render(reply);
  }

  const chips=$('bot-suggestions');
  for(const text of SUGGESTIONS){const b=el('button',text,'bot-chip');b.type='button';b.addEventListener('click',()=>ask(text));chips.append(b);}
  $('bot-form').addEventListener('submit',event=>{event.preventDefault();const text=input.value;input.value='';ask(text);});
  say('bot',el('p','Hi. I build parlays from the sportsbook prices you have loaded in this page. Load odds for one or more games first (Get current odds), then ask for a parlay, the best plays, or a specific prop. I compare prices only; I cannot predict results.'));
  return {ask};
}
