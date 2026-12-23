/** Pure calculations and CSV utilities shared by the UI and tests. */
export const SPORT_KEYS = {
  NBA: 'basketball_nba',
  NFL: 'americanfootball_nfl',
  MLB: 'baseball_mlb',
  NHL: 'icehockey_nhl'
};

export const STATS = {
  NBA: {player: ['points','rebounds','assists','threes','points_rebounds','points_assists','rebounds_assists','points_rebounds_assists','blocks','steals','blocks_steals','turnovers'], team: ['points','rebounds','assists']},
  NFL: {player: ['pass_yds','rush_yds','rec_yds','receptions','pass_tds'], team: ['points','pass_yds','rush_yds']},
  MLB: {player: ['hits','total_bases','strikeouts','rbis'], team: ['runs','hits','total_bases']},
  NHL: {player: ['shots_on_goal','goals','assists','points','saves'], team: ['goals','shots_on_goal','saves']}
};
export const STAT_LABELS = {
  points: 'Points', rebounds: 'Rebounds', assists: 'Assists', threes: '3-pointers',
  points_rebounds:'Points + Rebounds', points_assists:'Points + Assists', rebounds_assists:'Rebounds + Assists',
  points_rebounds_assists:'Points + Rebounds + Assists', blocks:'Blocks', steals:'Steals',
  blocks_steals:'Blocks + Steals', turnovers:'Turnovers',
  pass_yds: 'Passing yards', rush_yds: 'Rushing yards', rec_yds: 'Receiving yards',
  receptions: 'Receptions', pass_tds: 'Passing TDs', hits: 'Hits', total_bases: 'Total bases',
  strikeouts: 'Strikeouts', rbis: 'RBIs', runs: 'Runs', shots_on_goal: 'Shots on goal',
  goals: 'Goals', saves: 'Saves'
};
export const PROP_MARKETS = {
  NBA: {player_points: 'Points', player_rebounds: 'Rebounds', player_assists: 'Assists', player_threes: '3-pointers',
    player_points_rebounds:'Points + Rebounds',player_points_assists:'Points + Assists',
    player_rebounds_assists:'Rebounds + Assists',player_points_rebounds_assists:'Points + Rebounds + Assists',
    player_blocks:'Blocks',player_steals:'Steals',player_blocks_steals:'Blocks + Steals',player_turnovers:'Turnovers',
    player_points_alternate:'Points (alternate lines)',player_rebounds_alternate:'Rebounds (alternate lines)',player_assists_alternate:'Assists (alternate lines)',player_threes_alternate:'3-pointers (alternate lines)'},
  NFL: {player_pass_yds: 'Passing yards', player_rush_yds: 'Rushing yards', player_reception_yds: 'Receiving yards', player_receptions: 'Receptions', player_pass_tds: 'Passing TDs'},
  MLB: {batter_hits: 'Batter hits', batter_total_bases: 'Total bases', pitcher_strikeouts: 'Pitcher strikeouts', batter_rbis: 'Batter RBIs',pitcher_outs:'Pitcher outs'},
  NHL: {player_points:'Points',player_shots_on_goal: 'Shots on goal', player_goals: 'Goals', player_assists: 'Assists', player_total_saves: 'Saves'}
};
export const MARKET_TO_STAT = {
  player_points: 'points', player_rebounds: 'rebounds', player_assists: 'assists',
  player_threes: 'threes', player_points_rebounds:'points_rebounds',
  player_points_alternate:'points',player_rebounds_alternate:'rebounds',player_assists_alternate:'assists',player_threes_alternate:'threes',
  player_points_assists:'points_assists', player_rebounds_assists:'rebounds_assists',
  player_points_rebounds_assists:'points_rebounds_assists',player_blocks:'blocks',
  player_steals:'steals',player_blocks_steals:'blocks_steals',player_turnovers:'turnovers',player_pass_yds: 'pass_yds', player_rush_yds: 'rush_yds',
  player_reception_yds: 'rec_yds', player_receptions: 'receptions', player_pass_tds: 'pass_tds',
  batter_hits: 'hits', batter_total_bases: 'total_bases', pitcher_strikeouts: 'strikeouts',
  pitcher_outs:'pitcher_outs',batter_rbis: 'rbis', player_shots_on_goal: 'shots_on_goal', player_goals: 'goals', player_total_saves: 'saves'
};
export const DEFAULT_LINES = {
  pitcher_outs:17.5,
  points:24.5, rebounds:7.5, assists:5.5, threes:2.5,
  points_rebounds:31.5,points_assists:29.5,rebounds_assists:12.5,points_rebounds_assists:36.5,
  blocks:0.5,steals:1.5,blocks_steals:2.5,turnovers:2.5,pass_yds:239.5,
  rush_yds:69.5, rec_yds:64.5, receptions:4.5, pass_tds:1.5,
  hits:0.5, total_bases:1.5, strikeouts:5.5, rbis:0.5,
  runs:4.5, shots_on_goal:2.5, goals:0.5, saves:26.5
};

