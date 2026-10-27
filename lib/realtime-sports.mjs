/** Optional Realtime Sports API adapter. Not associated with realsports.io / Real Sports.
 * Uses only documented, credentialed endpoints. No scraping, no fabricated log rows.
 */
const ROUTES={NBA:'basketball',NFL:'football',MLB:'baseball',NHL:'hockey'};
import {REALTIME_BASE,normalizeRealtimeKey,explainRealtimeStatus} from './realtime-auth.mjs';
const BASE=REALTIME_BASE;
const tidy=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const numeric=v=>v===null||v===undefined||v===''?null:Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
const alias={JAX:'JAC',WSH:'WAS',LA:'LAR',ARZ:'ARI',GS:'GSW',NY:'NYK',BKN:'BKN',BRK:'BKN',SA:'SAS',NO:'NOP',PHO:'PHX',PHX:'PHX',UTAH:'UTA'};
const sameTeam=(a,b)=>{let x=String(a||'').toUpperCase(),y=String(b||'').toUpperCase();return x===y||alias[x]===y||alias[y]===x};

// The documented search response contains stable athlete IDs and team affiliations.
export function selectAthlete(payload,{name,team}={}){
 const candidates=Array.isArray(payload?.data)?payload.data:Array.isArray(payload)?payload:[];
 const exact=candidates.filter(p=>tidy(p.displayName||p.fullName||p.name)===tidy(name));
 const matching=exact.filter(p=>p.team&&sameTeam(p.team.abbreviation||p.team.abbrev||p.team.code||'',team));
 if(matching.length!==1||!/^[A-Za-z0-9_-]{1,64}$/.test(String(matching[0]?.id||'')))throw Error('No unique athlete matched both name and team in Realtime Sports API.');
 return matching[0];
}

// Provider schemas can contain stat objects, objects of categories, or named stat arrays.
// Never treat missing/unparseable stats as zero.
function flattenStats(input,out={},depth=0){
 if(depth>5||input===null||input===undefined)return out;
 if(Array.isArray(input)){
  for(const entry of input){
   if(entry&&typeof entry==='object'&&('name'in entry||'key'in entry||'label'in entry)){
    const key=entry.name||entry.key||entry.label||entry.abbreviation;
    const value=entry.value??entry.stat??entry.displayValue;
    if(numeric(value)!==null)out[tidy(key)]=numeric(value);
   }
   flattenStats(entry,out,depth+1);
  }
 }else if(typeof input==='object'){
  for(const [key,value] of Object.entries(input)){
   if(['team','athlete','opponent','event','game','competitions','date','status','homeTeam','awayTeam'].includes(key))continue;
   if(value!==null&&typeof value==='object')flattenStats(value,out,depth+1);
   else if(numeric(value)!==null)out[tidy(key)]=numeric(value);
  }
 }
 return out;
}
const METRICS={
 NBA:{points:['points','pts'],rebounds:['rebounds','reb','totalrebounds'],assists:['assists','ast'],threes:['threepointfieldgoalsmade','threepointersmade','fg3m','threes'],blocks:['blocks','blk'],steals:['steals','stl'],turnovers:['turnovers','tov']},
 NFL:{pass_yds:['passingyards','passyards','passingyds','passyds'],pass_tds:['passingtouchdowns','passingtouchdown','passingtds','passtds'],rush_yds:['rushingyards','rushyards','rushingyds'],rec_yds:['receivingyards','recyards','receivingyds'],receptions:['receptions','rec']},
 MLB:{hits:['hits','battinghits','h'],total_bases:['totalbases','tb'],rbis:['rbi','rbis','runsbattedin'],strikeouts:['pitchingstrikeouts','strikeoutspitched','pitcherstrikeouts','so']},
 NHL:{shots_on_goal:['shots','shotsongoal','sog'],goals:['goals'],assists:['assists'],points:['points'],saves:['saves','goaliesaves']}
};
function entries(payload){
 const d=payload?.data??payload;
 if(Array.isArray(d))return d;
 if(!d||typeof d!=='object')return [];
 for(const key of ['games','events','entries','gameLog','gamelog','logs','items','splits']){
  const val=d[key];
  if(Array.isArray(val))return val;
  if(val&&typeof val==='object'){
   if(Array.isArray(val.events))return val.events;
   if(Array.isArray(val.entries))return val.entries;
   if(Object.values(val).every(v=>v&&typeof v==='object'))return Object.values(val);
  }
 }
 return [];
}
export function normalizeRealtimeLogs(payload,{sport,name,team,playerId,season,now=new Date()}={}){
 if(!METRICS[sport])throw Error('Unsupported sports league');
 const rows=[];const today=now.toISOString().slice(0,10);
 for(const entry of entries(payload)){
  if(!entry||typeof entry!=='object')continue;
  const event=entry.event||entry.game||entry.competition||{};
  const rawDate=entry.date||entry.gameDate||event.date||entry.startDate||'';
  const date=String(rawDate).slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>today||Number.isNaN(Date.parse(`${date}T00:00:00Z`)))continue;
  const status=String(entry.status?.type?.name||entry.status?.state||event.status?.state||entry.status||'').toLowerCase();
  if(status&&/pre|sched|live|progress|postpon|cancel/.test(status))continue;
  if(date===today&&!status)continue; // Today's incomplete log must have final status
  const type=entry.seasonType??event.seasonType;
  if(type!==undefined&&type!==null&&!['2','reg','regular','regular season'].includes(String(type).toLowerCase()))continue;
  const gameId=String(entry.gameId||entry.eventId||event.id||entry.id||'');
  if(!gameId)continue;
  const opp=entry.opponent?.abbreviation||entry.opponent?.shortName||entry.opponentAbbrev||entry.opponent||event.opponent?.abbreviation||'—';
  let home=entry.home??entry.isHome??null;
  if(typeof home!=='boolean')home=null;
  const flat=flattenStats(entry.statistics??entry.stats??entry.statLine??entry.categories??{});
  for(const [stat,names] of Object.entries(METRICS[sport])){
   const value=names.map(k=>flat[tidy(k)]).find(v=>v!==undefined);
   if(value===undefined)continue;
   rows.push({sport,type:'player',name,playerId:String(playerId),team,season:Number(entry.season??season)||season,date,opponent:String(opp),home,gameId,stat,value,final:/(?:post$|final|completed|closed)/i.test(status),status,source:'Realtime Sports API'});
  }
 }
 return [...new Map(rows.map(r=>[`${r.gameId}:${r.stat}`,r])).values()].sort((a,b)=>b.date.localeCompare(a.date));
}

