import {PICK_LIST_KEY,addPick,readPicks,normalizePick,pickState} from './pick-list.mjs';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const price=v=>v===null?'Unpriced':v>0?'+'+v:String(v),when=v=>v?new Date(v).toLocaleString():'Not supplied';
let state=null,dialog,status,body,dock;
function selections(){if(!state){try{state=readPicks(localStorage);}catch{state=[];}}return state;}
function download(data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=el('a');a.href=url;a.download='pogepicks-my-picks.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function update(){
 if(!dialog)return;dock.textContent=`My picks · ${selections().length}`;body.replaceChildren();
 for(const pick of selections()){
  const row=el('article',undefined,'pick-list-row');row.append(el('small',`${pick.sport} · ${pick.eventLabel}`),el('strong',`${pick.participant} · ${pick.side} ${pick.line??''} ${pick.market}`),el('p',`${price(pick.price)}${pick.bookmaker?' · '+pick.bookmaker:''} · ${pickState(pick)}`),el('small',`Game: ${when(pick.startsAt)} · Quote: ${when(pick.quoteAt)} · Scan: ${when(pick.generatedAt)}`));
  const remove=el('button','Remove','action-btn outline');remove.type='button';remove.setAttribute('aria-label',`Remove ${pick.participant} ${pick.market}`);remove.addEventListener('click',()=>save(selections().filter(p=>p.key!==pick.key)));row.append(remove);body.append(row);
 }
 if(!selections().length)body.append(el('p','Choose Add to My picks beside research from any game. Your selections stay here as you move between sports.','helper-text'));
 const keys=new Set(selections().map(p=>p.key));for(const button of document.querySelectorAll('[data-pick-key]')){const selected=keys.has(button.dataset.pickKey);button.textContent=selected?'In My picks':'Add to My picks';button.setAttribute('aria-pressed',String(selected));}
}
function save(next){state=next;let persisted=true;try{localStorage.setItem(PICK_LIST_KEY,JSON.stringify(next));}catch{persisted=false;}update();status.textContent=persisted?'Selections saved in this browser.':'Selections are available this session. Export them because browser storage is unavailable.';return persisted;}
export function initPickList(){
 if(dialog)return;dialog=el('dialog',undefined,'pick-list-dialog');dialog.id='my-picks-dialog';dialog.setAttribute('aria-labelledby','my-picks-title');
 const header=el('div',undefined,'pick-list-header'),title=el('h2','My picks');title.id='my-picks-title';const close=el('button','Close','action-btn outline');close.type='button';close.addEventListener('click',()=>dialog.close());header.append(title,close);
 status=el('p','Selections save only in this browser.','helper-text');status.id='my-picks-status';status.setAttribute('role','status');body=el('div',undefined,'pick-list-body');
 const actions=el('div',undefined,'generator-actions'),exportButton=el('button','Export selections','action-btn'),clear=el('button','Clear list','action-btn outline');exportButton.type=clear.type='button';exportButton.addEventListener('click',()=>download({exportedAt:new Date().toISOString(),picks:selections().map(p=>({...p,statusAtExport:pickState(p)})),note:'Research selections, not a placed wager or a joint win probability. Confirm current offers and related-game exposure.'}));clear.addEventListener('click',()=>save([]));actions.append(exportButton,clear);
 dialog.append(header,el('p','Choose across games and sports. Related games, players and teams can share risk; this list is not a sportsbook combo quote.','helper-text'),status,body,actions);document.body.append(dialog);
 dock=el('button','My picks · 0','pick-list-dock');dock.id='my-picks-open';dock.type='button';dock.setAttribute('aria-haspopup','dialog');dock.setAttribute('aria-live','polite');dock.addEventListener('click',()=>{update();dialog.showModal();});document.body.append(dock);update();
 window.addEventListener('storage',e=>{if(e.key===PICK_LIST_KEY){state=null;selections();update();}});
}
export function pickButton(value){
 initPickList();const pick=normalizePick(value),button=el('button',selections().some(p=>p.key===pick.key)?'In My picks':'Add to My picks','action-btn outline pick-add');button.type='button';button.dataset.pickKey=pick.key;button.setAttribute('aria-pressed',String(selections().some(p=>p.key===pick.key)));
 button.addEventListener('click',()=>{try{if(selections().some(p=>p.key===pick.key)){status.textContent='This market is already in My picks. Remove it here to change its side or line.';update();dialog.showModal();return;}if(save(addPick(selections(),pick))){status.textContent='Selection added. Open My picks to review games and prices.';dock.focus({preventScroll:true});}else dialog.showModal();}catch(error){status.textContent=error.message;update();dialog.showModal();}dock.textContent=`My picks · ${selections().length}`;});return button;
}
