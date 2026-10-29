/** Atomic per-user research storage, shared-process locking and recoverable restores. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {configDirectory} from './user-config.mjs';
import {emptyWorkbench,applyWorkbench} from '../public/workbench.mjs';
import {canonicalWorkspace,parseBackup} from '../public/workbench-audit.mjs';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function createWorkbenchStore({dir=configDirectory()}={}){
 const file=path.join(dir,'research-tools.json'),lockFile=path.join(dir,'.research-tools.lock');let queue=Promise.resolve();
 async function read(){try{const stat=await fs.stat(file);if(stat.size>20000000)throw Error('Research file too large');return canonicalWorkspace(JSON.parse(await fs.readFile(file,'utf8')));}catch(error){if(error.code==='ENOENT')return emptyWorkbench();throw Object.assign(Error('Research tools could not be validated. The stored file has not been replaced; preserve it before recovering from a backup.'),{status:500});}}
 async function acquire(){
  await fs.mkdir(dir,{recursive:true,mode:0o700});const token=randomUUID();
  for(let attempt=0;attempt<200;attempt++){
   try{const handle=await fs.open(lockFile,'wx',0o600);await handle.writeFile(JSON.stringify({pid:process.pid,token}));await handle.close();return async()=>{try{const current=JSON.parse(await fs.readFile(lockFile,'utf8'));if(current.token===token)await fs.unlink(lockFile);}catch{}};}
   catch(error){
    if(error.code!=='EEXIST')throw error;
    try{
     const stale=JSON.parse(await fs.readFile(lockFile,'utf8'));let dead=false;
     try{process.kill(stale.pid,0);}catch(e){dead=e.code==='ESRCH';}
     if(dead){const reclaim=lockFile+'.reclaim';let handle;
      try{handle=await fs.open(reclaim,'wx',0o600);const current=JSON.parse(await fs.readFile(lockFile,'utf8'));let stillDead=false;try{process.kill(current.pid,0);}catch(e){stillDead=e.code==='ESRCH';}if(stillDead)await fs.unlink(lockFile);}
      catch(e){if(e.code!=='EEXIST'&&e.code!=='ENOENT')throw e;}
      finally{if(handle){await handle.close();await fs.rm(reclaim,{force:true});}}
     }
    }catch{/* A writer may still be creating its lock file; wait without overwriting it. */}
    await wait(25);
   }
  }
  throw Object.assign(Error('Another PogePicks process is updating research tools. Retry after it finishes.'),{status:503});
 }
 async function restorePoint(previous){
  const name=`research-tools-recovery-${Date.now()}-${randomUUID()}.json`;
  await fs.writeFile(path.join(dir,name),JSON.stringify({format:'pogepicks-research-tools',schema:1,appVersion:'recovery',exportedAt:new Date().toISOString(),state:previous}),{mode:0o600,flag:'wx'});
  const files=(await fs.readdir(dir)).filter(n=>/^research-tools-recovery-.*\.json$/.test(n)).sort();for(const old of files.slice(0,-5))await fs.rm(path.join(dir,old),{force:true});return name;
 }
 async function transact(operation,{recovery=false}={}){
  const task=queue.catch(()=>{}).then(async()=>{
   const release=await acquire();try{
    const previous=await read(),changed=await operation(previous),state=canonicalWorkspace(changed.state);
    if(changed.state===previous)return changed;
    const serialized=JSON.stringify(state);if(Buffer.byteLength(serialized)>20000000)throw Object.assign(Error('Research storage exceeds 20 MB. Export and remove older records first.'),{status:400});
    if(recovery)changed.recoveryFile=await restorePoint(previous);
    const temp=path.join(dir,`.research-tools-${randomUUID()}.tmp`);
    try{await fs.writeFile(temp,serialized,{mode:0o600,flag:'wx'});await fs.rename(temp,file);await fs.chmod(file,0o600).catch(()=>{});}finally{await fs.rm(temp,{force:true}).catch(()=>{});}
    return {...changed,state};
   }finally{await release();}
  });queue=task;return task;
 }
 async function restore(input){
  const parsed=parseBackup(input);
  return transact(previous=>{const state=parsed.state;state.budget={...previous.budget,epoch:(previous.budget.epoch||0)+1};state.revision=Math.max(previous.revision,state.revision)+1;state.audit.unshift({revision:state.revision,at:new Date().toISOString(),type:'backup.restore'});state.audit=state.audit.slice(0,300);return {state,result:parsed.summary};},{recovery:true});
 }
 return {read,transact,restore,command:(command,now)=>transact(state=>applyWorkbench(state,command,now),{recovery:command.type==='paper.prune'})};
}
