import {matchResultResearch,soccerTargetResearch,manualTargetValue} from '../public/soccer-markets.mjs';
import {soccerLeague} from '../public/soccer-model.mjs';
import {bad} from './nba-model.mjs';
/** One requested match/target at a time. Source history is always loaded server-side. */
export function createSoccerMarketService({api,now=()=>Date.now()}={}){let busy=false;return {async scan(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['league','eventId','market','teamId','playerId','stat','line','side','price','commission'].includes(k)))bad('Unsupported soccer market request.');
 try{soccerLeague(input.league);}catch{bad('Choose a supported competition.');}if(!/^espn:game:\d{1,20}$/.test(input.eventId||'')||!['result','team-shots','player'].includes(input.market))bad('Choose one match and a supported soccer market.');
 if(input.market==='result'&&['teamId','playerId','stat','line','side','price','commission'].some(k=>input[k]!==undefined)||input.market==='team-shots'&&input.playerId!==undefined)bad('These fields do not belong to the selected market.');
 if(input.market!=='result'&&(!/^espn:team:\d{1,20}$/.test(input.teamId||'')||!['shots','shotsOnTarget',...(input.market==='player'?['goals','assists']:[])].includes(input.stat)||typeof input.line!=='number'||!Number.isFinite(input.line)||input.line<0||input.line>40||input.line*2!==Math.round(input.line*2)||!['over','under'].includes(input.side)))bad('Choose a team, statistic, whole/half target and side.');
 if(input.market==='player'&&!/^espn:athlete:\d{1,20}$/.test(input.playerId||''))bad('Choose a player from the loaded roster.');
 try{manualTargetValue({probability:null},input.price??null,input.commission??null);}catch(error){bad(error.message);}
 if(busy)bad('A soccer market scan is already running.',409,'GENERATOR_BUSY');busy=true;
 try{const schedule=await api.schedule(input.league),event=schedule.data.matches.find(m=>m.id===input.eventId&&Date.parse(m.startsAt)>now());if(!event)bad('Choose a verified future soccer fixture.',409,'EVENT_UNAVAILABLE');let report,sources=[];
 if(input.market==='result'){const [home,away]=await Promise.all([api.teamGames(input.league,event.home.id),api.teamGames(input.league,event.away.id)]);report=matchResultResearch({event,homeGames:home.data.games,awayGames:away.data.games,asOf:new Date(now()).toISOString(),stale:home.meta.stale||away.meta.stale,partial:home.meta.partial||away.meta.partial||schedule.meta.partial});sources=[home.meta,away.meta];}
 else {if(![event.home.id,event.away.id].includes(input.teamId))bad('Choose a team in this fixture.');let records,partial=false;
 if(input.market==='player'){const data=await api.playerGames(input.league,input.teamId,input.playerId);records=data.data.games;partial=data.data.partial||data.meta.partial||data.meta.stale;report={player:data.data.player,sourceCoverage:{fixturesChecked:data.data.fixturesChecked,failedFixtures:data.data.failedFixtures,limitations:data.data.limitations}};sources=[data.meta];}
 else{const data=await api.teamGames(input.league,input.teamId);records=data.data.games.filter(g=>g.status==='final'&&g.league===input.league&&Date.parse(g.startsAt)<now()).slice(0,20).map(g=>({id:g.id,date:g.date||g.startsAt.slice(0,10),stats:g.teamStats?.[g.home.id===input.teamId?'home':'away']||{},source:g.statsSource||g.source||data.meta.source}));partial=data.meta.partial||data.meta.stale;sources=[data.meta];}
 report={...soccerTargetResearch(records,{...input,event,asOf:new Date(now()).toISOString(),player:input.market==='player'}),...report,teamId:input.teamId};if(partial||schedule.meta.partial){report.evidenceReady=false;report.reasons.push('Source coverage is partial or offline.');}report.price=manualTargetValue(report,input.price??null,input.commission??null);}
 return {...report,sources,budget:{fixtures:1,maxPlayerBoxScores:input.market==='player'?12:0,priceRequests:0},calibrated:false};
 }finally{busy=false;}
 }};}
