/**
 * Pick tracker, grader and accuracy scorecard (pure logic; the view and storage wrapper are separate).
 * A saved pick keeps the simulator's chance at the time it was saved, so later grading can show how accurate those
 * numbers really were. Grading uses the player's recorded game logs only; nothing is graded from memory or guesses.
 */
import {decimalOdds} from './combo.mjs';

export const TRACKER_KEY='pogepicks_tracker_v1';
export const MAX_ENTRIES=300;
export const STATS=['points','rebounds','assists','threes'];
const text=(v,max=80)=>typeof v==='string'?v.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,max):'';
const day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))?v:'';
const prob=v=>typeof v==='number'&&v>0&&v<1?v:null;

export function newEntry(input,{now=Date.now(),id}={}){
  const player=text(input?.player,60),stat=input?.stat,side=input?.side,line=Number(input?.line);
  if(!player||!STATS.includes(stat)||!['over','under'].includes(side)||!Number.isFinite(line)||line<0||line>200)throw Error('Enter a player, stat, side and line.');
  const price=input.price===null||input.price===undefined||String(input.price).trim()===''?null:String(input.price).trim().replace('\u2212','-');
  if(price!==null&&decimalOdds(price)===null)throw Error('Enter American odds like -110 or +150, or leave the price blank.');
  const stake=input.stake===null||input.stake===undefined||String(input.stake).trim()===''?null:Number(input.stake);
  if(stake!==null&&(!Number.isFinite(stake)||stake<=0||stake>1e6))throw Error('Stake must be a positive amount.');
  const createdAt=new Date(now).toISOString();
  return {id:id||`p${now.toString(36)}${Math.random().toString(36).slice(2,7)}`,createdAt,player,playerId:/^\d{1,20}$/.test(String(input.playerId||''))?String(input.playerId):'',team:text(input.team,4).toUpperCase(),
    opponent:text(input.opponent,4).toUpperCase(),stat,side,line,price,stake,gameDate:day(input.gameDate)||createdAt.slice(0,10),
    modelProb:prob(input.modelProb),marketProb:prob(input.marketProb),modelGames:Number.isInteger(input.modelGames)?input.modelGames:null,status:'pending',actual:null,gradedAt:null};
}

export function readTracker(storage){
  try{const raw=storage.getItem(TRACKER_KEY);if(!raw||raw.length>600000)return [];const list=JSON.parse(raw);
    return Array.isArray(list)?list.filter(e=>e&&typeof e.id==='string'&&STATS.includes(e.stat)&&['over','under'].includes(e.side)&&Number.isFinite(e.line)&&typeof e.player==='string').slice(0,MAX_ENTRIES):[];}catch{return [];}
}
export function writeTracker(storage,list){try{storage.setItem(TRACKER_KEY,JSON.stringify(list.slice(0,MAX_ENTRIES)));return true;}catch{return false;}}
export function addEntry(list,input,options){const entry=newEntry(input,options);if(list.length>=MAX_ENTRIES)throw Error(`The tracker holds up to ${MAX_ENTRIES} picks. Remove some first.`);return [entry,...list];}

/** Grade one pick from the player's game rows for that stat. Returns the entry unchanged if its game is not recorded yet. */
export function gradeEntry(entry,rows,{now=Date.now()}={}){
  if(entry.status!=='pending')return entry;
  const list=(Array.isArray(rows)?rows:[]).filter(r=>r&&r.stat===entry.stat&&typeof r.date==='string'&&Number.isFinite(Number(r.value))).sort((a,b)=>a.date.localeCompare(b.date));
  // The pick's own game date, or the first recorded game within 2 days after it (time zones and late games).
  const limit=new Date(Date.parse(entry.gameDate)+2*86400000).toISOString().slice(0,10);
  const game=list.find(r=>r.date>=entry.gameDate&&r.date<=limit);
  if(!game)return entry;
  const value=Number(game.value),status=value===entry.line?'push':((entry.side==='over')===(value>entry.line))?'won':'lost';
  return {...entry,status,actual:{value,date:game.date,opponent:String(game.opponent||'')},gradedAt:new Date(now).toISOString()};
}
export const voidEntry=(entry,now=Date.now())=>entry.status==='pending'?{...entry,status:'void',gradedAt:new Date(now).toISOString()}:entry;

