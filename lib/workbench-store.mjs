/** Atomic per-user research storage; never mixed with credentials or served as a static file. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {configDirectory} from './user-config.mjs';
import {emptyWorkbench,validateState,applyWorkbench} from '../public/workbench.mjs';
export function createWorkbenchStore({dir=configDirectory()}={}){
 const file=path.join(dir,'research-tools.json');let queue=Promise.resolve();
 async function read(){try{return validateState(JSON.parse(await fs.readFile(file,'utf8')));}catch(error){if(error.code==='ENOENT')return emptyWorkbench();throw Object.assign(Error('Research tools could not be read. The stored file has not been replaced.'),{status:500});}}
 async function transact(operation){
  const task=queue.catch(()=>{}).then(async()=>{
   const previous=await read(),changed=await operation(previous),state=validateState(changed.state);
   if(state===previous)return changed;
   await fs.mkdir(dir,{recursive:true,mode:0o700});const temp=path.join(dir,`.research-tools-${randomUUID()}.tmp`);
   try{await fs.writeFile(temp,JSON.stringify(state),{mode:0o600,flag:'wx'});await fs.rename(temp,file);await fs.chmod(file,0o600).catch(()=>{});}finally{await fs.rm(temp,{force:true}).catch(()=>{});}
   return changed;
  });queue=task;return task;
 }
 return {read,transact,command:(command,now)=>transact(state=>applyWorkbench(state,command,now))};
}
