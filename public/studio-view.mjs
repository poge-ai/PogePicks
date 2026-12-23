import {BOARD_KEY,researchCard,parseBoard,cardStats,filterCards,writeup,researchSvg} from './research-studio.mjs';
const VIEW_KEY='pogepicks_board_view_v1';
const el=(tag,cls,value)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(value!==undefined)node.textContent=value;return node;};
const $=id=>document.getElementById(id);
const rate=stats=>stats.decided?`${Math.round(stats.hitRate*100)}%`:'—';
const title=card=>`${card.direction.toUpperCase()} ${card.target} ${card.statLabel}`;
const WINDOWS=[['L5','l5'],['L10','l10'],['L20','l20'],['H2H','h2h']];
function strip(results){
 const node=el('div','result-strip');node.setAttribute('role','img');
 node.setAttribute('aria-label',`Newest games first: ${results.join(', ')}`);
 for(const result of results){const dot=el('span','result-cell '+result);dot.title=result;dot.setAttribute('aria-hidden','true');node.append(dot);}
 return node;
}
function statTile(stats,label){
 const tone=!stats.decided?'none':stats.hitRate>=.7?'hot':stats.hitRate>=.5?'warm':'cold';
 const cell=el('div',`${stats.decided&&stats.hitRate>=.7?'history-stat tile-strong':'history-stat'} rate-${tone}`);
 if(label)cell.append(el('small','',label));
 cell.append(el('strong','',rate(stats)),el('span','',stats.count?`${stats.hits}/${stats.decided} · ${stats.count} G`:'No sample'));
 cell.title=`${stats.count} games; ${stats.pushes} pushes excluded from decided count`;
 return cell;
}
function tiles(stats){const box=el('div','history-tiles');for(const [label,key] of WINDOWS)box.append(statTile(stats[key],label));return box;}
function identity(card){
 const head=el('div','board-card-head'),avatar=el('span','entity-monogram',card.entity.split(' ').map(s=>s[0]).slice(0,2).join(''));
 const names=el('div');names.append(el('small','board-context',`${card.sport} · ${card.split==='all'?'All locations':card.split}${card.opponent!=='all'?' · vs '+card.opponent:''}`),el('h3','',card.entity));
 head.append(avatar,names);return head;
}
const STEPS=[
 ['Check the source','Confirm the latest completed game, provider and stat coverage in Data Center. Missing values are not zero.','source-center'],
 ['Understand opportunity','Check current availability, starting role and playing time. For NFL receiving props, snaps, routes and target share help explain opportunity; verify them with a trusted source. PogePicks does not currently supply these metrics.','analyzer'],
 ['Compare the windows','Compare L5, L10 and L20 counts and averages. A short streak can reverse; note pushes and the actual number of games.','analyzer'],
 ['Review the matchup','Select an opponent in Deeper research, then review earlier meetings and location splits. H2H can be small and is not a current defensive ranking.','research'],
 ['Shop the exact contract','Compare the same line and side, provider timestamp and settlement rules. A better price does not establish a winning probability.','odds'],
 ['Check the whole ticket','Review correlated plays, stake and current book quote before using the NBA combo builder. Research notes are your assessment, not an automatic betting signal.','combo']
];
export function initResearchStudio({getContext,navigate}){
 let cards=[],view='rows';
 try{cards=parseBoard(localStorage.getItem(BOARD_KEY));view=localStorage.getItem(VIEW_KEY)==='cards'?'cards':'rows';}catch{}
 let current=null,composition=null,step=0,edited=false;const notes=new Map();
 function feedback(message){$('studio-feedback').textContent=message;$('board-feedback').textContent=message;}
 function persist(){
  try{localStorage.setItem(BOARD_KEY,JSON.stringify(cards));return true;}
  catch{feedback('Browser storage is full or blocked. Changes will last only for this session.');return false;}
 }
 $('research-board').dataset.refineOpen='false';
 $('board-refine-toggle').addEventListener('click',()=>{
  const open=$('research-board').dataset.refineOpen!=='true';
  $('research-board').dataset.refineOpen=String(open);$('board-refine-toggle').setAttribute('aria-expanded',String(open));
 });
 function applyView(){
  $('research-board').dataset.view=view;
  for(const button of document.querySelectorAll('[data-board-view]'))button.setAttribute('aria-pressed',String(button.dataset.boardView===view));
 }
 for(const button of document.querySelectorAll('[data-board-view]'))button.addEventListener('click',()=>{
  view=button.dataset.boardView;applyView();try{localStorage.setItem(VIEW_KEY,view);}catch{feedback('View changed for this session; browser storage is unavailable.');}
 });
 function compose(card){
  composition=card;edited=false;const box=$('writeup-angles');box.replaceChildren();const stats=cardStats(card);
  for(const [key,name] of [['l5','Last 5'],['l10','Last 10'],['l20','Last 20'],['h2h','Head-to-head'],['all','All loaded']]){
   const label=el('label','angle-chip'),input=el('input');input.type='checkbox';input.value=key;input.checked=['l5','l10'].includes(key);input.disabled=!stats[key].count;
   label.append(input,document.createTextNode(`${name} · ${stats[key].hits}/${stats[key].decided}`));box.append(label);
   input.addEventListener('change',()=>{
    if(edited){$('writeup-rebuild').hidden=false;$('writeup-status').textContent='Your edits are kept. Use “Replace draft” if you want to rebuild the text with these angles.';}
    else generate();
   });
  }
  generate();$('writeup-status').textContent='Text is editable. Downloaded image uses the recorded L10 snapshot.';$('writeup-dialog').showModal();
 }
 function generate(){
  if(!composition)return;
  $('writeup-text').value=writeup(composition,[...$('writeup-angles').querySelectorAll('input:checked')].map(node=>node.value));
  edited=false;$('writeup-rebuild').hidden=true;
 }
 $('writeup-text').addEventListener('input',()=>{edited=true;});
 $('writeup-rebuild').addEventListener('click',()=>{generate();$('writeup-status').textContent='Draft replaced using the selected historical angles.';});
 function actions(card){
  const box=el('div','board-actions'),write=el('button','action-btn outline','Write it up'),remove=el('button','subtle-btn','Remove');write.type=remove.type='button';
  write.setAttribute('aria-label',`Write up ${card.entity} ${title(card)}`);remove.setAttribute('aria-label',`Remove ${card.entity} ${title(card)}`);
  write.addEventListener('click',()=>compose(card));
  remove.addEventListener('click',()=>{cards=cards.filter(item=>item.key!==card.key);const saved=persist();render();if(saved)feedback('Saved line removed.');});
  box.append(write,remove);return box;
 }
 function render(){
  const box=$('board-items'),tableBody=$('board-rows');box.replaceChildren();tableBody.replaceChildren();
  const shown=filterCards(cards,{search:$('board-search').value,sport:$('board-league').value,side:$('board-side').value,sort:$('board-sort').value});
  const refinements=Number($('board-league').value!=='all')+Number($('board-side').value!=='all')+Number($('board-sort').value!=='recent');
  $('board-refine-toggle').textContent=refinements?`Filters · ${refinements}`:'Filters & sort';
  $('board-count').textContent=`${shown.length} of ${cards.length} saved lines · historical snapshots`;
  $('board-table-wrap').hidden=!shown.length;
  if(!shown.length){
   const empty=el('div','studio-empty');empty.append(el('strong','',cards.length?'No matching research':'Start with a line you want to understand'),el('p','',cards.length?'Try a different search or league.':'Load a player’s real game logs in Analysis, choose a line, then select Save to research board.'));
   const link=el('a','action-btn outline','Open player analysis →');link.href='#analyzer';empty.append(link);box.append(empty);box.classList.add('has-empty');return;
  }
  box.classList.remove('has-empty');
  for(const card of shown){
   const stats=cardStats(card),streak=stats.kind==='push'?'Latest game pushed':`${stats.streak} consecutive ${stats.kind==='hit'?(stats.streak===1?'hit':'hits'):(stats.streak===1?'miss':'misses')}`;
   const sample=`${stats.all.decided} decided games${stats.all.decided<20?' · Small sample':''}`;
   const source=`${card.source} · Saved ${new Date(card.savedAt).toLocaleString()}`;
   const article=el('article','board-card');
   article.append(identity(card),el('p','selection-chip '+card.direction,title(card)),el('p','board-sample',sample),tiles(stats),strip(stats.results),el('p','streak-label',streak),el('small','snapshot-source',source),actions(card));box.append(article);
   const row=el('tr','board-research-row'),selection=el('td','board-selection');
   selection.append(identity(card),el('p','selection-chip '+card.direction,title(card)),el('p','board-sample',sample));
   const metadata=el('details','board-source');metadata.append(el('summary','','Source & time'),el('p','snapshot-source',source));row.append(selection);
   for(const [,key] of WINDOWS){const cell=el('td');cell.append(statTile(stats[key]));row.append(cell);}
   const recent=el('td','board-recent');recent.append(strip(stats.results),el('span','streak-label',streak));
   const action=el('td'),buttons=actions(card);buttons.insertBefore(metadata,buttons.lastElementChild);action.append(buttons);row.append(recent,action);tableBody.append(row);
  }
 }
 for(const id of ['board-search','board-league','board-side','board-sort'])$(id).addEventListener(id==='board-search'?'input':'change',render);
 $('pin-research').addEventListener('click',()=>{
  try{const card=researchCard(getContext());cards=[card,...cards.filter(item=>item.key!==card.key)].slice(0,32);const saved=persist();render();if(saved)feedback(`${card.entity} saved to your research board.`);}
  catch(error){feedback(error.message);}
 });
 $('compose-research').addEventListener('click',()=>{try{compose(researchCard(getContext()));}catch(error){feedback(error.message);}});
 $('writeup-copy').addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText($('writeup-text').value);$('writeup-status').textContent='Research text copied.';}
  catch{$('writeup-status').textContent='Select the text and copy it with Ctrl+C or Command+C.';}
 });
 $('writeup-save').addEventListener('click',()=>{
  if(!composition)return;
  const url=URL.createObjectURL(new Blob([researchSvg(composition)],{type:'image/svg+xml'})),anchor=el('a');anchor.href=url;anchor.download='pogepicks-research.svg';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('writeup-status').textContent='Saved research image (SVG).';
 });
 $('writeup-close').addEventListener('click',()=>$('writeup-dialog').close());
 function renderStep(){
  const [name,body,target]=STEPS[step];$('guide-step-title').textContent=name;$('guide-step-body').textContent=body;$('guide-progress').textContent=`${step+1} of ${STEPS.length}`;$('guide-prev').disabled=step===0;$('guide-next').disabled=step===STEPS.length-1;
  const saved=notes.get(current?.key||'unselected')||{};
  for(const button of $('guide-choices').querySelectorAll('button')){const selected=saved[step]===button.dataset.choice;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));}
  $('guide-context').textContent=current?`${current.entity} · ${title(current)}`:'Choose a real line in Analysis. Your checklist is a personal assessment.';
  $('guide-open-section').onclick=()=>{
   $('guide-dialog').close();navigate(target==='source-center'?'analyzer':target);
   if(target==='source-center'){const details=$('source-center').closest('details');if(details)details.open=true;$('source-center').scrollIntoView({block:'center'});}
  };
 }
 $('open-research-guide').addEventListener('click',()=>{renderStep();$('guide-dialog').showModal();});
 $('guide-close').addEventListener('click',()=>$('guide-dialog').close());
 $('guide-prev').addEventListener('click',()=>{step=Math.max(0,step-1);renderStep();});
 $('guide-next').addEventListener('click',()=>{step=Math.min(STEPS.length-1,step+1);renderStep();});
 for(const button of $('guide-choices').querySelectorAll('button'))button.addEventListener('click',()=>{
  const key=current?.key||'unselected',saved=notes.get(key)||{};saved[step]=saved[step]===button.dataset.choice?null:button.dataset.choice;notes.set(key,saved);renderStep();
 });
 applyView();render();
 return {update(){
  try{current=researchCard(getContext());}catch{current=null;}
  $('pin-research').disabled=$('compose-research').disabled=!current;
  const box=$('analysis-history-tiles');box.replaceChildren();
  if(current){const stats=cardStats(current);box.append(tiles(stats),strip(stats.results));$('analysis-history-note').textContent='Newest games first · H2H uses the selected opponent · pushes excluded from hit-rate denominators.';}
  else $('analysis-history-note').textContent='Load actual game records to see L5 / L10 / L20 and head-to-head counts.';
 }};
}
