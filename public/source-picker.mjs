/** Shared, browser-local named-source controls. Changes never fetch prices. */
import {BOOKMAKERS,SOURCE_PREF_KEY,sourcePreference,sourceRaw,resolveBookSelection,sourceExplanation} from './bookmakers.mjs';
const option=(value,label)=>{const n=document.createElement('option');n.value=value;n.textContent=label;return n;};
export function bookChecklist(root,{keys=[],disabled=false,onChange,max=10}={}){
 root.replaceChildren();
 for(const book of BOOKMAKERS){const label=document.createElement('label');label.className='source-check';const input=document.createElement('input');input.type='checkbox';input.value=book.key;input.checked=keys.includes(book.key);input.disabled=disabled;
  input.addEventListener('change',()=>{const selected=[...root.querySelectorAll('input:checked')].map(n=>n.value);if(selected.length>max){input.checked=false;onChange?.(null,`Choose at most ${max} sites.`);return;}onChange?.(selected);root.querySelector(`input[value="${book.key}"]`)?.focus({preventScroll:true});});
  const name=document.createElement('span');name.textContent=book.label;const group=document.createElement('small');group.textContent=book.group;label.append(input,name,group);root.append(label);
 }
}
export function initSourcePicker({select,custom,choices,note,summary,onChange,storage=localStorage}={}){
 let pref;try{pref=sourcePreference(JSON.parse(storage.getItem(SOURCE_PREF_KEY)||'null'));}catch{pref=sourcePreference(null);}let disabled=false;const origin=Symbol('source-picker');
 select.replaceChildren();const groups=document.createElement('optgroup');groups.label='Source groups';groups.append(option('us','US sportsbooks'),option('us_ex','US exchanges'),option('all_us','All US sources'),option('custom','Choose several sites…'));select.append(groups);
 for(const group of ['Sportsbooks','Exchanges']){const box=document.createElement('optgroup');box.label=group+' · individual sites';for(const book of BOOKMAKERS.filter(b=>b.group===group))box.append(option('custom:'+book.key,book.label));select.append(box);}
 function render(){select.value=pref.preset;select.disabled=disabled;custom.hidden=pref.preset!=='custom';bookChecklist(choices,{keys:pref.keys,disabled,max:10,onChange:(keys,error)=>{if(error){note.textContent=error;return;}set({preset:'custom',keys});}});note.textContent=sourceExplanation(sourceRaw(pref))+' Changing a choice does not request prices.';if(summary){let label;try{label=resolveBookSelection(sourceRaw(pref)).label;}catch{label='Choose sites';}summary.textContent='Price sources · '+label;}}
 function set(value,{broadcast=true}={}){const next=sourcePreference(value),changed=JSON.stringify(next)!==JSON.stringify(pref);pref=next;render();try{storage.setItem(SOURCE_PREF_KEY,JSON.stringify(pref));}catch{}if(changed){onChange?.(sourceRaw(pref));if(broadcast)document.dispatchEvent(new CustomEvent('pogepicks:sourceschange',{detail:{origin,pref}}));}}
 select.addEventListener('change',()=>{const preset=select.value;set({preset,keys:preset.startsWith('custom:')?resolveBookSelection(preset).keys:pref.keys});});
 document.addEventListener('pogepicks:sourceschange',event=>{if(event.detail.origin!==origin)set(event.detail.pref,{broadcast:false});});render();
 return {get raw(){return sourceRaw(pref);},get valid(){try{resolveBookSelection(sourceRaw(pref));return true;}catch{return false;}},set,setDisabled:value=>{disabled=value;render();}};
}
