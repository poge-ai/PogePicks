/**
 * Closing-line snapshots. Each time odds load before tip-off, the latest price for every NBA player line is kept in the
 * browser. The last snapshot taken before the game starts is that line's "close". A pick beat the close when the price
 * it saved needed a lower chance than the market's closing chance. Only snapshots this browser actually saw count: if the
 * page was not open near tip-off, the close is marked "early" or missing and nothing is invented.
 */
import {looseKey} from './player-name.mjs';
import {impliedProbability} from './research.mjs';
import {STATS} from './tracker.mjs';

export const LINES_KEY='pogepicks_closing_v1';
export const MAX_LINES=800;
export const NEAR_CLOSE_MS=3*3600000;
export const STAT_OF_MARKET={player_points:'points',player_rebounds:'rebounds',player_assists:'assists',player_threes:'threes',
  player_points_alternate:'points',player_rebounds_alternate:'rebounds',player_assists_alternate:'assists',player_threes_alternate:'threes'};

const localDay=ms=>{const d=new Date(ms);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const plusDay=(day,n)=>{const d=new Date(`${day}T12:00:00`);d.setDate(d.getDate()+n);return localDay(d.getTime());};
export const lineKey=(stat,player,side,point,day)=>`${stat}|${looseKey(player)}|${side}|${point}|${day}`;

export function readLines(storage){
  try{const raw=storage.getItem(LINES_KEY);if(!raw||raw.length>1_500_000)return {};const v=JSON.parse(raw);return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch{return {};}
}
export function writeLines(storage,lines){try{storage.setItem(LINES_KEY,JSON.stringify(lines));return true;}catch{return false;}}

/** Merge a batch of offers into the snapshot map. Returns a new map; offers after tip-off or with no start time are ignored. */
export function recordSnapshots(lines,offers,{startsAt,now=Date.now()}={}){
  const start=Date.parse(startsAt||'');
  if(!Number.isFinite(start)||now>=start)return lines;
  const next={...lines},day=localDay(start);
  for(const o of Array.isArray(offers)?offers:[]){
    const stat=STAT_OF_MARKET[o?.market],b=o?.best;
    if(!stat||!['over','under'].includes(o.side)||!Number.isFinite(o.point)||!o.participant||!b||!Number.isFinite(b.price)||!Number.isFinite(b.implied))continue;
    const at=Date.parse(b.updatedAt||o.updatedAt||'');if(!Number.isFinite(at)||at>now+60000)continue;
    const key=lineKey(stat,o.participant,o.side,o.point,day),fair=Number.isFinite(o.noVigConsensus)&&o.noVigConsensus>0&&o.noVigConsensus<1?o.noVigConsensus:null;
    const old=next[key];
    // Keep the fresher quote; prefer a no-vig close over a price-only one only when the quote time is the same.
    if(old&&(old.at>at||(old.at===at&&old.fair!==null&&fair===null)))continue;
    next[key]={price:b.price,implied:b.implied,fair,at,start};
  }
  const keys=Object.keys(next);
  if(keys.length>MAX_LINES){
    keys.sort((a,b)=>next[a].start-next[b].start);
    for(const k of keys.slice(0,keys.length-MAX_LINES))delete next[k];
  }
  for(const k of Object.keys(next))if(next[k].start<now-7*86400000)delete next[k];
  return next;
}

/** Closing snapshot for a saved pick, or null. The pick's game day and the day after are both tried. */
export function closingFor(lines,entry){
  for(const day of [entry.gameDate,plusDay(entry.gameDate,1)]){
    const hit=lines[lineKey(entry.stat,entry.player,entry.side,entry.line,day)];
    if(hit)return {...hit,near:hit.start-hit.at<=NEAR_CLOSE_MS};
  }
  return null;
}

/** Points the market moved toward the pick (positive = the saved price beat the close). */
export function clvOf(entry,closing){
  if(!closing||entry.price===null||entry.price===undefined)return null;
  const saved=impliedProbability(entry.price);if(saved===null)return null;
  const closeChance=closing.fair??closing.implied;
  return {points:closeChance-saved,closeChance,savedImplied:saved,basis:closing.fair===null?'price':'no-vig',near:closing.near};
}

export function clvSummary(entries,lines,{minForVerdict=30}={}){
  const rows=[];
  for(const e of entries){const r=clvOf(e,closingFor(lines,e));if(r&&r.near)rows.push(r);}
  const all=entries.filter(e=>e.price).length;
  if(!rows.length)return {n:0,tracked:all,verdict:all?'No picks have a closing price from this browser yet. Keep the site open with odds loaded near tip-off.':'Save picks with a price to measure closing-line value.'};
  const avg=rows.reduce((s,r)=>s+r.points,0)/rows.length,beat=rows.filter(r=>r.points>0).length;
  const verdict=rows.length<minForVerdict?`Only ${rows.length} picks with a closing price. Too few to judge; at least ${minForVerdict} are needed.`:avg>0?`On average your saved prices beat the close by ${(avg*100).toFixed(1)} points. Still only a sample.`:`On average your saved prices did not beat the close (${(avg*100).toFixed(1)} points).`;
  return {n:rows.length,tracked:all,average:avg,beatShare:beat/rows.length,verdict};
}
