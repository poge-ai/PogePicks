export const MAX_SCAN_GAMES=6;
export function selectedGames(games,ids){
 if(!Array.isArray(ids)||!ids.length||ids.length>MAX_SCAN_GAMES||new Set(ids).size!==ids.length)throw Error(`Choose 1–${MAX_SCAN_GAMES} different games.`);
 const matches=ids.map(id=>games.find(g=>g.id===id));if(matches.some(g=>!g))throw Error('A selected game is no longer available. Reload games and review the selection.');return matches;
}
/** Separate requests preserve each event's identity, quote timestamps and failure outcome. */
export async function scanGames(games,scan,{onProgress=()=>{},isCurrent=()=>true}={}){
 if(!games.length||games.length>MAX_SCAN_GAMES||new Set(games.map(g=>g.id)).size!==games.length)throw Error(`Choose 1–${MAX_SCAN_GAMES} games.`);
 const reports=[],failures=[];
 for(const [index,game] of games.entries()){
  if(!isCurrent())return {reports,failures,cancelled:true};
  onProgress(index+1,games.length,game);
  try{const report=await scan(game);if(!isCurrent())return {reports,failures,cancelled:true};reports.push(report);}catch(error){failures.push({eventId:game.id,message:error.message||'This game could not be scanned.'});}
 }
 return {reports,failures,cancelled:!isCurrent()};
}
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
export function gameSelection({id,label='Choose games to scan',onScan}={}){
 const root=el('details',undefined,'multi-game-control'),summary=el('summary',label),options=el('div',undefined,'multi-game-options'),note=el('p',`Choose up to ${MAX_SCAN_GAMES} games. Only pressing Scan selected games requests research.`,'helper-text'),count=el('p','0 games selected','helper-text'),button=el('button','Scan selected games','action-btn'),clear=el('button','Clear game selection','action-btn outline'),actions=el('div',undefined,'generator-actions');
 root.id=id;count.id=id+'-count';count.setAttribute('role','status');button.id=id+'-scan';button.type=clear.type='button';button.disabled=true;actions.append(button,clear);root.append(summary,note,options,count,actions);let games=[],chosen=new Set(),disabled=false,reason='';
 function update(){count.textContent=`${chosen.size} of ${MAX_SCAN_GAMES} games selected${reason?' · '+reason:''}`;button.disabled=disabled||!chosen.size||chosen.size>MAX_SCAN_GAMES||!!reason;clear.disabled=disabled;}
 clear.addEventListener('click',()=>{chosen.clear();for(const input of options.querySelectorAll('input'))input.checked=false;update();});
 button.addEventListener('click',()=>{try{void onScan(selectedGames(games,[...chosen]));}catch(error){count.textContent=error.message;}});
 return {element:root,note,setGames(next){games=next;chosen=new Set([...chosen].filter(id=>games.some(g=>g.id===id)));options.replaceChildren();for(const game of games){const row=el('label'),input=el('input');input.type='checkbox';input.value=game.id;input.checked=chosen.has(game.id);input.disabled=disabled;input.addEventListener('change',()=>{if(input.checked)chosen.add(game.id);else chosen.delete(game.id);update();});row.append(input,el('span',`${game.label} · ${new Date(game.startsAt).toLocaleString()}`));options.append(row);}if(!games.length)options.append(el('p','Load games to choose a slate.','helper-text'));update();},setDisabled(value,message=''){disabled=value;reason=message;for(const input of options.querySelectorAll('input'))input.disabled=value;update();}};
}
