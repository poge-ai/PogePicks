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
  if(typeof raw!=='string' || !raw.startsWith('custom:'))throw new Error('Invalid sportsbook selection.');
  const parts=raw.slice(7).split(',');
  if(parts.length<1 || parts.length>10 || parts.some(p=>!ALLOWED.has(p)) || new Set(parts).size!==parts.length)
    throw new Error('Choose 1–10 unique sportsbooks from the supported list.');
  const keys=parts.slice().sort();
  return {mode:'bookmakers',value:keys.join(','),label:keys.map(k=>BOOKMAKERS.find(b=>b.key===k).label).join(', '),id:'custom:'+keys.join(','),keys};
}
export function customSelection(keys){return resolveBookSelection('custom:'+keys.join(','));}
