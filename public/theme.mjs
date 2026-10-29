/** PogePicks appearance settings — local only, no external requests. */
export const THEME_KEY='pogepicks_appearance_v178';
export const PALETTES={
 midnight:{label:'Midnight',bg:'#090a0c',side:'#0b0c0e',panel:'#111216',border:'#28292f',accent:'#c093ff'},
 ocean:{label:'Deep Ocean',bg:'#071925',side:'#081d2b',panel:'#102d3d',border:'#285166',accent:'#6ed9f2'},
 violet:{label:'Royal Violet',bg:'#150e25',side:'#17112b',panel:'#251b39',border:'#44365b',accent:'#c5a1fb'},
 forest:{label:'Forest',bg:'#091911',side:'#0b2018',panel:'#14291f',border:'#315443',accent:'#92e5a5'},
 graphite:{label:'Graphite',bg:'#14171d',side:'#191d25',panel:'#252b34',border:'#465362',accent:'#ecb981'}
};
const DEFAULT=Object.freeze({palette:'midnight',accent:PALETTES.midnight.accent});
export function validHex(value){return typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);}
export function normalizeTheme(value){
 const palette=typeof value?.palette==='string'&&Object.hasOwn(PALETTES,value.palette)?value.palette:DEFAULT.palette;
 const accent=validHex(value?.accent)?value.accent.toLowerCase():PALETTES[palette].accent;
 return {palette,accent};
}
export function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));}
export function mixColors(a,b,portion){const aa=rgb(a),bb=rgb(b);return '#'+aa.map((n,i)=>Math.round(n*(1-portion)+bb[i]*portion).toString(16).padStart(2,'0')).join('');}
export function contrastRatio(a,b){
 const luminance=hex=>{const c=rgb(hex).map(n=>{const v=n/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return .2126*c[0]+.7152*c[1]+.0722*c[2];};
 const l1=luminance(a),l2=luminance(b);return (Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);
}
export function readableAccent(hex,panel){let color=hex;for(let i=0;i<24&&contrastRatio(color,panel)<4.5;i++)color=mixColors(color,'#ffffff',.13);return color;}
export function themeVars(input){const theme=normalizeTheme(input),palette=PALETTES[theme.palette],accent=readableAccent(theme.accent,palette.panel);return {
 '--bg':palette.bg,'--side':palette.side,'--panel':palette.panel,'--panel-hi':mixColors(palette.panel,'#ffffff',.08),'--border':palette.border,
 '--mint':accent,'--mint-dark':mixColors(accent,palette.panel,.76),'--accent-ink':contrastRatio('#0b1320',accent)>=4.5?'#0b1320':'#ffffff',
 '--accent-original':theme.accent,'--purple':mixColors(accent,'#bba1f5',.6)
 };}
export function readTheme(storage){try{return normalizeTheme(JSON.parse(storage.getItem(THEME_KEY)));}catch{return {...DEFAULT};}}
export const DESIGN_KEY='pogepicks_charcoal_design_v113',PREVIOUS_THEME_KEY='pogepicks_previous_appearance_v113';
export function researchTheme(storage){
 const theme=readTheme(storage);
 try{if(storage.getItem(DESIGN_KEY)==='1')return {theme,migrated:false};storage.setItem(PREVIOUS_THEME_KEY,JSON.stringify(theme));storage.setItem(THEME_KEY,JSON.stringify(DEFAULT));storage.setItem(DESIGN_KEY,'1');return {theme:{...DEFAULT},migrated:true};}catch{return {theme,migrated:false};}
}
export function initAppearance({doc=document,storage=localStorage}={}){
 const root=doc.documentElement,paletteBox=doc.getElementById('theme-palettes'),color=doc.getElementById('theme-color'),hex=doc.getElementById('theme-hex'),status=doc.getElementById('theme-status');
 if(!paletteBox||!color||!hex||!status)return;
 const design=researchTheme(storage);let theme=design.theme;
 for(const [id,palette] of Object.entries(PALETTES)){
  const button=doc.createElement('button');button.type='button';button.className='palette-choice';button.dataset.palette=id;button.setAttribute('aria-pressed','false');button.title=palette.label;
  const mark=doc.createElement('span');mark.className='palette-mark';mark.style.background=`linear-gradient(130deg, ${palette.side} 50%,${palette.accent} 51%)`;
  const label=doc.createElement('span');label.textContent=palette.label;button.append(mark,label);paletteBox.append(button);
  button.addEventListener('click',()=>{theme={palette:id,accent:palette.accent};apply('Background palette updated and saved.');});
 }
 function apply(message='Appearance ready. Saved only in this browser.'){
  for(const [name,value] of Object.entries(themeVars(theme)))root.style.setProperty(name,value);
  root.dataset.theme=theme.palette;
  color.value=theme.accent;hex.value=theme.accent.toUpperCase();
  for(const button of paletteBox.querySelectorAll('button')){const active=button.dataset.palette===theme.palette;button.classList.toggle('selected',active);button.setAttribute('aria-pressed',String(active));}
  status.textContent=message;doc.defaultView?.dispatchEvent(new Event('pogepicks:themechange'));try{storage.setItem(THEME_KEY,JSON.stringify(theme));}catch{status.textContent='Appearance updated. Your browser is blocking saved settings.';}
 }
 color.addEventListener('input',()=>{theme={...theme,accent:color.value};apply('Accent changed and saved.');});
 hex.addEventListener('change',()=>{const value=hex.value.trim();if(!validHex(value)){hex.value=theme.accent.toUpperCase();status.textContent='Enter a six-digit HEX color, for example #5BE5B4.';return;}theme={...theme,accent:value.toLowerCase()};apply('Custom color applied and saved.');});
 doc.getElementById('theme-reset')?.addEventListener('click',()=>{theme={...DEFAULT};apply('PogePicks colors restored to the Midnight default.');});
 const previous=doc.getElementById('theme-previous');try{if(previous&&storage.getItem(PREVIOUS_THEME_KEY)){previous.hidden=false;previous.addEventListener('click',()=>{theme=normalizeTheme(JSON.parse(storage.getItem(PREVIOUS_THEME_KEY)));apply('Previous colors restored.');});}}catch{}
 apply(design.migrated?'Charcoal and violet design applied for this update. You can choose any palette or restore your previous colors.':undefined);
 return {getTheme:()=>({...theme}),setTheme:next=>{theme=normalizeTheme(next);apply();}};
}
