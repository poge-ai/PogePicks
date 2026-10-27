/** Disk cache for normalized (NON-credential) provider data. Never writes API keys. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const BASE=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','.cache','authorized-player-logs');
export const cacheKey=({sport,id,name,team})=>[sport,id,String(name||'').normalize('NFKC').toLowerCase(),team].join(':');
export const cacheFile=(key,dir=BASE)=>path.join(dir,createHash('sha256').update(key).digest('hex')+'.json');
export async function loadProviderCache(key,{dir=BASE,now=Date.now(),staleMs=24*60*60*1000}={}){
 try{
  const file=JSON.parse(await fs.readFile(cacheFile(key,dir),'utf8'));
  if(file?.key!==key||!Number.isFinite(file.savedAt)||file.savedAt>now||now-file.savedAt>staleMs||!Array.isArray(file.value?.rows)||!file.value.rows.length)return null;
  return {value:file.value,savedAt:file.savedAt,ageMs:now-file.savedAt};
 }catch{return null;}
}
export async function saveProviderCache(key,value,{dir=BASE,now=Date.now()}={}){
 if(!Array.isArray(value?.rows)||!value.rows.length)throw Error('Cannot cache missing logs.');
 await fs.mkdir(dir,{recursive:true});
 const file=cacheFile(key,dir),pending=`${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
 try{await fs.writeFile(pending,JSON.stringify({key,savedAt:now,value}),{mode:0o600});await fs.rename(pending,file);}
 finally{await fs.rm(pending,{force:true}).catch(()=>{});}
}
