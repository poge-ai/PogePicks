import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs/promises';
import path from 'node:path';
import {cacheKey,saveProviderCache,loadProviderCache,cacheFile} from '../lib/provider-cache.mjs';
const value={rows:[{gameId:'1234',value:22}],source:'Test provider',games:1};
test('private persisted cache supports restarts, TTL and hashed cache names',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'poge-cache-'));
 try{
  const key=cacheKey({sport:'NBA',id:'100',name:'Alex Example',team:'CHI'});const now=1740000000000;
  assert.equal(await loadProviderCache(key,{dir,now}),null);
  await saveProviderCache(key,value,{dir,now});
  const name=path.basename(cacheFile(key,dir));assert.match(name,/^[a-f0-9]{64}\.json$/);
  assert.equal(name.includes('Alex'),false);
  assert.deepEqual((await loadProviderCache(key,{dir,now:now+1000})).value,value);
  assert.equal(await loadProviderCache(key,{dir,now:now+24*60*60*1000+1}),null);
  assert.equal(await loadProviderCache('wrong key',{dir,now}),null);
  assert.rejects(()=>saveProviderCache(key,{rows:[]},{dir,now}),/Cannot cache/);
  const files=await fs.readdir(dir);assert.equal(files.length,1,'atomic write did not leave temp files');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
