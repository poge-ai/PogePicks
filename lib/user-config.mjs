/** Private, per-user credentials shared by every extracted PogePicks release. */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
const NAMES=['ODDS_API_KEY','REALTIME_SPORTS_API_KEY'];
export function configDirectory({env=process.env,platform=process.platform,home=os.homedir()}={}){
  if(env.POGEPICKS_CONFIG_DIR)return path.resolve(env.POGEPICKS_CONFIG_DIR);
  if(platform==='win32')return path.join(env.LOCALAPPDATA||path.join(home,'AppData','Local'),'PogePicks');
  if(platform==='darwin')return path.join(home,'Library','Application Support','PogePicks');
  return path.join(env.XDG_CONFIG_HOME||path.join(home,'.config'),'pogepicks');
}
export function parseEnv(content){
  const result={};for(const line of content.split(/\r?\n/)){
    const match=line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if(match)result[match[1]]=match[2].replace(/^(['"])(.*)\1$/,'$2');
  }return result;
}
const usable=value=>typeof value==='string'&&value.trim()&&!/paste_your|your[_ -]?(api[_ -]?)?key/i.test(value);
export async function createUserConfig({root,env=process.env,dir=configDirectory({env})}={}){
  const publicRoot=path.resolve(root,'public'),relative=path.relative(publicRoot,path.resolve(dir));
  if(relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative)))throw Error('Shared credentials must be stored outside public/.');
  const file=path.join(dir,'credentials.json');let warning='',queue=Promise.resolve();
  const read=async()=>{
    try{
      const data=JSON.parse(await fs.readFile(file,'utf8'));
      if(!data||Array.isArray(data)||typeof data!=='object')throw Error('Invalid config');
      const clean={};for(const name of NAMES)if(Object.hasOwn(data,name)){
        if(typeof data[name]!=='string'||data[name].length>2048)throw Error('Invalid credential');clean[name]=data[name];
      }return clean;
    }catch(error){if(error.code==='ENOENT')return {};throw Object.assign(Error('Shared credentials could not be read.'),{code:'CONFIG_READ_FAILED'});}
  };
  const write=async data=>{
    await fs.mkdir(dir,{recursive:true,mode:0o700});
    const temp=path.join(dir,`.credentials-${randomUUID()}.tmp`);
    try{await fs.writeFile(temp,JSON.stringify(data,null,2)+'\n',{mode:0o600,flag:'wx'});await fs.rename(temp,file);await fs.chmod(file,0o600).catch(()=>{});}
    finally{await fs.rm(temp,{force:true}).catch(()=>{});}
  };
  const legacy=parseEnv(await fs.readFile(path.join(root,'.env'),'utf8').catch(error=>{if(error.code==='ENOENT')return '';throw error;}));
  let shared={},readable=true;
  try{shared=await read();}catch{readable=false;warning='Shared credentials could not be read. Fix the private configuration file before saving keys.';}
  let migrated=false;
  if(readable){
    for(const name of NAMES)if(!Object.hasOwn(shared,name)&&usable(legacy[name])){shared[name]=legacy[name].trim();migrated=true;}
    if(migrated)try{await write(shared);}catch{warning='Existing .env keys work in this folder, but migration could not be saved. Check your user configuration folder permissions.';}
  }
  const keys={};for(const name of NAMES)keys[name]=usable(env[name])?env[name].trim():Object.hasOwn(shared,name)?shared[name]:(usable(legacy[name])?legacy[name].trim():'');
  return {keys,legacy,get warning(){return warning;},async save(name,value){
    if(!NAMES.includes(name)||typeof value!=='string'||value.length>2048)throw Error('Invalid credential setting');
    const task=queue.catch(()=>{}).then(async()=>{const data=await read();data[name]=value;await write(data);keys[name]=value;warning='';});
    queue=task;await task;
  }};
}
