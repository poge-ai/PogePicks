/** Bounded local observations, not a historical provider or opening-line feed. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {MARKET_CATALOG,validPrice} from '../public/markets.mjs';
const BASE=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','.cache','market-history');
const SPORTS={basketball_nba:'NBA',americanfootball_nfl:'NFL',baseball_mlb:'MLB',icehockey_nhl:'NHL'};
export function validateHistoryQuery(sport,eventId,market){
  if(!SPORTS[sport]||!MARKET_CATALOG[SPORTS[sport]][market]||!/^[a-zA-Z0-9_-]{8,100}$/.test(eventId||''))throw Object.assign(Error('Invalid sport, event or market for quote history.'),{status:400});
  return SPORTS[sport];
}
export function createMarketHistory({dir=process.env.POGEPICKS_HISTORY_DIR||BASE,maxRows=2400,retentionMs=30*86400000,maxFiles=100}={}){
  const locks=new Map();
  const filename=(sport,eventId,market)=>path.join(dir,createHash('sha256').update(JSON.stringify([sport,eventId,market])).digest('hex')+'.json');
  function record(q,context){
    if(q.sport!==context.league||q.eventId!==context.eventId||q.market!==context.market||!validPrice(q.price)||!['win','spread','over','under'].includes(q.side)||
      typeof q.participant!=='string'||q.participant.length>160||typeof q.bookmakerKey!=='string'||typeof q.bookmaker!=='string'||
      !Number.isFinite(Date.parse(context.observedAt))||q.side!=='win'&&(!Number.isFinite(q.point)||Math.abs(q.point)>=10000))return null;
    return {sport:q.sport,eventId:q.eventId,market:q.market,bookmakerKey:q.bookmakerKey.slice(0,80),bookmaker:q.bookmaker.slice(0,80),participant:q.participant,
      side:q.side,point:q.side==='win'?null:q.point,price:q.price,settlement:String(q.settlement||'provider-default').slice(0,80),
      updatedAt:typeof q.updatedAt==='string'?q.updatedAt.slice(0,40):null,observedAt:context.observedAt};
  }
  async function read(sport,eventId,market,{now=Date.now()}={}){
    const league=validateHistoryQuery(sport,eventId,market);
    try{
      const raw=JSON.parse(await fs.readFile(filename(sport,eventId,market),'utf8'));
      if(!Array.isArray(raw))throw Error('Invalid local quote history.');
      return raw.map(q=>record(q,{league,eventId,market,observedAt:q.observedAt})).filter(q=>q&&Date.parse(q.observedAt)<=now&&Date.parse(q.observedAt)>=now-retentionMs).slice(-maxRows);
    }catch(error){if(error.code==='ENOENT')return [];throw error;}
  }
  async function append(sport,eventId,market,outcomes,observedAt){
    const league=validateHistoryQuery(sport,eventId,market),file=filename(sport,eventId,market);
    const task=(locks.get(file)||Promise.resolve()).catch(()=>{}).then(async()=>{
      const now=Date.parse(observedAt);if(!Number.isFinite(now))throw Error('Invalid observation timestamp.');
      const previous=await read(sport,eventId,market,{now});
      const rows=outcomes.map(q=>record(q,{league,eventId,market,observedAt})).filter(Boolean);
      if(!rows.length)return previous;
      const seen=new Set(previous.map(q=>JSON.stringify(q)));
      const merged=[...previous,...rows.filter(q=>{const id=JSON.stringify(q);if(seen.has(id))return false;seen.add(id);return true;})].sort((a,b)=>a.observedAt.localeCompare(b.observedAt)).slice(-maxRows);
      await fs.mkdir(dir,{recursive:true});
      const temp=file+'.'+process.pid+'.'+Math.random().toString(36).slice(2)+'.tmp';
      try{await fs.writeFile(temp,JSON.stringify(merged),{mode:0o600});await fs.rename(temp,file);}finally{await fs.rm(temp,{force:true}).catch(()=>{});}
      const files=(await fs.readdir(dir)).filter(name=>/^[0-9a-f]{64}\.json$/.test(name));
      if(files.length>maxFiles){
        const stats=await Promise.all(files.map(async name=>({name,time:(await fs.stat(path.join(dir,name))).mtimeMs})));
        for(const entry of stats.sort((a,b)=>a.time-b.time).slice(0,files.length-maxFiles))await fs.rm(path.join(dir,entry.name),{force:true});
      }
      return merged;
    });
    locks.set(file,task);try{return await task;}finally{if(locks.get(file)===task)locks.delete(file);}
  }
  return {read,append};
}
