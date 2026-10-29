/** The Odds API bookmaker selectors. Keep user filters separate from API credentials. */
export const BOOKMAKERS = Object.freeze([
  {key:'draftkings',label:'DraftKings',group:'Sportsbooks'},
  {key:'fanduel',label:'FanDuel',group:'Sportsbooks'},
  {key:'betmgm',label:'BetMGM',group:'Sportsbooks'},
  {key:'betrivers',label:'BetRivers',group:'Sportsbooks'},
  {key:'williamhill_us',label:'Caesars',group:'Sportsbooks'},
  {key:'fanatics',label:'Fanatics',group:'Sportsbooks'},
  {key:'betonlineag',label:'BetOnline',group:'Sportsbooks'},
  {key:'espnbet',label:'theScore Bet',group:'Sportsbooks'},
  {key:'polymarket',label:'Polymarket',group:'Exchanges'},
  {key:'polymarket_us',label:'Polymarket US',group:'Exchanges'},
  {key:'kalshi',label:'Kalshi',group:'Exchanges'},
  {key:'novig',label:'Novig',group:'Exchanges'},
  {key:'prophetx',label:'ProphetX',group:'Exchanges'}
]);
const ALLOWED = new Set(BOOKMAKERS.map(b=>b.key));
const PRESETS = {us:'US sportsbooks',us_ex:'US exchanges',all_us:'All US books + exchanges'};
// Requiring explicit bookmaker ids prevents arbitrary upstream query strings.
export function resolveBookSelection(raw='us') {
  if(raw==null || raw==='')raw='us';
  if(Object.hasOwn(PRESETS,raw))return {mode:'regions',value:raw==='all_us'?'us,us2,us_ex':raw,label:PRESETS[raw],id:raw};
  if(ALLOWED.has(raw))raw='custom:'+raw;
  if(typeof raw!=='string' || !raw.startsWith('custom:'))throw new Error('Invalid sportsbook selection.');
  const parts=raw.slice(7).split(',');
  if(parts.length<1 || parts.length>10 || parts.some(p=>!ALLOWED.has(p)) || new Set(parts).size!==parts.length)
    throw new Error('Choose 1–10 unique sportsbooks from the supported list.');
  const keys=parts.slice().sort();
  return {mode:'bookmakers',value:keys.join(','),label:keys.map(k=>BOOKMAKERS.find(b=>b.key===k).label).join(', '),id:'custom:'+keys.join(','),keys};
}
export function customSelection(keys){return resolveBookSelection('custom:'+keys.join(','));}
export const SOURCE_PREF_KEY='statedge_bookmakers_v167';
export const bookLabel=key=>BOOKMAKERS.find(b=>b.key===key)?.label||key;
export function sourcePreference(value){
 const fallback=['draftkings','fanduel','betmgm'],keys=Array.isArray(value?.keys)?[...new Set(value.keys.filter(k=>ALLOWED.has(k)))].slice(0,10):fallback;
 if(value?.preset==='custom')return {preset:'custom',keys};
 try{const selected=resolveBookSelection(typeof value==='string'?value:value?.preset||'us');return {preset:selected.id,keys:selected.keys||keys};}catch{return {preset:'us',keys};}
}
export const sourceRaw=pref=>pref.preset==='custom'?'custom:'+pref.keys.join(','):pref.preset;
export function sourceExplanation(raw){
 let choice;try{choice=resolveBookSelection(raw);}catch{return 'Choose at least one site, up to ten. Your choice has not been replaced with a broader source group.';}
 if(choice.mode==='regions')return choice.id==='us_ex'?'Exchange quotes returned by your connected feed. Coverage varies by exchange and market.':choice.id==='all_us'?'Search all supported US source groups. This can use more credits than one site.':'Compare regular US sportsbook quotes returned by your connected feed.';
 const exchange=choice.keys.some(k=>BOOKMAKERS.find(b=>b.key===k)?.group==='Exchanges');
 return `Request only ${choice.label} through The Odds API.${exchange?' Exchange player props may be unavailable; try team moneylines or game totals in Line shopping.':''}${choice.keys.some(k=>k==='polymarket'||k==='polymarket_us')?' Polymarket and Polymarket US are separate sources.':''}`;
}
/** A profile cannot silently turn an explicit venue request into quotes from other sites. */
export function sourceForProfile(raw,profile){
 const requested=resolveBookSelection(raw);
 if(requested.mode!=='bookmakers'||!profile?.books?.length)return {requested,effective:requested,notice:null};
 const allowed=requested.keys.filter(k=>profile.books.includes(k));
 if(!allowed.length)throw Object.assign(Error(`${requested.label} is excluded by your active Book profile. Add the site in Research tools → Book profiles, or activate another profile.`),{status:409,code:'SOURCE_PROFILE_CONFLICT'});
 const effective=customSelection(allowed);return {requested,effective,notice:allowed.length===requested.keys.length?null:`Your active Book profile limits the request to ${effective.label}.`};
}
