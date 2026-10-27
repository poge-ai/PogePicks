/** Local-only helpers for PogePicks v1.5.2. No network or external packages. */
export const SETTINGS_KEY = 'statedge_preferences_v152';
const SPORTS = new Set(['NBA','NFL','MLB','NHL']);
const MODES = new Set(['team','player']);
const WINDOWS = new Set(['5','10','20','40','all']);
const DIRECTIONS = new Set(['over','under']);
export function safePreferences(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const sport=SPORTS.has(value.sport)?value.sport:'NBA';
  const mode=MODES.has(value.mode)?value.mode:'team';
  const direction=DIRECTIONS.has(value.direction)?value.direction:'over';
  const window=WINDOWS.has(String(value.window))?String(value.window):'10';
  const teamCode=typeof value.teamCode==='string' && /^[A-Z0-9]{2,4}$/.test(value.teamCode)?value.teamCode:'CHI';
  const entity=typeof value.entity==='string'?value.entity.slice(0,100):'';
  const stat=typeof value.stat==='string' && /^[a-z_]{1,50}$/.test(value.stat)?value.stat:'points';
  const target=typeof value.target==='number' && Number.isFinite(value.target) && value.target>=0 && value.target<=100000?value.target:24.5;
  const market=typeof value.market==='string' && /^[a-z_]{1,50}$/.test(value.market)?value.market:'';
  return {sport,mode,teamCode,entity,stat,target,direction,window,market};
}
function csvEscape(value) {
  // Keep exports usable by spreadsheets while blocking CSV formula injection in free-text fields.
  let text=String(value ?? '');
  if (/^[\s]*[=+@\-\t\r]/.test(text) && !/^-?[0-9.]+$/.test(text)) text="'"+text;
  return /[",\r\n]/.test(text)?`"${text.replaceAll('"','""')}"`:text;
}
export function rowsToCSV(rows) {
  const cols=['sport','type','name','team','opponent','date','stat','value'];
  return [cols.join(','),...rows.map(row=>cols.map(c=>csvEscape(row[c])).join(','))].join('\r\n')+'\r\n';
}
export function sampleLabel(decided) {
  if(decided===0)return 'NO DECIDED GAMES';
  if(decided<5)return 'VERY SMALL SAMPLE';
  if(decided<10)return 'SMALL SAMPLE';
  return `${decided} DECIDED GAMES`;
}
export function summaryText({sport,mode,entity,stat,direction,target,window,summary,isDemo,dataMode}) {
  const decided=summary.decided;
  return [
    `PogePicks ${isDemo?'DEMO — FICTIONAL DATA':(dataMode==='live'?'AUTOMATIC GAME LOG ANALYSIS (SOURCE IN DATA CENTER)':'IMPORTED GAME LOG ANALYSIS')}`,
    `${sport} • ${mode==='team'?'Team':'Player'}: ${entity||'Not selected'}`,
    `${stat}: ${direction.toUpperCase()} ${target} | ${window==='all'?'All games':`Last ${window} games`}`,
    `Historical hit rate: ${decided?`${summary.hits}/${decided} (${(summary.hitRate*100).toFixed(1)}%)`:'Not available'}${summary.pushes?` | Pushes: ${summary.pushes}`:''}`,
    `Smoothed historical estimate: ${summary.count?(summary.estimate*100).toFixed(1)+'%':'Not available'} | Games: ${summary.count}`,
    `Sample: ${sampleLabel(decided)}`,
    isDemo?'Do not use for bets: all results are fictional demonstration data.':'Historical rates are descriptive only, not calibrated predictions or guarantees. No opponent/injury/playing-time adjustment.'
  ].join('\n');
}
