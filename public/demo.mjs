/** Chart-only educational sample values, generated lazily for whichever entity is selected.
 * These are NOT real events, scores, or results. Never use as actual player prediction input.
 */
import {TEAMS} from './teams.mjs';
import {COMPOSITES} from './analytics.mjs';
const PROFILES = {
 NBA:{player:{points:[22,8],rebounds:[6,3],assists:[5,2.8],threes:[2,1.5],blocks:[.8,.7],steals:[1.2,.9],turnovers:[2.5,1.3]},team:{points:[114,12],rebounds:[44,6],assists:[25,5]}},
 NFL:{player:{pass_yds:[230,64],rush_yds:[65,31],rec_yds:[62,25],receptions:[5,2.2],pass_tds:[1.6,1.1]},team:{points:[24,9],pass_yds:[233,56],rush_yds:[120,36]}},
 MLB:{player:{hits:[1.2,.95],total_bases:[1.7,1.4],strikeouts:[6.1,2.1],rbis:[.7,.85]},team:{runs:[4.5,2.5],hits:[8.1,3],total_bases:[13,5]}},
 NHL:{player:{shots_on_goal:[3.1,1.4],goals:[.45,.65],assists:[.6,.7],saves:[27,5]},team:{goals:[3,1.6],shots_on_goal:[30,6],saves:[27,5]}}
};
function seeded(seed){let s=seed;return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296;};}
function seedString(str){let h=2166136261;for(const c of str){h=Math.imul(h^c.charCodeAt(0),16777619);}return h>>>0;}
const round=n=>Math.max(0,Math.round(n));
export function demoRowsFor(sport,type,name,teamCode,stat) {
 if(!name||!TEAMS[sport])return [];
 const parts=COMPOSITES[sport]?.[stat];
 if(parts?.length) {
  const sources=parts.map(part=>demoRowsFor(sport,type,name,teamCode,part));
  if(sources.some(source=>!source.length))return [];
  return sources[0].map((row,i)=>({...row,stat,value:sources.reduce((acc,source)=>acc+source[i].value,0),derived:true}));
 }
 if(!PROFILES[sport]?.[type]?.[stat])return [];
 const [mean,sd]=PROFILES[sport][type][stat];
 const rand=seeded(seedString(`${sport}|${type}|${name}|${stat}`));
 const opponents=TEAMS[sport].filter(t=>t.code!==teamCode);
 const rows=[];
 for(let i=0;i<25;i++){
  const date=new Date(Date.UTC(2026,9,24));date.setUTCDate(date.getUTCDate()-i*(sport==='NFL'?7:sport==='MLB'?1:2));
  const value=round(mean+sd*(rand()+rand()+rand()+rand()+rand()+rand()-3)/Math.sqrt(.5));
  rows.push({sport,type,name,team:teamCode,opponent:opponents[Math.floor(rand()*opponents.length)].code,date:date.toISOString().slice(0,10),stat,value});
 }
 return rows;
}