export function profitOf(entry){
  if(entry.stake===null||entry.price===null)return null;
  const dec=decimalOdds(entry.price);if(dec===null)return null;
  return entry.status==='won'?entry.stake*(dec-1):entry.status==='lost'?-entry.stake:entry.status==='push'||entry.status==='void'?0:null;
}

export function summarize(entries){
  const graded=entries.filter(e=>['won','lost','push'].includes(e.status)),decided=graded.filter(e=>e.status!=='push');
  const wins=decided.filter(e=>e.status==='won').length;
  const staked=graded.filter(e=>profitOf(e)!==null),profit=staked.reduce((s,e)=>s+profitOf(e),0),risked=staked.filter(e=>e.status!=='push').reduce((s,e)=>s+e.stake,0);
  const by=Object.fromEntries(STATS.map(stat=>{const d=decided.filter(e=>e.stat===stat),w=d.filter(e=>e.status==='won').length;return [stat,{decided:d.length,wins:w,rate:d.length?w/d.length:null}];}));
  return {pending:entries.filter(e=>e.status==='pending').length,graded:graded.length,decided:decided.length,wins,losses:decided.length-wins,pushes:graded.length-decided.length,
    hitRate:decided.length?wins/decided.length:null,profit:staked.length?profit:null,roi:risked>0?profit/risked:null,by};
}

/**
 * How accurate the saved chances were. Brier score: mean of (chance - outcome)^2, lower is better; always saying 50% scores 0.25.
 * Compared with the market's own implied chance (price break-even, vig included) on the same picks when it was recorded.
 */
export function scorecard(entries,{minForVerdict=30,bins=5}={}){
  const rows=entries.filter(e=>['won','lost'].includes(e.status)&&e.modelProb!==null).map(e=>({p:e.modelProb,m:e.marketProb,y:e.status==='won'?1:0}));
  const n=rows.length;
  if(!n)return {n:0,verdict:'No graded picks with a saved chance yet.'};
  const brier=rows.reduce((s,r)=>s+(r.p-r.y)**2,0)/n,hit=rows.reduce((s,r)=>s+r.y,0)/n,avg=rows.reduce((s,r)=>s+r.p,0)/n;
  const withMarket=rows.filter(r=>r.m!==null),marketBrier=withMarket.length?withMarket.reduce((s,r)=>s+(r.m-r.y)**2,0)/withMarket.length:null;
  const modelOnSame=withMarket.length?withMarket.reduce((s,r)=>s+(r.p-r.y)**2,0)/withMarket.length:null;
  const table=Array.from({length:bins},(_,i)=>({from:i/bins,to:(i+1)/bins,n:0,said:0,happened:0}));
  for(const r of rows){const b=table[Math.min(bins-1,Math.floor(r.p*bins))];b.n++;b.said+=r.p;b.happened+=r.y;}
  const calibration=table.filter(b=>b.n).map(b=>({range:`${Math.round(b.from*100)}-${Math.round(b.to*100)}%`,n:b.n,said:b.said/b.n,happened:b.happened/b.n}));
  let verdict;
  if(n<minForVerdict)verdict=`Only ${n} graded picks. Too few to judge accuracy; at least ${minForVerdict} are needed.`;
  else if(marketBrier!==null&&withMarket.length>=minForVerdict)verdict=modelOnSame<marketBrier?`On ${withMarket.length} picks the simulator scored better than the market price (${modelOnSame.toFixed(3)} vs ${marketBrier.toFixed(3)}). Still a small sample.`:`On ${withMarket.length} picks the simulator did not beat the market price (${modelOnSame.toFixed(3)} vs ${marketBrier.toFixed(3)}).`;
  else verdict=brier<0.25?`Better than always saying 50% (${brier.toFixed(3)} vs 0.250).`:`Not better than always saying 50% (${brier.toFixed(3)} vs 0.250).`;
  return {n,brier,hitRate:hit,averageChance:avg,marketBrier,modelBrierOnSame:modelOnSame,marketN:withMarket.length,calibration,verdict};
}
