/** Wait for our exact website version before opening the browser. */
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {VERSION} from '../public/release.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const env=await readFile(path.join(root,'.env'),'utf8').catch(()=>'');
const match=env.match(/^\s*PORT\s*=\s*(\d+)\s*$/m);
const port=Number(process.env.PORT || match?.[1] || '3000');
if(!Number.isInteger(port)||port<1024||port>65535){console.error('Invalid PORT in .env; choose 1024-65535.');process.exit(1);}
const url=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,['server.js'],{cwd:root,env:process.env,stdio:'inherit'});
let exited=false;
server.on('exit',()=>{exited=true;});
console.log(`Starting PogePicks v${VERSION}…`);
let ready=false,occupied=false;
for(let i=0;i<60;i++){
  if(exited)break;
  try {
    const r=await fetch(`${url}/api/status`,{signal:AbortSignal.timeout(350)});
    if(r.ok) {
      const info=await r.json();
      if(info.version===VERSION){ready=true;break;}
      occupied=true;
    }
  } catch {/* server not listening yet */}
  await sleep(150);
}
if(!ready){
  console.error(occupied ? `PORT ${port} is running an older or different server. Close the old PogePicks window, then run this launcher again.` : `Couldn't start PogePicks on port ${port}. Check the server error above.`);
  if(!exited)server.kill();
  process.exitCode=1;
} else {
  console.log(`Website ready: ${url}`);
  console.log('Leave this window open while using PogePicks. Press Ctrl+C to stop the server.');
  const open = process.platform==='win32' ? ['cmd.exe',['/c','start','',url]] : process.platform==='darwin' ? ['open',[url]] : ['xdg-open',[url]];
  const browser=spawn(open[0],open[1],{stdio:'ignore',windowsHide:true});
  browser.on('error',()=>console.log('Open the website URL above manually in your browser.'));
  await new Promise(resolve=>server.on('exit',resolve));
}
