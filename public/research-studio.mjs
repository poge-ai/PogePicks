/** Descriptive snapshots of actual loaded records. No generated picks or forecast probabilities. */
import {outcome,summarize} from './analytics.mjs';
export const BOARD_KEY='pogepicks_research_board_v1';
export function researchCard(context,now=new Date().toISOString()){
  if(context?.isDemo||!['NBA','NFL','MLB','NHL'].includes(context?.sport)||!context?.entity||!context?.stat||!Number.isFinite(context?.target)||context.target<0||!['over','under'].includes(context?.direction))throw Error('Load real game logs and choose a valid line first.');
  const rows=(Array.isArray(context.rows)?context.rows:[]).filter(r=>typeof r.date==='string'&&/^\d{4}-\d{2}-\d{2}/.test(r.date)&&typeof r.value==='number'&&Number.isFinite(r.value)&&r.value>=0).map(r=>({date:r.date.slice(0,10),value:r.value,opponent:String(r.opponent||'').slice(0,50)})).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,500);
  if(!rows.length)throw Error('No actual completed-game records are loaded for this selection.');
  const card={sport:context.sport,entity:String(context.entity).slice(0,100),stat:String(context.stat).slice(0,60),statLabel:String(context.statLabel||context.stat).slice(0,80),target:context.target,direction:context.direction,opponent:String(context.opponent||'all').slice(0,50),split:['home','away'].includes(context.split)?context.split:'all',source:String(context.source||'Imported game logs').slice(0,220),savedAt:Number.isFinite(Date.parse(now))?now:new Date().toISOString(),rows};
  card.key=JSON.stringify([card.sport,card.entity,card.stat,card.target,card.direction,card.split,card.opponent]);return card;
}
export function parseBoard(raw){
  try{const list=JSON.parse(raw);if(!Array.isArray(list))return [];const cards=new Map();for(const item of list.slice(0,32))try{const card=researchCard(item,item.savedAt);if(!cards.has(card.key))cards.set(card.key,card);}catch{}return [...cards.values()];}catch{return [];}
}
export function cardStats(card){
  const recent=card.rows.slice(0,10),h2h=card.opponent!=='all'?card.rows.filter(r=>r.opponent.toUpperCase()===card.opponent.toUpperCase()):[];
  const results=recent.map(r=>outcome(r.value,card.target,card.direction));
  let streak=0;const kind=results[0]||null;for(const result of card.rows.map(r=>outcome(r.value,card.target,card.direction))){if(result!==kind||kind==='push')break;streak++;}
  return {l5:summarize(card.rows.slice(0,5),card.target,card.direction),l10:summarize(recent,card.target,card.direction),l20:summarize(card.rows.slice(0,20),card.target,card.direction),all:summarize(card.rows,card.target,card.direction),h2h:summarize(h2h,card.target,card.direction),results,streak,kind};
}
export function filterCards(cards,{search='',sport='all',side='all',sort='recent'}={}){
  const q=search.trim().toLowerCase();return cards.filter(c=>(sport==='all'||c.sport===sport)&&(side==='all'||c.direction===side)&&`${c.entity} ${c.statLabel} ${c.sport}`.toLowerCase().includes(q)).sort((a,b)=>sort==='rate'?(cardStats(b).l10.hitRate??-1)-(cardStats(a).l10.hitRate??-1):sort==='streak'?cardStats(b).streak-cardStats(a).streak:b.savedAt.localeCompare(a.savedAt));
}
export function writeup(card,windows=['l5','l10']){
  const stats=cardStats(card),names={l5:'Last 5',l10:'Last 10',l20:'Last 20',h2h:`Against ${card.opponent}`,all:'All loaded games'};
  const lines=[`${card.entity} · ${card.direction.toUpperCase()} ${card.target} ${card.statLabel} · ${card.sport}`];
  for(const key of new Set(windows)){const s=stats[key];if(!names[key]||!s?.count)continue;lines.push(`${names[key]}: ${s.hits}/${s.decided} decided hits${s.decided?` (${Math.round(s.hitRate*100)}%)`:''}; ${s.pushes} pushes. Average ${s.avg.toFixed(1)} across ${s.count} games.`);}
  lines.push(`Location: ${card.split}. Source: ${card.source}. Snapshot saved ${card.savedAt}.`,`Describes past games at this fixed line; not a next-game forecast. Research with PogePicks.`);return lines.join('\n\n');
}
const xml=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
export function researchSvg(card){
  const s=cardStats(card),rows=card.rows.slice(0,10).reverse(),max=Math.max(card.target,...rows.map(r=>r.value),1)*1.15;
  const bars=rows.map((r,i)=>{const height=200*r.value/max,x=46+i*65,y=318-height;return `<rect x="${x}" y="${y}" width="45" height="${Math.max(height,1)}" rx="7" fill="${outcome(r.value,card.target,card.direction)==='hit'?'#36d6aa':outcome(r.value,card.target,card.direction)==='push'?'#edc46f':'#677080'}"/><text x="${x+22}" y="${y-10}" text-anchor="middle" fill="#eff2f8" font-size="14">${r.value}</text><text x="${x+22}" y="343" text-anchor="middle" fill="#a1a5b7" font-size="10">${xml(r.date.slice(5))}</text>`;}).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="740" height="485" viewBox="0 0 740 485"><rect width="740" height="485" rx="22" fill="#111216"/><text x="36" y="40" fill="#c5a1fb" font-size="13" font-family="sans-serif">POGEPICKS / HISTORICAL RESEARCH</text><g font-family="sans-serif"><text x="36" y="81" fill="#f4f4fa" font-size="25">${xml(card.entity)}</text><text x="36" y="112" fill="#b7b9c9" font-size="16">${xml(`${card.direction.toUpperCase()} ${card.target} ${card.statLabel} · ${card.sport}`)}</text>${bars}<line x1="36" x2="704" y1="${318-200*card.target/max}" y2="${318-200*card.target/max}" stroke="#c5a1fb" stroke-dasharray="6 5"/><text x="36" y="382" fill="#36d6aa" font-size="17">L5 ${s.l5.hits}/${s.l5.decided} · L10 ${s.l10.hits}/${s.l10.decided} · L20 ${s.l20.hits}/${s.l20.decided} decided hits</text><text x="36" y="410" fill="#b7b9c9" font-size="12">${xml(`Location: ${card.split} · ${card.source.slice(0,75)}`)}</text><text x="36" y="435" fill="#a1a5b7" font-size="11">${xml(`Saved ${card.savedAt} · ${s.l10.pushes} pushes in L10 excluded`)}</text><text x="36" y="460" fill="#a1a5b7" font-size="12">Past games at a fixed line. Not a next-game forecast.</text></g></svg>`;
}
