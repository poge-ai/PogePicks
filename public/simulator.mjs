/**
 * Monte Carlo simulator for NBA player stat lines.
 *
 * The model is a recency-weighted bootstrap of the player's own recorded games, nudged for the opponent, with a little
 * noise so it does not only replay past totals. It does NOT know about injuries, minutes changes, rest, pace or who is
 * guarding him. The probabilities it gives are estimates, not guarantees, and they are only as good as the sample:
 * the output always carries the effective sample size and a 95% range, and `calibrated` stays false until the accuracy
 * scorecard has enough graded predictions to say otherwise.
 *
 * Everything is deterministic for a given seed, so the same inputs always give the same answer.
 */
export const DEFAULTS={games:30,halfLife:10,sims:20000,minGames:10,opponentShrink:0.5,clamp:[0.85,1.15],teammateRho:0.15,seed:20261223};
const COUNTING=new Set(['points','rebounds','assists','threes','steals','blocks','turnovers']);

export function mulberry32(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
const normal=rand=>{let u=0;while(u===0)u=rand();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*rand());};
/** Standard normal CDF (Abramowitz-Stegun 7.1.26). */
export function phi(x){const t=1/(1+0.2316419*Math.abs(x)),d=0.3989422804014327*Math.exp(-x*x/2),p=d*t*(0.319381530+t*(-0.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));return x>0?1-p:p;}

/** Wilson 95% interval. */
export function wilsonInterval(p,n,z=1.96){if(!(n>0))return null;const d=1+z*z/n,c=p+z*z/(2*n),m=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n));return {low:Math.max(0,(c-m)/d),high:Math.min(1,(c+m)/d)};}

/** The player's recent recorded games, newest weighted most. Returns null when there are too few usable games. */
export function sampleFrom(rows,{games=DEFAULTS.games,halfLife=DEFAULTS.halfLife}={}){
  const seen=new Set(),list=[];
  for(const row of Array.isArray(rows)?rows:[]){
    const value=typeof row?.value==='number'?row.value:Number(row?.value);
    if(!Number.isFinite(value)||value<0||!row?.date)continue;
    const key=row.gameId||`${row.date}|${row.opponent}`;if(seen.has(key))continue;seen.add(key);
    const m=Number(row.minutes);list.push({value,date:String(row.date),opponent:String(row.opponent||'').toUpperCase(),minutes:Number.isFinite(m)&&m>0&&m<=60?m:null});
  }
  list.sort((a,b)=>b.date.localeCompare(a.date));
  const recent=list.slice(0,games).map((g,i)=>({...g,weight:Math.pow(0.5,i/halfLife)}));
  const total=recent.reduce((s,g)=>s+g.weight,0);
  if(!recent.length)return null;
  const mean=recent.reduce((s,g)=>s+g.weight*g.value,0)/total;
  const variance=recent.reduce((s,g)=>s+g.weight*(g.value-mean)**2,0)/total;
  const effective=total*total/recent.reduce((s,g)=>s+g.weight*g.weight,0);
  const sorted=[...recent].sort((a,b)=>a.value-b.value);let acc=0;
  const cdf=sorted.map(g=>({value:g.value,upTo:(acc+=g.weight)/total}));
  const known=recent.filter(g=>g.minutes!==null),knownWeight=known.reduce((a,g)=>a+g.weight,0);
  const minutes=known.length>=Math.ceil(recent.length*0.8)?{known:known.length,mean:known.reduce((a,g)=>a+g.weight*g.minutes,0)/knownWeight}:null;
  return {n:recent.length,effective,mean,sd:Math.sqrt(variance),cdf,minutes,list};
}
const quantile=(sample,u)=>{const c=sample.cdf;let lo=0,hi=c.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(c[mid].upTo>=u)hi=mid;else lo=mid+1;}return c[lo].value;};

/**
 * Recent minutes versus the longer average. Fewer or lower minutes mean fewer chances to score, so a role change matters
 * more than most matchup effects. Needs minutes recorded for most games; returns null otherwise.
 */
export function minutesInfo(rows,{recent=5,long=20,band=0.15}={}){
  const sample=sampleFrom(rows,{games:long,halfLife:1e9});
  if(!sample)return null;
  const list=sample.list.slice(0,long).filter(g=>g.minutes!==null);
  if(list.length<Math.max(8,recent+3)||list.length<sample.n*0.8)return null;
  const avg=xs=>xs.reduce((a,g)=>a+g.minutes,0)/xs.length,last=avg(list.slice(0,recent)),all=avg(list),trend=last/all;
  return {recent:last,average:all,games:list.length,trend,flag:trend>1+band?'up':trend<1-band?'down':null,
    note:trend>1+band?`Minutes are up: ${last.toFixed(1)} over the last ${recent} games versus ${all.toFixed(1)} over ${list.length}.`:trend<1-band?`Minutes are down: ${last.toFixed(1)} over the last ${recent} games versus ${all.toFixed(1)} over ${list.length}.`:`Minutes are steady: ${last.toFixed(1)} recently, ${all.toFixed(1)} on average.`};
}

/** Opponent adjustment from defense-by-position rankings: 1 = neutral. Shrunk hard, because a position's allowance is shared by many players. */
export function opponentFactor(rows,opponent,{shrink=DEFAULTS.opponentShrink,clamp=DEFAULTS.clamp}={}){
  const list=Array.isArray(rows)?rows.filter(r=>Number.isFinite(r?.allowed)):[];
  if(list.length<20||!opponent)return {factor:1,note:'No opponent adjustment (defense rankings not available).'};
  const league=list.reduce((s,r)=>s+r.allowed,0)/list.length,row=list.find(r=>r.team===String(opponent).toUpperCase());
  if(!row||!(league>0))return {factor:1,note:'No opponent adjustment (opponent not ranked).'};
  const raw=1+shrink*(row.allowed/league-1),factor=Math.min(clamp[1],Math.max(clamp[0],raw));
  return {factor,note:`${row.team} allows ${row.allowed.toFixed(1)} per game to this position (league ${league.toFixed(1)}), rank ${row.rank}. Applied as x${factor.toFixed(3)}.`};
}

