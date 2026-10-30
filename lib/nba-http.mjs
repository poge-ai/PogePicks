/** Versioned HTTP contract; only declared routes and bounded parameters reach providers. */
import {NBA_API_VERSION,bad} from './nba-model.mjs';
import {nbaOpenApi} from './nba-openapi.mjs';
export const nbaError=(code,message)=>({api:'PogePicks Sports API',apiVersion:NBA_API_VERSION,league:'NBA',error:{code,message}});
export async function routeNbaApi(url,api,{league='NBA',base='/api/v1/nba',openApi=nbaOpenApi,defaultStat='points'}={}){
 const path=url.pathname.slice(base.length)||'/',p=url.searchParams;
 try{
  const allowed=path==='/schedule'?['days','refresh']:path==='/head-to-head'?['team','opponent','seasons','line','refresh']:/^\/teams\/[^/]+\/roster$/.test(path)?['refresh']:/^\/teams\/[^/]+\/games$/.test(path)?['seasons','refresh']:/^\/players\/[^/]+\/form$/.test(path)?['team','stat','line','window','opponent','location','refresh']:/^\/players\/[^/]+\/games$/.test(path)?['team','refresh']:[];
  for(const name of p.keys()){if(!allowed.includes(name))bad('Unsupported '+league+' query parameter: '+name);if(p.getAll(name).length!==1)bad('Duplicate '+league+' query parameter: '+name);}
  if(p.has('refresh')&&!['0','1'].includes(p.get('refresh')))bad('Use refresh=0 or refresh=1.');
  const refresh=p.get('refresh')==='1';let body;
  if(path==='/')body={api:'PogePicks Sports API',apiVersion:NBA_API_VERSION,league,data:{routes:['/status','/teams','/teams/CHI/roster','/teams/CHI/games?seasons=2','/players/espn:123456/games?team=CHI','/players/espn:123456/form?team=CHI&stat=points&line=25.5','/schedule?days=7','/head-to-head?team=CHI&opponent=BOS&seasons=2']},meta:{source:'Local API discovery'}};
  else if(path==='/status')body=api.status();
  else if(path==='/teams')body=api.teams();
  else if(path==='/openapi.json')body=openApi();
  else if(path==='/schedule')body=await api.schedule({days:p.get('days')??7,refresh});
  else if(path==='/head-to-head')body=await api.headToHead(p.get('team'),p.get('opponent'),{seasons:p.get('seasons')??2,line:p.get('line'),refresh});
  else {
   const team=/^\/teams\/([^/]+)\/(roster|games)$/.exec(path),player=/^\/players\/(espn:\d{1,20})\/(games|form)$/.exec(path);
   if(team)body=team[2]==='roster'?await api.roster(team[1],{refresh}):await api.teamGames(team[1],{seasons:p.get('seasons')??2,refresh});
   else if(player)body=player[2]==='games'?await api.playerGames(player[1],p.get('team'),{refresh}):await api.form(player[1],p.get('team'),{stat:p.get('stat')??defaultStat,window:p.get('window')??10,line:p.get('line'),opponent:p.get('opponent'),location:p.get('location')??'all',refresh});
   else bad(`Unknown ${league} API route.`,404,'NOT_FOUND');
  }
  if(path==='/'){body.data.routes.push('/openapi.json');if(league!=='NBA')body.data.routes=body.data.routes.map(s=>s.replace('BOS',league==='NFL'?'GB':league==='MLB'?'CHW':'BOS').replace('stat=points','stat='+defaultStat).replaceAll('CHI',league==='MLB'?'CHC':'CHI'));}
  return {status:200,body};
 }catch(error){const known=['INVALID_REQUEST','PLAYER_NOT_FOUND','IDENTITY_MISMATCH','INVALID_SOURCE_DATA','SOURCE_UNAVAILABLE','BUSY','NOT_FOUND'].includes(error.code);return {status:known?error.status||502:502,body:{...nbaError(known?error.code:'SOURCE_UNAVAILABLE',known?error.message:`${league} data could not be loaded. No simulated records were substituted.`),league}};}
}
