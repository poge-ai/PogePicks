/** Additional recorded results. Static provider URLs; no scraping or inferred HT. */
import {csvRows} from './auto-provider-logs.mjs';
import {calendarDay} from './nba-model.mjs';
const MAP={'eng.1':['en.1','E0'],'esp.1':['es.1','SP1'],'ger.1':['de.1','D1'],'ita.1':['it.1','I1'],'fra.1':['fr.1','F1'],'bra.1':['br.1',null],'usa.1':['mls',null]};
const aliases={manchestercity:'mancity',manchesterunited:'manutd',manunited:'manutd',newcastleunited:'newcastle',westhamunited:'westham',tottenhamhotspur:'tottenham',wolverhamptonwanderers:'wolves',brightonhovealbion:'brighton',nottinghamforest:'nottmforest',leicestercity:'leicester',leedsunited:'leeds',ipswichtown:'ipswich',sheffieldunited:'sheffieldutd',bayernmunchen:'bayernmunich',borussiamonchengladbach:'mgladbach',borussiadortmund:'dortmund',bayerleverkusen:'leverkusen',tsghoffenheim:'hoffenheim','1899hoffenheim':'hoffenheim','1mainz05':'mainz',fsvmainz05:'mainz',athleticclub:'athbilbao',athleticbilbao:'athbilbao',atleticomadrid:'atletico',atlmadrid:'atletico',realbetis:'betis',internazionale:'inter',intermilan:'inter',parissaintgermain:'psg',parissg:'psg',asmonaco:'monaco',stadebrestois29:'brest',brestois:'brest',staderennes:'rennes',staderennais:'rennes',olympiquedemarseille:'marseille',olympiquelyonnais:'lyon'};
export function soccerName(value){const key=String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\b(fc|afc|cf|sc)\b/g,'').replace(/[^a-z0-9]/g,'');return aliases[key]||key;}
const validScore=v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=30);
function validMatch(date,home,away,fullTime,halfTime,now){return calendarDay(date)&&date<new Date(now).toISOString().slice(0,10)&&home&&away&&soccerName(home)!==soccerName(away)&&validScore(fullTime)&&(!halfTime||validScore(halfTime)&&halfTime.every((v,i)=>v<=fullTime[i]));}
export function parseOpenFootball(payload,{league,season,now=Date.now()}={}){
 if(!Array.isArray(payload?.matches)||payload.matches.length>1500)throw Error('Invalid openfootball results.');
 const rows=[];for(const m of payload.matches){const ft=m.score?.ft,ht=m.score?.ht||null;if(!ft)continue;
  if(validMatch(m.date,m.team1,m.team2,ft,ht,now)&&Number(m.date.slice(0,4))>=season&&Number(m.date.slice(0,4))<=season+1)rows.push({league,season,date:m.date,homeName:m.team1,awayName:m.team2,fullTime:{home:ft[0],away:ft[1]},halfTime:ht?{home:ht[0],away:ht[1]}:null});
 }return rows;
}
export function parseFootballData(text,{league,season,division,now=Date.now()}={}){
 const raw=csvRows(text);if(!raw.length||!Object.hasOwn(raw[0],'FTHG')||!Object.hasOwn(raw[0],'FTAG'))throw Error('Invalid Football-Data result columns.');
 const rows=[];for(const r of raw){if(r.Div&&r.Div!==division)continue;const match=/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(r.Date||'');if(!match)continue;
  const year=match[3].length===2?2000+Number(match[3]):Number(match[3]),date=`${year}-${match[2].padStart(2,'0')}-${match[1].padStart(2,'0')}`,num=v=>/^\d{1,2}$/.test(String(v??''))?Number(v):null,ft=[num(r.FTHG),num(r.FTAG)],ht=[num(r.HTHG),num(r.HTAG)];
  if(validMatch(date,r.HomeTeam,r.AwayTeam,ft,ht.every(v=>v!==null)?ht:null,now)&&year>=season&&year<=season+1)rows.push({league,season,date,homeName:r.HomeTeam,awayName:r.AwayTeam,fullTime:{home:ft[0],away:ft[1]},halfTime:ht.every(v=>v!==null)?{home:ht[0],away:ht[1]}:null,teamStats:{home:{shots:num(r.HS),shotsOnTarget:num(r.HST),corners:num(r.HC),fouls:num(r.HF??r.HFC),yellowCards:num(r.HY),redCards:num(r.HR)},away:{shots:num(r.AS),shotsOnTarget:num(r.AST),corners:num(r.AC),fouls:num(r.AF??r.AFC),yellowCards:num(r.AY),redCards:num(r.AR)}}});
 }return rows;
}
export function createSoccerArchives({fetchImpl=fetch,now=()=>Date.now()}={}){
 const cache=new Map(),pending=new Map();
 async function loadOne(url,parse){const old=cache.get(url);if(old&&now()-old.checkedAt<(old.error?60000:3600000))return old;if(pending.has(url))return pending.get(url);
  const task=(async()=>{let value;try{const response=await fetchImpl(url,{headers:{Accept:'application/json,text/csv'},signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('Archive unavailable');if(Number(response.headers.get('content-length'))>4000000)throw Error('Archive too large');const text=await response.text();if(text.length>4000000)throw Error('Archive too large');const rows=parse(text);value={url,rows,checkedAt:now(),fetchedAt:new Date(now()).toISOString(),dataThrough:rows.map(r=>r.date).sort().at(-1)||null};}catch{value={url,rows:[],error:'Supplementary archive unavailable or invalid',checkedAt:now()};}cache.set(url,value);if(cache.size>56)cache.delete(cache.keys().next().value);return value;})();pending.set(url,task);try{return await task;}finally{pending.delete(url);}
 }
 return {async load(league,seasons){const [file,division]=MAP[league]||[];if(!file)return [];const jobs=[];for(const season of seasons){const folder=league==='usa.1'||league==='bra.1'?String(season):`${season}-${String(season+1).slice(-2)}`;
   const open=`https://raw.githubusercontent.com/openfootball/football.json/master/${folder}/${file}.json`;jobs.push(loadOne(open,t=>parseOpenFootball(JSON.parse(t),{league,season,now:now()})).then(v=>({...v,source:'openfootball / football.json (CC0)',season})));
   if(division){const code=String(season).slice(-2)+String(season+1).slice(-2),url=`https://www.football-data.co.uk/mmz4281/${code}/${division}.csv`;jobs.push(loadOne(url,t=>parseFootballData(t,{league,season,division,now:now()})).then(v=>({...v,source:'Football-Data.co.uk recorded results',season})));}
  }return Promise.all(jobs);}};
}
/** Cross-check exact clubs/date and FT before filling a missing recorded HT. */
export function reconcileSoccerHistory(native,archives,{league,teamId,teams,missingSeasons=[]}={}){
 const names=new Map();for(const t of teams){const key=soccerName(t.name);names.set(key,[...(names.get(key)||[]),t]);}
 const resolve=n=>{const values=names.get(soccerName(n));return values?.length===1?values[0]:null;},key=g=>[g.date||g.startsAt.slice(0,10),g.home.id,g.away.id].join('|'),games=new Map(native.map(g=>[key(g),structuredClone(g)])),conflicts=new Set(),supplemented=new Set(),verified=new Set();
 for(const source of archives){for(const r of source.rows){const home=resolve(r.homeName),away=resolve(r.awayName);if(!home||!away||home.id===away.id||home.id!==teamId&&away.id!==teamId)continue;const k=[r.date,home.id,away.id].join('|'),old=games.get(k),same=(a,b)=>a.home===b.home&&a.away===b.away;
   if(old){if(!same(old.fullTime,r.fullTime)||old.halfTime&&r.halfTime&&!same(old.halfTime,r.halfTime)){conflicts.add(k);continue;}verified.add(k);if(r.teamStats){old.teamStats??={home:{},away:{}};for(const side of ['home','away'])for(const stat of ['shots','shotsOnTarget','corners','fouls','yellowCards','redCards']){const value=r.teamStats[side]?.[stat];if(Number.isInteger(value)&&value>=0&&value<=100){const prev=old.teamStats[side]?.[stat];old.teamStats[side]??={};if(prev===null&&old.statConflicts?.includes(side+':'+stat))continue;if(Number.isInteger(prev)&&prev!==value){old.teamStats[side][stat]=null;old.statConflicts??=[];old.statConflicts.push(side+':'+stat);}else old.teamStats[side][stat]=value;}}old.statsSource={source:source.source,url:source.url,fetchedAt:source.fetchedAt};}if(!old.halfTime&&r.halfTime){old.halfTime=r.halfTime;old.halfTimeSource={source:source.source,url:source.url,fetchedAt:source.fetchedAt};supplemented.add(k);}}
   else if(missingSeasons.includes(r.season))games.set(k,{id:`archive:${league}:${r.date}:${home.id.split(':').at(-1)}:${away.id.split(':').at(-1)}`,league,season:r.season,date:r.date,startsAt:r.date+'T00:00:00.000Z',datePrecision:'day',home,away,status:'final',fullTime:r.fullTime,halfTime:r.halfTime,teamStats:r.teamStats||null,statsSource:{source:source.source,url:source.url,fetchedAt:source.fetchedAt},source:source.source,sourceUrl:source.url,sourceFetchedAt:source.fetchedAt});
  }}
 for(const k of conflicts)games.delete(k);
 return {games:[...games.values()].sort((a,b)=>b.startsAt.localeCompare(a.startsAt)),integrity:{crossChecked:verified.size,halfTimesAdded:supplemented.size,conflictingMatches:conflicts.size},sourceDetails:archives.map(s=>({source:s.source,url:s.url,season:s.season,fetchedAt:s.fetchedAt||null,dataThrough:s.dataThrough||null,available:!s.error,records:s.rows.length}))};
}
