/** Local by default; opt-in password access behind an HTTPS hosting proxy. */
import {createHash,timingSafeEqual} from 'node:crypto';
const digest=value=>createHash('sha256').update(value).digest();
export function createSiteAccess({env=process.env,port=3000,now=()=>Date.now()}={}){
 const mode=env.POGEPICKS_HOSTED??'0';
 if(!['0','1','false','true'].includes(mode))throw Error('POGEPICKS_HOSTED must be 0 or 1.');
 const hosted=['1','true'].includes(mode);
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT must be an integer from 1 to 65535.');
 let origin=null,usernameHash=null,passwordHash=null;
 if(hosted){
  const username=env.POGEPICKS_USERNAME||'owner',password=env.POGEPICKS_PASSWORD;
  if(!/^[A-Za-z0-9._-]{1,80}$/.test(username))throw Error('POGEPICKS_USERNAME must contain 1–80 letters, numbers, dots, underscores or hyphens.');
  if(typeof password!=='string'||password.length<20||password.length>512||password!==password.trim()||/[\x00-\x1f\x7f]/.test(password))throw Error('Set POGEPICKS_PASSWORD to a unique password of 20–512 characters without surrounding spaces or control characters.');
  try{const url=new URL(env.POGEPICKS_PUBLIC_ORIGIN||env.RENDER_EXTERNAL_URL);if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error();origin=url.origin;}catch{throw Error('Set POGEPICKS_PUBLIC_ORIGIN to the exact HTTPS site origin, or use Render’s RENDER_EXTERNAL_URL.');}
  if(!env.POGEPICKS_CONFIG_DIR||!env.POGEPICKS_HISTORY_DIR)throw Error('Hosted mode requires POGEPICKS_CONFIG_DIR and POGEPICKS_HISTORY_DIR on private persistent storage.');
  usernameHash=digest(username);passwordHash=digest(password);
 }
 const failures=new Map(),windowMs=60000,maxFailures=20;
 function hostAllowed(host){
  if(typeof host!=='string'||!host||/[\s\/@?#\\]/.test(host))return false;
  try{const url=new URL('http://'+host);return hosted?url.host===new URL(origin).host:['localhost','127.0.0.1'].includes(url.hostname)&&url.port===(port===80?'':String(port));}catch{return false;}
 }
 function originAllowed(value){
  if(value===undefined)return true; // Authenticated CLI clients need not send Origin.
  if(typeof value!=='string')return false;
  try{const url=new URL(value);if(url.origin!==value)return false;return hosted?value===origin:url.protocol==='http:'&&hostAllowed(url.host);}catch{return false;}
 }
 /**
  * Browsers label where every request came from. The Origin checks above only cover writes, so without this a page on any
  * other site could fire blind GETs at this server (an <img>, script or no-cors fetch, even a redirect) and spend provider
  * quota or reuse the owner's cached sign-in. API routes and subresources must come from this site itself; ordinary page
  * navigation (a link or bookmark) still works. Clients that send no fetch metadata (CLI tools, older browsers) are unaffected.
  */
 function crossSiteBlocked(headers,rawUrl){
  const site=headers?.['sec-fetch-site'];
  if(typeof site!=='string'||['same-origin','none'].includes(site))return false;
  let pathname;try{pathname=new URL(rawUrl,'http://localhost').pathname;}catch{return false;}
  return headers['sec-fetch-mode']!=='navigate'||pathname.startsWith('/api/');
 }
 function authorize(req){
  if(!hosted)return null;
  // Use the socket peer; arbitrary forwarded-IP headers cannot bypass the bound.
  const peer=req.socket?.remoteAddress||'unknown',time=now(),old=failures.get(peer);
  if(old&&time>=old.time&&time-old.time<windowMs&&old.count>=maxFailures)return {status:429,headers:{'Retry-After':String(Math.max(1,Math.ceil((windowMs-(time-old.time))/1000)))},message:'Too many sign-in attempts. Wait one minute and try again.'};
  const header=req.headers.authorization;let username='',password='';
  if(typeof header==='string'&&header.length<=4096&&/^Basic [A-Za-z0-9+/]+={0,2}$/i.test(header)){
   const decoded=Buffer.from(header.slice(6),'base64').toString('utf8'),colon=decoded.indexOf(':');
   if(colon>=0){username=decoded.slice(0,colon);password=decoded.slice(colon+1);}
  }
  const userMatches=timingSafeEqual(digest(username),usernameHash),passwordMatches=timingSafeEqual(digest(password),passwordHash);
  if(userMatches&&passwordMatches){failures.delete(peer);return null;}
  // An initial browser challenge is normal and must not consume the retry budget.
  if(header){const record=old&&time>=old.time&&time-old.time<windowMs?old:{time,count:0};record.count++;failures.set(peer,record);if(failures.size>256)failures.delete(failures.keys().next().value);}
  return {status:401,headers:{'WWW-Authenticate':'Basic realm="PogePicks", charset="UTF-8"'},message:'Sign in with the private website username and password.'};
 }
 return {hosted,origin,bindAddress:hosted?'0.0.0.0':'127.0.0.1',hostAllowed,originAllowed,crossSiteBlocked,authorize};
}