function draw(sample,u,rand,{factor,stat}){
  const jitterSd=Math.max(0.15,0.25*sample.sd);
  const raw=quantile(sample,u)*factor+normal(rand)*jitterSd;
  return COUNTING.has(stat)?Math.max(0,Math.round(raw)):Math.max(0,raw);
}
const resultFor=(value,line,side)=>value===line?'push':((side==='over')===(value>line))?'win':'lose';

/**
 * Chance that one stat line wins. `side` is 'over' or 'under'; a whole-number line can push.
 */
export function simulateLine(rows,{stat,line,side='over',opponentRows=null,opponent=null,factor=null,options={}}={}){
  const o={...DEFAULTS,...options};
  if(!['over','under'].includes(side)||!Number.isFinite(line))return {available:false,reason:'Enter a valid line and side.'};
  const sample=sampleFrom(rows,o);
  if(!sample||sample.n<o.minGames)return {available:false,reason:`Needs at least ${o.minGames} recorded games; ${sample?.n||0} loaded.`};
  const opp=factor!==null?{factor,note:`Opponent factor x${factor.toFixed(3)} supplied.`}:opponentFactor(opponentRows,opponent,o);
  // Optional minutes projection: scales the whole distribution, keeping the game-to-game spread.
  const info=minutesInfo(rows),projected=Number(o.minutes);let mf=1,minutes=info?{...info}:null;
  if(o.minutes!==undefined&&o.minutes!==null&&o.minutes!==''){
    if(!sample.minutes)return {available:false,reason:'Expected minutes cannot be used: this player\u2019s recorded games do not include minutes.'};
    if(!(projected>=5&&projected<=48))return {available:false,reason:'Expected minutes must be between 5 and 48.'};
    mf=Math.min(1.5,Math.max(0.6,projected/sample.minutes.mean));
    minutes={...(info||{}),projected,baseline:sample.minutes.mean,factor:mf};
  }
  const rand=mulberry32(o.seed);let win=0,push=0,sum=0;const values=[];
  for(let i=0;i<o.sims;i++){const v=draw(sample,rand(),rand,{factor:opp.factor*mf,stat});values.push(v);sum+=v;const r=resultFor(v,line,side);if(r==='win')win++;else if(r==='push')push++;}
  values.sort((a,b)=>a-b);
  const pWin=win/o.sims,pPush=push/o.sims,decided=1-pPush,pDecided=decided>0?pWin/decided:null;
  return {available:true,stat,line,side,sims:o.sims,games:sample.n,effectiveGames:sample.effective,
    pWin,pPush,pLose:1-pWin-pPush,pDecided,interval:pDecided===null?null:wilsonInterval(pDecided,Math.max(1,sample.effective)),
    mean:sum/o.sims,median:values[Math.floor(o.sims/2)],p10:values[Math.floor(o.sims*0.1)],p90:values[Math.floor(o.sims*0.9)],
    opponent:opp,minutes,calibrated:false,
    caveat:'A simulation from past games. It ignores injuries, rest, pace and matchups beyond the opponent adjustment; minutes count only if you set expected minutes.'};
}

/**
 * Joint chance that every leg wins. Legs in the same game share a hidden "game flow" factor (teammates tend to rise and
 * fall together), so same-game parlays are not treated as independent. rho is an assumption, not a measured value.
 * legs: [{key, gameId, rows, stat, line, side, factor}]
 */
export function simulateParlay(legs,{rho=DEFAULTS.teammateRho,options={}}={}){
  const o={...DEFAULTS,...options};
  if(!Array.isArray(legs)||legs.length<2)return {available:false,reason:'Add at least two legs.'};
  const samples=[];
  for(const leg of legs){
    const sample=sampleFrom(leg.rows,o);
    if(!sample||sample.n<o.minGames||!Number.isFinite(leg.line)||!['over','under'].includes(leg.side))return {available:false,reason:`${leg.key||'A leg'} needs at least ${o.minGames} recorded games and a valid line.`};
    samples.push(sample);
  }
  const rand=mulberry32(o.seed),r=Math.min(0.9,Math.max(0,rho));
  const games=[...new Set(legs.map(l=>l.gameId||l.key))];
  let all=0;const each=legs.map(()=>0);
  for(let i=0;i<o.sims;i++){
    const flow=new Map(games.map(g=>[g,normal(rand)]));
    let ok=true;
    legs.forEach((leg,k)=>{
      const z=Math.sqrt(r)*flow.get(leg.gameId||leg.key)+Math.sqrt(1-r)*normal(rand);
      const value=draw(samples[k],phi(z),rand,{factor:leg.factor??1,stat:leg.stat});
      const result=resultFor(value,leg.line,leg.side);
      if(result==='win')each[k]++;if(result!=='win')ok=false;
    });
    if(ok)all++;
  }
  const single=each.map(n=>n/o.sims),independent=single.reduce((p,x)=>p*x,1),joint=all/o.sims;
  return {available:true,sims:o.sims,legs:legs.length,joint,independent,single,rho:r,
    caveat:'The correlation between legs is an assumption. A leg that pushes counts as not winning here.'};
}