/** Composite metrics are SUMS in the SAME match; never sum different game days.
 * Missing one component means no composite result for that game. Explicitly
 * imported composite stats take precedence over calculated values.
 */
export const COMPOSITES={
 NBA:{points_rebounds:['points','rebounds'],points_assists:['points','assists'],rebounds_assists:['rebounds','assists'],
      points_rebounds_assists:['points','rebounds','assists'],blocks_steals:['blocks','steals']},
 NHL:{points:['goals','assists']}
};
export function availableImportedStats(rows,sport,type,name){
 const matching=rows.filter(r=>r.sport===sport&&r.type===type&&r.name===name);
 const direct=new Set(matching.map(r=>r.stat));
 for(const [stat,components] of Object.entries(COMPOSITES[sport]||{})){
   if(components.every(c=>direct.has(c))&&derivedGameRows(rows,sport,type,name,stat).length) direct.add(stat);
 }
 return [...direct];
}
export function derivedGameRows(rows,sport,type,name,stat){
 const raw=rows.filter(r=>r.sport===sport&&r.type===type&&r.name===name&&r.stat===stat);
 if(raw.length)return raw;
 const components=COMPOSITES[sport]?.[stat];if(!components)return [];
 const games=new Map();
 for(const r of rows){
  if(r.sport!==sport||r.type!==type||r.name!==name||!components.includes(r.stat))continue;
  const key=JSON.stringify([r.date,r.team,r.opponent]);
  if(!games.has(key))games.set(key,{parts:new Map(),row:r});
  const game=games.get(key);
  if(!game.parts.has(r.stat))game.parts.set(r.stat,r.value);
  else game.parts.set(r.stat,NaN); // duplicate game/stat is ambiguous: don't fabricate a sum
 }
 return [...games.values()].filter(g=>components.every(k=>Number.isFinite(g.parts.get(k))))
   .map(g=>({...g.row,stat,value:components.reduce((total,k)=>total+g.parts.get(k),0),derived:true}));
}

