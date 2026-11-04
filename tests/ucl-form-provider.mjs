/** Synthetic provider records for regression tests only. No application fallback data. */
const league='uefa.champions';
const home={id:'11420',displayName:'RB Leipzig'},away={id:'382',displayName:'Manchester City'},germanOpponent={id:'124',displayName:'Dortmund'},englishOpponent={id:'364',displayName:'Liverpool'};
export function createClubFormProvider({now=Date.now(),missingHT=false,wrongId=false,ambiguous=false}={}){
 const calls=[];
 function event(id,key,season,days,first,second,future=false){return {id:String(id),date:new Date(now+(future?1:-days)*86400000).toISOString(),league:{slug:key},uid:`s:600~l:${key===league?2:key==='eng.1'?23:10}~e:${id}`,season:{year:season},status:{period:2,type:{state:future?'pre':'post',completed:!future,name:future?'STATUS_SCHEDULED':'STATUS_FINAL'}},competitions:[{competitors:[first,second].map((team,i)=>({homeAway:i?'away':'home',team,...future?{}:{score:i?'0':'2',...missingHT?{}:{linescores:[{period:1,value:i?0:1},{period:2,value:i?0:1}]},statistics:[{name:'totalShots',value:10},{name:'shotsOnTarget',value:4}]}}))}]};}
 const fetchImpl=async input=>{
  const u=new URL(input);calls.push(u.pathname+u.search);
  if(u.hostname!=='site.api.espn.com')return new Response('Optional archive unavailable',{status:503});
  const key=u.pathname.match(/\/soccer\/([^/]+)\//)?.[1];
  if(u.pathname.endsWith('/teams')){
   const clubs=key===league?[home,away]:key==='ger.1'?[wrongId?{...home,id:'999'}:home,germanOpponent]:key==='eng.1'?[away,englishOpponent,...ambiguous?[home]:[]]:null;
   return clubs?Response.json({sports:[{leagues:[{id:key===league?'2':key==='eng.1'?'23':'10',teams:clubs.map(team=>({team}))}]}]}):new Response('Directory unavailable',{status:503});
  }
  if(u.pathname.endsWith('/scoreboard')){const next=event(9000101,league,2026,0,home,away,true);return Response.json({events:u.searchParams.get('dates')===next.date.slice(0,10).replaceAll('-','')?[next]:[]});}
  const match=u.pathname.match(/\/teams\/(\d+)\/schedule$/);
  if(match){
   const season=Number(u.searchParams.get('season')),selected=match[1],previous=season===2025;
   if(key===league)return Response.json({team:{id:selected},season:{year:season},events:previous?[]:[7,14,21].map((days,i)=>event(9100000+i,key,season,days,i%2?away:home,i%2?home:away))});
   const own=key==='ger.1'?home:away,other=key==='ger.1'?germanOpponent:englishOpponent;
   return Response.json({team:{id:selected},season:{year:season},events:[...Array.from({length:previous?24:30},(_,i)=>event((key==='ger.1'?8100000:8200000)+(previous?100:0)+i,key,season,(previous?400:2)+i*3,i%2?other:own,i%2?own:other)),event(9999999,key,season,0,own,other,true)]});
  }
  return new Response('No recorded summary',{status:404});
 };
 return {fetchImpl,calls};
}
