/** Bounded private sports snapshots. No credentials or user-entered betting records. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {configDirectory} from './user-config.mjs';
const digest=value=>createHash('sha256').update(value).digest('hex');
const MAX_FILE=4_000_000,MAX_FILES=128,MAX_BYTES=64_000_000;
const keyValid=key=>typeof key==='string'&&/^(roster:[A-Z]{3}|player:[A-Z]{3}:\d{1,20}|team:[A-Z]{3}:[235]|schedule:(?:[1-9]|1[0-4]))$/.test(key);
export function createSportsStore({namespace='nba-api',keyPattern=null,dir=path.join(configDirectory(),namespace),now=()=>Date.now()}={}){
 const allowed=keyPattern?(key=>typeof key==='string'&&keyPattern.test(key)):keyValid;
 let queue=Promise.resolve(),warning=null;
 const filename=key=>path.join(dir,digest(key)+'.json');
 async function read(key){
  if(!allowed(key))throw Error('Invalid NBA cache key.');
  try{
   const file=filename(key),stat=await fs.stat(file);if(stat.size>MAX_FILE)throw Error('Snapshot too large');
   const raw=JSON.parse(await fs.readFile(file,'utf8'));
   if(raw.schema!==1||raw.key!==key||!Number.isFinite(raw.savedAt)||raw.savedAt>now()+60000||now()-raw.savedAt>90*86400000||raw.digest!==digest(JSON.stringify(raw.entry))||!raw.entry||!Number.isFinite(raw.entry.time)||raw.entry.time>now()+60000)throw Error('Snapshot failed validation');
   return raw.entry;
  }catch(error){if(error.code!=='ENOENT')warning='An unreadable NBA snapshot was ignored; fresh source data is required.';return null;}
 }
 async function save(key,entry){
  if(!allowed(key))throw Error('Invalid NBA cache key.');
  const task=queue.catch(()=>{}).then(async()=>{
   await fs.mkdir(dir,{recursive:true,mode:0o700});
   const body=JSON.stringify({schema:1,key,savedAt:now(),digest:digest(JSON.stringify(entry)),entry});if(Buffer.byteLength(body)>MAX_FILE)throw Error('NBA snapshot exceeds 4 MB.');
   const target=filename(key),temp=path.join(dir,'.nba-'+randomUUID()+'.tmp');
   // Atomic rename prevents half-written responses, including readers in another process.
   try{await fs.writeFile(temp,body,{mode:0o600,flag:'wx'});await fs.rename(temp,target);await fs.chmod(target,0o600).catch(()=>{});}finally{await fs.rm(temp,{force:true}).catch(()=>{});}
   const files=[];for(const name of await fs.readdir(dir)){if(!/^[a-f0-9]{64}\.json$/.test(name))continue;try{const stat=await fs.stat(path.join(dir,name));files.push({name,size:stat.size,time:stat.mtimeMs});}catch{}}
   files.sort((a,b)=>b.time-a.time);let bytes=0;
   for(let i=0;i<files.length;i++){const file=files[i];bytes+=file.size;if(i>=MAX_FILES||bytes>MAX_BYTES||now()-file.time>90*86400000)await fs.rm(path.join(dir,file.name),{force:true});}
   return true;
  });queue=task;return task;
 }
 return {read,save,get warning(){return warning;},limits:{maxFiles:MAX_FILES,maxBytes:MAX_BYTES,maxFileBytes:MAX_FILE,retentionDays:90}};
}

export const createNbaStore=options=>createSportsStore(options);