/** Results are strictly over/under the target; an exact match is a push. */
export function outcome(value, target, direction = 'over') {
  if (value === target) return 'push';
  return direction === 'under' ? (value < target ? 'hit' : 'miss') : (value > target ? 'hit' : 'miss');
}
export function americanFairOdds(probability) {
  if (!(probability > 0 && probability < 1)) return '—';
  const number = probability >= 0.5 ? -100 * probability / (1 - probability) : 100 * (1 - probability) / probability;
  return `${number > 0 ? '+' : '−'}${Math.round(Math.abs(number))}`;
}
export function summarize(rows, target, direction = 'over') {
  const values = rows.map(r => Number(r.value)).filter(Number.isFinite);
  const results = values.map(v => outcome(v, target, direction));
  const hits = results.filter(r => r === 'hit').length;
  const misses = results.filter(r => r === 'miss').length;
  const pushes = results.filter(r => r === 'push').length;
  const decided = hits + misses;
  if (!values.length) return {count: 0, hits:0, misses:0, pushes:0, decided:0, hitRate:null, estimate:null, avg:null, median:null, std:null, highest:null, lowest:null, streak:0, streakKind:null, fairOdds:'—'};
  const sorted = [...values].sort((a,b) => a-b);
  const avg = values.reduce((a,b) => a+b,0) / values.length;
  const middle = Math.floor(values.length/2);
  const median = values.length % 2 ? sorted[middle] : (sorted[middle-1]+sorted[middle])/2;
  const std = Math.sqrt(values.reduce((acc,v) => acc + (v-avg)**2,0) / values.length);
  // The Beta(2,2) posterior mean assumes exchangeable Bernoulli hit/miss observations.
  // It is a simple smoothing heuristic, NOT a forecast that incorporates injuries, minutes or opponent defense.
  const estimate = (hits + 2) / (decided + 4);
  const streakKind = results.find(r => r !== 'push') || null;
  let streak = 0;
  for (const r of results) { if (r === streakKind) streak++; else if (r !== 'push') break; }
  return {count:values.length,hits,misses,pushes,decided,hitRate:decided ? hits/decided : null,
    estimate,avg,median,std,highest:sorted.at(-1),lowest:sorted[0],streak,streakKind,
    fairOdds:americanFairOdds(estimate)};
}

/** RFC4180-compatible enough for spreadsheet CSV: handles escaped quotes, commas, CRLF, newlines in quotes. */
export function parseCSV(text) {
  const output = [];
  let row = [], cell = '', quoted = false;
  const input = String(text).replace(/^\uFEFF/, '');
  for (let i=0; i<input.length; i++) {
    const c = input[i];
    if (c === '"') {
      if (quoted && input[i+1] === '"') {cell += '"'; i++;}
      else quoted = !quoted;
    } else if (c === ',' && !quoted) {row.push(cell); cell = '';}
    else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && input[i+1] === '\n') i++;
      row.push(cell); if (row.some(x => x.trim() !== '')) output.push(row);
      row = []; cell = '';
    } else cell += c;
  }
  if (quoted) throw Error('The CSV has an unclosed quoted field.');
  row.push(cell);
  if (row.some(x => x.trim() !== '')) output.push(row);
  return output;
}

export function importGameLogs(text) {
  const lines = parseCSV(text);
  if (!lines.length) throw Error('The CSV file is empty.');
  const header = lines[0].map(s => s.trim().toLowerCase());
  const required = ['sport','type','name','team','opponent','date','stat','value'];
  const missing = required.filter(h => !header.includes(h));
  if (missing.length) throw Error('Missing required columns: ' + missing.join(', '));
  if (lines.length > 10001) throw Error('Please import at most 10,000 data rows at a time.');
  const dates = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0,10) === d;
  return lines.slice(1).map((cells, i) => {
    const row = Object.fromEntries(header.map((h, j) => [h, (cells[j] || '').trim()]));
    const sport = row.sport.toUpperCase(), type = row.type.toLowerCase(), stat = row.stat.toLowerCase();
    const value = Number(row.value);
    const error = !SPORT_KEYS[sport] ? 'sport must be NBA, NFL, MLB or NHL'
      : !['player','team'].includes(type) ? 'type must be player or team'
      : !row.name ? 'name cannot be empty'
      : !dates(row.date) ? 'date must be a valid YYYY-MM-DD'
      : !/^[a-z][a-z0-9_]{1,40}$/.test(stat) ? 'stat must be letters, numbers or underscores'
      : !row.value || !Number.isFinite(value) || Math.abs(value) > 100000 ? 'value must be a valid number'
      : null;
    if (error) throw Error(`Row ${i+2}: ${error}.`);
    return {sport,type,name:row.name.slice(0,100),team:(row.team||'—').slice(0,100),
      opponent:(row.opponent||'—').slice(0,100),date:row.date,stat,value};
  });
}
