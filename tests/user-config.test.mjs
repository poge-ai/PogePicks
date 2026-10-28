import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {configDirectory,createUserConfig} from '../lib/user-config.mjs';
const fixtureKey='test_1234567890123456';
async function fixture(run){const root=await fs.mkdtemp(path.join(os.tmpdir(),'pogepicks-config-test-'));try{const a=path.join(root,'release-a'),b=path.join(root,'release-b'),dir=path.join(root,'private');await fs.mkdir(a);await fs.mkdir(b);await run({a,b,dir});}finally{await fs.rm(root,{recursive:true,force:true});}}
test('credentials migrate once and persist between extracted releases, including explicit removals',()=>fixture(async({a,b,dir})=>{
 await fs.writeFile(path.join(a,'.env'),`ODDS_API_KEY=${fixtureKey}\nREALTIME_SPORTS_API_KEY="rtsp_live.abc+231=="\nPORT=3199\n`);
 const first=await createUserConfig({root:a,dir,env:{}});assert.equal(first.keys.ODDS_API_KEY,fixtureKey);assert.equal(first.legacy.PORT,'3199');assert.equal(first.warning,'');
 const second=await createUserConfig({root:b,dir,env:{}});assert.equal(second.keys.REALTIME_SPORTS_API_KEY,'rtsp_live.abc+231==');assert.equal(second.keys.ODDS_API_KEY,fixtureKey);
 await second.save('ODDS_API_KEY','');
 const old=await createUserConfig({root:a,dir,env:{}});assert.equal(old.keys.ODDS_API_KEY,'','legacy .env cannot resurrect removed key');assert.equal(old.keys.REALTIME_SPORTS_API_KEY,'rtsp_live.abc+231==');
 await old.save('REALTIME_SPORTS_API_KEY','');const again=await createUserConfig({root:b,dir,env:{}});assert.equal(again.keys.REALTIME_SPORTS_API_KEY,'');
 if(process.platform!=='win32')assert.equal((await fs.stat(path.join(dir,'credentials.json'))).mode&0o777,0o600);
}));
test('runtime credentials override without persisting, and blank templates do not erase saved keys',()=>fixture(async({a,b,dir})=>{
 const store=await createUserConfig({root:a,dir,env:{}});await store.save('ODDS_API_KEY',fixtureKey);
 await fs.writeFile(path.join(b,'.env'),'ODDS_API_KEY=PASTE_YOUR_API_KEY_HERE\n');
 const next=await createUserConfig({root:b,dir,env:{ODDS_API_KEY:'environment_1234567890'}});assert.equal(next.keys.ODDS_API_KEY,'environment_1234567890');
 assert.equal((await createUserConfig({root:b,dir,env:{}})).keys.ODDS_API_KEY,fixtureKey);
}));
test('malformed shared settings are not overwritten; serialized saves retain both providers',()=>fixture(async({a,dir})=>{
 const config=await createUserConfig({root:a,dir,env:{}});await Promise.all([config.save('ODDS_API_KEY',fixtureKey),config.save('REALTIME_SPORTS_API_KEY','realtime_1234567890')]);
 const data=JSON.parse(await fs.readFile(path.join(dir,'credentials.json'),'utf8'));assert.equal(data.ODDS_API_KEY,fixtureKey);assert.equal(data.REALTIME_SPORTS_API_KEY,'realtime_1234567890');
 await fs.writeFile(path.join(dir,'credentials.json'),'{broken');const bad=await createUserConfig({root:a,dir,env:{}});assert.match(bad.warning,/could not be read/);await assert.rejects(bad.save('ODDS_API_KEY',fixtureKey));assert.equal(await fs.readFile(path.join(dir,'credentials.json'),'utf8'),'{broken');
}));
test('configuration paths follow Windows, macOS, Linux and explicit overrides',()=>{
 assert.equal(configDirectory({env:{LOCALAPPDATA:'/profile/local'},platform:'win32',home:'/profile'}),path.join('/profile/local','PogePicks'));
 assert.equal(configDirectory({env:{},platform:'darwin',home:'/profile'}),path.join('/profile','Library','Application Support','PogePicks'));
 assert.equal(configDirectory({env:{XDG_CONFIG_HOME:'/xdg'},platform:'linux',home:'/profile'}),path.join('/xdg','pogepicks'));
 assert.equal(configDirectory({env:{POGEPICKS_CONFIG_DIR:'/private-test'},platform:'linux'}),'/private-test');
});
test('credential overrides cannot write inside the public website directory',()=>fixture(async({a})=>{
 await assert.rejects(createUserConfig({root:a,dir:path.join(a,'public','settings'),env:{}}),/outside public/);
}));
