/** Experimental, key-free player game-log adapter for ESPN's UNOFFICIAL public endpoint.
 * Only the server talks to the upstream API. Missing/unparseable stats are NEVER zero.
 * ESPN can alter the response or restrict access without notice.
 */
const URL_BASE='https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/';
const CACHE=new Map();
const TTL=5*60*1000;
const normalized=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const LABELS={pts:'points',points:'points',reb:'rebounds',rebounds:'rebounds',ast:'assists',assists:'assists',stl:'steals',steals:'steals',blk:'blocks',blocks:'blocks',to:'turnovers',tov:'turnovers',turnovers:'turnovers',fg3m:'threes',threept:'threes',threepointersmade:'threes',threepointfieldgoalsmade:'threes','3pm':'threes','3pt':'threes',fg3:'threes',threepointfieldgoalsmadethreepointfieldgoalsattempted:'threes',min:'minutes',minutes:'minutes'};
function parseValue(raw,stat) {
 if(raw===null||raw===undefined||typeof raw==='object')return null;
 const text=String(raw).trim();
 if(!text||/^(dnp|did not play|inactive|--|n\/a)$/i.test(text))return null;
 const minutes=/^(\d+):(\d{2})$/.exec(text);
 if(stat==='minutes'&&minutes)return Number(minutes[1])+Number(minutes[2])/60;
 const made=/^(\d+)\s*[-/]\s*(\d+)$/.exec(text);
 if(stat==='threes'&&made)return Number(made[1]);
 const n=Number(text);return Number.isFinite(n)&&n>=0?n:null;
}
function statMapFromEntry(entry,topLabels=[]) {
 const result=new Map();
 const add=(label,raw)=>{
  const stat=LABELS[normalized(label)]|| (normalized(label)==='3pt'?'threes':null);
  if(!stat)return;
  const value=parseValue(raw,stat);
  if(value!==null)result.set(stat,value);
 };
 if(Array.isArray(entry?.stats)) {
  const labels=Array.isArray(entry.labels)?entry.labels:topLabels;
  entry.stats.forEach((value,index)=>add(typeof labels[index]==='object'?(labels[index].abbreviation||labels[index].name||labels[index].displayName):labels[index],value));
 } else if(entry?.stats && typeof entry.stats==='object') {
  for(const [key,val] of Object.entries(entry.stats))add(key,val);
 }
 for(const [key,val] of Object.entries(entry||{}))if(!['stats','values'].includes(key))add(key,val);
 if(Array.isArray(entry?.values)&&Array.isArray(topLabels))entry.values.forEach((value,i)=>add(topLabels[i],value));
 return result;
}
const asRecords=obj=> Array.isArray(obj)?obj : obj && typeof obj==='object'?Object.entries(obj).map(([id,record])=>({...record,eventId:record?.eventId||record?.id||id})):[];
export function parseNbaGamelog(payload,{playerId,name,team='',season}={}) {
 if(!payload||typeof payload!=='object')throw Error('Unrecognized game-log response.');
 const meta=new Map();
 for(const event of asRecords(payload.events||payload.games||payload.gameLog)) {
  const id=String(event.eventId||event.id||'');if(id)meta.set(id,event);
 }
 const labelSets=[payload.labels,payload.statNames,payload.names].find(Array.isArray)||[];
 const candidates=[];
 for(const type of payload.seasonTypes||[]) {
  // Regular season only. An omitted ID is allowed because provider metadata can be inconsistent.
  if(type.id&&String(type.id)!=='2'&&!/regular/i.test(String(type.name||type.displayName||'')))continue;
  for(const category of type.categories||[]) {
   const labels=category.labels||labelSets;
   for(const game of asRecords(category.events||category.games))candidates.push({game,labels});
  }
 }
 // The event table can be the entire gamelog in a newer response format.
 if(!candidates.length){for(const game of asRecords(payload.events||payload.games||payload.gameLog))candidates.push({game,labels:labelSets});}
 const dedup=new Map();
 for(const {game,labels} of candidates) {
  const id=String(game.eventId||game.id||'');
  const context=meta.get(id)||game;
  const dateRaw=String(context.gameDate||context.date||context.eventDate||game.gameDate||game.date||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)||dateRaw>new Date().toISOString().slice(0,10))continue;
  const opponentObj=context.opponent||game.opponent||{};
  const opponent=String(opponentObj.abbreviation||opponentObj.displayName||context.opponentAbbreviation||game.opponentAbbreviation||'—');
  const homeAway=String(context.atVs||context.homeAway||context.home_away||'').toLowerCase();
  const home=homeAway==='vs'||homeAway==='home'?true:homeAway==='@'||homeAway==='away'?false:null;
  const entries=statMapFromEntry(game,labels);
  const mins=entries.get('minutes')??null;
  for(const [stat,value] of entries) {
   if(stat==='minutes')continue;
   const key=`${id||dateRaw+opponent}:${stat}`;
   if(dedup.has(key))continue;
   dedup.set(key,{sport:'NBA',type:'player',name,playerId:String(playerId),team,opponent,date:dateRaw,gameId:id,stat,value,minutes:mins,home,season,source:'ESPN public game logs (unofficial)'});
  }
 }
 return [...dedup.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
async function requestJson(url,fetchImpl=fetch) {
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
 try {
  const res=await fetchImpl(url,{signal:ctrl.signal,headers:{Accept:'application/json'}});
  if(!res.ok)throw Error(`ESPN game-log provider returned HTTP ${res.status}`);
  return await res.json();
 } finally{clearTimeout(timer);}
}
export async function getNbaPlayerGameLogs({id,name,team='',refresh=false,fetchImpl=fetch,now=new Date()}={}) {
 if(!/^\d{1,20}$/.test(String(id||'')))throw Object.assign(Error('Select a player from the live roster first.'),{status:400});
 if(typeof name!=='string'||!name.trim())throw Object.assign(Error('Missing player name.'),{status:400});
 const key=String(id),existing=CACHE.get(key);
 if(!refresh&&existing&&Date.now()<existing.expiry)return {...existing.data,cached:true};
 // For NBA, ESPN uses END-year: e.g. October 2026 is the 2026-27 season => 2027.
 const endingYear=now.getUTCMonth()>=8?now.getUTCFullYear()+1:now.getUTCFullYear();
 const seasons=[endingYear,endingYear-1];
 const outcomes=await Promise.allSettled(seasons.map(async season=>{
  const url=`${URL_BASE}${encodeURIComponent(key)}/gamelog?season=${season}`;
  const payload=await requestJson(url,fetchImpl);
  return parseNbaGamelog(payload,{playerId:key,name:name.trim(),team,season});
 }));
 const success=outcomes.filter(item=>item.status==='fulfilled');
 if(!success.length)throw Error(outcomes[0]?.reason?.message||'ESPN player game logs unavailable.');
 const combined=new Map();
 for(const result of success)for(const row of result.value){const id=`${row.gameId||row.date+row.opponent}:${row.stat}`;if(!combined.has(id))combined.set(id,row);}
 const games=new Set([...combined.values()].map(r=>r.gameId||`${r.date}:${r.opponent}`));
 const data={playerId:key,player:name.trim(),sport:'NBA',rows:[...combined.values()].sort((a,b)=>b.date.localeCompare(a.date)),games:games.size,seasons,source:'ESPN public athlete gamelog (unofficial; no API key required)',retrievedAt:new Date().toISOString(),partial:success.length<2,warning:success.length<2?'One season could not be fetched. Older games may be missing.':'',cached:false};
 CACHE.set(key,{data,expiry:Date.now()+TTL});
 if(CACHE.size>150)CACHE.delete(CACHE.keys().next().value);
 return data;
}
export function clearGameLogsCache(){CACHE.clear();}