export function seasonsFor(sport,now){const y=now.getUTCFullYear(),m=now.getUTCMonth();const first=['NBA','NHL'].includes(sport)?(m>=8?y:y-1):sport==='NFL'?(m>=7?y:y-1):y;return [first,first-1]}
export async function getRealtimePlayerLogs({sport,id,name,team,key,fetchImpl=fetch,now=new Date(),delay=ms=>new Promise(resolve=>setTimeout(resolve,ms)),maxSeasons=2}={}){
 if(!ROUTES[sport])throw Error('Unsupported league');
 key=normalizeRealtimeKey(key);
 const root=`${BASE}/sports/${ROUTES[sport]}/leagues/${sport.toLowerCase()}/athletes`;
 const header={Authorization:`Bearer ${key}`,Accept:'application/json'};
 const fetchJson=async url=>{
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),11000);
  try{
   const response=await fetchImpl(url,{headers:header,signal:ctrl.signal});
   if(!response.ok){const detail=explainRealtimeStatus(response.status,await response.json().catch(()=>null),response.headers);throw Object.assign(Error(detail.message),{status:response.status,code:detail.code});}
   const payload=await response.json();if(payload?.success===false)throw Error('Realtime Sports API rejected the request.');return payload;
  }finally{clearTimeout(timer);}
 };
 const search=await fetchJson(`${root}/search?query=${encodeURIComponent(name)}&limit=20`);
 const athlete=selectAthlete(search,{name,team});
 const all=[],coverage=[],warnings=[],failures=[];
 const years=seasonsFor(sport,now).slice(0,maxSeasons);
 for(const year of years){
  // Free tier is limited to one request per second.
  await delay(1100);
  try{
   const payload=await fetchJson(`${root}/${encodeURIComponent(athlete.id)}/gamelog?season=${year}&seasonType=2`);
   const rows=normalizeRealtimeLogs(payload,{sport,name,team,playerId:id,season:year,now});
   if(rows.length){all.push(...rows);coverage.push(year);}else warnings.push(`No supported dated ${year} game records returned.`);
  }catch(err){warnings.push(`${year}: ${err.message}`);failures.push(err);if([401,403,429].includes(err.status))break;}
 }
 if(!all.length){const problem=failures.find(error=>[401,403,429].includes(error.status));if(problem)throw problem;throw Error('Provider returned no compatible, completed game stats. Existing league feeds will be tried.');}
 const unique=[...new Map(all.map(r=>[`${r.gameId}:${r.stat}`,r])).values()].sort((a,b)=>b.date.localeCompare(a.date));
 return {sport,playerId:String(id),player:name,team,rows:unique,games:new Set(unique.map(r=>r.gameId)).size,seasons:coverage,source:'Realtime Sports API (licensed developer key)',cached:false,stale:false,partial:warnings.length>0,warning:warnings.join(' '),retrievedAt:new Date().toISOString()};
}
