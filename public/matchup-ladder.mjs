/**
 * Matchup ladder: the "bottom-10 defense" method for points props.
 *
 * For each points threshold on a ladder (15+, 20+, 25+ ...) this counts how often a player reached it in games against
 * opponents the user picked as weak defenses for his position, then compares that rate with a sportsbook price.
 *
 * It is descriptive history only. The hit rate is NOT a calibrated next-game probability: it ignores injuries, minutes,
 * pace and who is guarding him, and games against a handful of opponents are a small sample. Every rung therefore carries
 * its sample size, a 95% range, and a second "conservative" edge that uses the low end of that range.
 */
import {decimalOdds,americanOdds} from './combo.mjs';
import {wilson} from './research.mjs';
import {positionLabel} from './positions.mjs';

export const DEFAULT_THRESHOLDS=[15,20,25];
export const DEFAULT_THREES_THRESHOLDS=[2,3,4];
export const LADDER_STATS={points:{label:'points',single:'point',defaults:DEFAULT_THRESHOLDS,buckets:'buckets'},threes:{label:'3-pointers',single:'3-pointer',defaults:DEFAULT_THREES_THRESHOLDS,buckets:'threesBuckets'}};
export const MAX_RUNGS=6;
/** An edge is only called "holding" with at least this many games against the picked teams, however good the range looks. */
export const MIN_GAMES_TO_TRUST=10;

/** "N+" thresholds as whole points, ascending, deduplicated, at most MAX_RUNGS. */
export function cleanThresholds(values){
  const whole=(Array.isArray(values)?values:[]).map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=100);
  return [...new Set(whole)].sort((a,b)=>a-b).slice(0,MAX_RUNGS);
}

/** American odds as a number, or null when blank or not a real price (|odds| must be at least 100). */
export function parsePrice(value){
  if(value===null||value===undefined)return null;
  const text=typeof value==='string'?value.trim():value;
  if(text==='')return null;
  return decimalOdds(text)===null?null:Number(String(text).replace('−','-'));
}

/** How much to trust a rate built from this many games. */
export function reliability(games){
  return games===0?'none':games<5?'very-small':games<10?'small':games<20?'moderate':'larger';
}

function pointsOf(row){
  if(typeof row?.value==='number')return Number.isFinite(row.value)?row.value:null;
  if(typeof row?.value==='string'&&row.value.trim()!==''){const n=Number(row.value);return Number.isFinite(n)?n:null;}
  return null;
}

/** One entry per real game with a recorded points total. Duplicate game ids are counted once. */
export function uniqueGames(rows){
  const seen=new Set(),games=[];
  for(const row of Array.isArray(rows)?rows:[]){
    const value=pointsOf(row);
    if(value===null)continue;
    const key=row.gameId||`${row.date}|${row.opponent}`;
    if(seen.has(key))continue;
    seen.add(key);
    games.push({date:row.date,opponent:String(row.opponent||'').toUpperCase(),value});
  }
  return games;
}

/**
 * @param rows        the player's game rows ({value, opponent, date, gameId}) for points
 * @param thresholds  "N+" points rungs (15 means 15 or more, the same as Over 14.5)
 * @param opponents   team codes the user picked as bottom-10 defenses for this player's position
 * @param prices      {threshold: American odds} the sportsbook is offering for that rung
 */
export function matchupLadder(rows,{thresholds=DEFAULT_THRESHOLDS,opponents=[],prices={}}={}){
  const picked=[...new Set((Array.isArray(opponents)?opponents:[]).map(code=>String(code).toUpperCase()))].sort();
  const pickedSet=new Set(picked);
  const games=uniqueGames(rows),against=games.filter(game=>pickedSet.has(game.opponent));
  const tally=(list,threshold)=>{const hits=list.filter(game=>game.value>=threshold).length;return {games:list.length,hits,rate:list.length?hits/list.length:null};};

  const rungs=cleanThresholds(thresholds).map(threshold=>{
    const vs=tally(against,threshold),all=tally(games,threshold);
    const trueProbability=vs.rate,interval=vs.games?wilson(vs.hits,vs.games):null;
    const fairOdds=trueProbability>0&&trueProbability<1?Math.round(americanOdds(1/trueProbability)):null;
    const price=parsePrice(prices?.[threshold]),implied=price===null?null:1/decimalOdds(price);
    const edge=trueProbability!==null&&implied!==null?trueProbability-implied:null;
    const edgeConservative=interval&&implied!==null?interval.low-implied:null;
    const status=vs.games===0?'no-sample':implied===null?'no-price':edge<=0?'no-edge':edgeConservative>0&&vs.games>=MIN_GAMES_TO_TRUST?'edge-holds':'edge-on-paper';
    return {threshold,line:threshold-0.5,vs,all,trueProbability,interval,fairOdds,price,implied,edge,edgeConservative,status,reliability:reliability(vs.games)};
  });

  const warnings=[];
  if(!games.length)warnings.push('No completed games with recorded points are loaded for this player.');
  else if(!picked.length)warnings.push('Pick the opponents that rank in the bottom 10 on defense against this player’s position.');
  else if(!against.length)warnings.push('This player has no recorded games against the opponents you picked.');
  else if(against.length<10)warnings.push(`Only ${against.length} game${against.length===1?'':'s'} against the picked opponents. One game changes these rates a lot.`);
  return {games:games.length,againstGames:against.length,opponents:picked,rungs,warnings};
}

/** Restores saved picks from browser storage; anything unexpected falls back to the defaults. */
export function parseSavedLadder(raw,validCodes=[]){
  const fallback={opponents:[],thresholds:[...DEFAULT_THRESHOLDS],threesThresholds:[...DEFAULT_THREES_THRESHOLDS]};
  if(typeof raw!=='string'||raw.length>5000)return fallback;
  try{
    const data=JSON.parse(raw),valid=new Set(validCodes);
    const opponents=[...new Set((Array.isArray(data?.opponents)?data.opponents:[]).filter(code=>typeof code==='string'&&valid.has(code)))];
    const thresholds=cleanThresholds(data?.thresholds);
    const threesThresholds=cleanThresholds(data?.threesThresholds);
    return {opponents,thresholds:thresholds.length?thresholds:[...DEFAULT_THRESHOLDS],threesThresholds:threesThresholds.length?threesThresholds:[...DEFAULT_THREES_THRESHOLDS]};
  }catch{return fallback;}
}

/** The ranking bucket (PG, SG, SF, PF, C, G or F) that matches a roster position, or null when it is unknown. */
export const bucketForPlayer=positionLabel;

/** Team codes flagged as weak defenses for a bucket, leaving out any teams in `exclude` (the player's own team). */
export function weakTeams(rankings,bucket,{exclude=[],stat='points'}={}){
  const group=rankings?.[LADDER_STATS[stat]?.buckets||'buckets'];
  const rows=Array.isArray(group?.[bucket])?group[bucket]:[];
  const skip=new Set(exclude);
  return rows.filter(row=>row?.weak===true&&typeof row.team==='string'&&!skip.has(row.team)).map(row=>row.team);
}
