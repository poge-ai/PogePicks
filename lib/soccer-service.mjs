/** Bounded soccer research and explicitly requested, exact-event FT prices. */
import {rankSoccerPicks,orderResearch,soccerPickScores} from '../public/pick-ranking.mjs';
import {createHash} from 'node:crypto';
import {soccerResearch,soccerLeague} from '../public/soccer-model.mjs';
import {resolveBookSelection,sourceForProfile} from '../public/bookmakers.mjs';
import {activeProfile} from '../public/workbench.mjs';
import {normalizeMarketPayload} from '../public/markets.mjs';
import {quoteAge} from '../public/freshness.mjs';
import {decimalOdds} from '../public/combo.mjs';
import {soccerName} from './soccer-archives.mjs';
import {bad} from './nba-model.mjs';
import {soccerResearchable} from '../public/soccer-fixtures.mjs';
const name=soccerName;
export function createSoccerService({api,providerFetch,hasOddsKey=()=>false,checkOdds=async()=>({verified:true}),getSettings=async()=>({profiles:[]}),now=()=>Date.now()}={}){
 const offers=new Map();let busy=false;
 async function fixture(league,eventId,refresh=false,includeInProgress=false){const schedule=await api.schedule(league,{refresh,includeInProgress});const event=soccerResearchable(schedule.data.matches,{includeInProgress,now:now()}).find(g=>g.id===eventId);if(!event)bad('Choose a verified upcoming fixture, or enable in-progress research for a game still being played.',409,'EVENT_UNAVAILABLE');return {event,schedule};}
 async function settings(){try{return await getSettings();}catch{bad('Research settings could not be read.',503,'GENERATOR_SETTINGS_UNAVAILABLE');}}
 return {league:'SOCCER',async scan(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['league','eventId','eventIds','period','line','side','price','commission','offerId','ranking','refresh','historyScope','includeInProgress'].includes(k)))bad('Unsupported soccer research request.');
  if(input.refresh!==undefined&&typeof input.refresh!=='boolean')bad('Refresh must be true or false.');
  if(input.includeInProgress!==undefined&&typeof input.includeInProgress!=='boolean')bad('Include-in-progress must be true or false.');
  if(input.ranking!==undefined&&!['chance','value'].includes(input.ranking))bad('Choose chance or value ranking.');
  try{soccerLeague(input.league);}catch{bad('Choose a supported soccer competition.');}
  const historyScope=input.historyScope??(input.league==='uefa.champions'?'club-form':'competition');
  if(!['competition','club-form'].includes(historyScope)||historyScope==='club-form'&&input.league!=='uefa.champions')bad('Choose competition history, or verified domestic club form for Champions League.');
  if(input.price!==undefined&&input.price!==null&&(typeof input.price!=='number'||decimalOdds(input.price)===null)||input.commission!==undefined&&input.commission!==null&&(typeof input.commission!=='number'||!Number.isFinite(input.commission)||input.commission<0||input.commission>30))bad('Use valid American odds and a profit commission from 0–30%.');
  if(input.period!==undefined&&!['FT','HT'].includes(input.period)||input.line!==undefined&&input.period===undefined||input.side!==undefined&&!['over','under'].includes(input.side)||input.offerId!==undefined&&(typeof input.offerId!=='string'||!/^[a-f0-9]{24}$/.test(input.offerId)))bad('Choose a valid period, side and offer.');
  const ids=input.eventIds??[input.eventId];if(!Array.isArray(ids)||!ids.length||ids.length>6||new Set(ids).size!==ids.length||ids.some(id=>!/^espn:game:\d{1,20}$/.test(id||'')))bad('Choose 1–6 unique soccer fixtures.');
  if(input.offerId&&ids.length!==1||input.offerId&&(input.price!==undefined&&input.price!==null))bad('A feed offer belongs to one fixture and cannot be combined with a manual price.');
  const markets=input.period?[[input.period,input.line??(input.period==='HT'?1.5:2.5)]]:[['FT',2.5],['HT',1.5],['HT',.5]];
  if(markets.some(([period,line])=>!['FT','HT'].includes(period)||typeof line!=='number'||!Number.isFinite(line)||line<0||line>10||Math.round(line*2)!==line*2)||input.side&&!['over','under'].includes(input.side))bad('Choose FT/HT, Over/Under and a whole/half-goal line from 0–10.');
  if(busy)bad('A soccer scan is already running. Wait for it to finish.',409,'GENERATOR_BUSY');busy=true;
  try{const state=await settings(),results=[],failures=[];for(const eventId of ids){try{const {event,schedule}=await fixture(input.league,eventId,input.refresh===true,input.includeInProgress===true),[home,away]=await Promise.all([(historyScope==='club-form'&&api.researchHistory?api.researchHistory:api.teamGames)(input.league,event.home.id,{refresh:input.refresh===true}),(historyScope==='club-form'&&api.researchHistory?api.researchHistory:api.teamGames)(input.league,event.away.id,{refresh:input.refresh===true})]);
    const generatedAt=new Date(now()).toISOString(),researchOnly=event.status==='in_progress',modelAsOf=researchOnly?new Date(Date.parse(event.startsAt)-1).toISOString():generatedAt;
    for(const [period,line] of markets)for(const side of input.side?[input.side]:['over','under']){
     let price=input.price??null,commission=input.commission??null,quote=null;
     if(input.offerId){quote=offers.get(input.offerId);if(!quote||quote.eventId!==eventId||quote.league!==input.league||quote.period!==period||quote.line!==line||quote.side!==side)bad('This offer does not match the selected fixture and exact contract. Refresh prices.',409,'OFFER_UNAVAILABLE');price=quote.price;const profile=activeProfile(state);if(profile?.books?.length&&!profile.books.includes(quote.bookmakerKey))bad('This offer is excluded by the active profile.',409,'SOURCE_PROFILE_CONFLICT');if(profile?.fees&&Object.hasOwn(profile.fees,quote.bookmakerKey))commission=profile.fees[quote.bookmakerKey];}
     let report;try{report=soccerResearch({event,homeGames:home.data.games,awayGames:away.data.games,historyScope,domesticLeagues:{home:home.data.domesticLeague||null,away:away.data.domesticLeague||null},period,line,side,price,commission,asOf:modelAsOf,stale:home.meta.stale||away.meta.stale,partial:home.meta.partial||away.meta.partial||schedule.meta.partial});}catch(error){bad(error.message);}
     report.source={home:{...home.meta,coverage:home.data.coverage||null,sourceDetails:home.data.sourceDetails||[],integrity:home.data.integrity||null,historySources:home.data.historySources||[],historyNote:home.data.historyNote||null},away:{...away.meta,coverage:away.data.coverage||null,sourceDetails:away.data.sourceDetails||[],integrity:away.data.integrity||null,historySources:away.data.historySources||[],historyNote:away.data.historyNote||null},fixtures:schedule.meta};report.quote=quote?{...quote}:null;
     if(quote){report.price.kind='matched feed quote';if(!['recent','aging'].includes(quoteAge(quote.updatedAt,now()).status)||Date.parse(quote.startsAt)<=now()||quote.startsAt!==event.startsAt){report.eligible=false;report.reasons.push('The quote expired, its event started or fixture details changed. Refresh prices.');}if(state.preferences?.strictRules){report.eligible=false;report.reasons.push('Strict settlement mode: soccer terms have not been reviewed in the rule library.');}}
     report.generatedAt=generatedAt;report.modelAsOf=modelAsOf;report.researchOnly=researchOnly;
     if(researchOnly){report.eligible=false;report.reasons.push('In-progress game: full-game historical research only. Current score, elapsed time and remaining time are not used.');}
     if(report.eligible&&!quote)report.price.kind='manual scenario candidate';
     report.id=createHash('sha256').update(JSON.stringify([eventId,period,line,side,historyScope])).digest('hex').slice(0,20);results.push(report);
    }
   }catch(error){if(error.code&&error.code!=='SOURCE_UNAVAILABLE')throw error;failures.push({eventId,message:'History could not be loaded; no estimate was invented.'});}}
   const mode=input.ranking??'chance',ordered=orderResearch(results,{mode,scores:soccerPickScores});ordered.sort((a,b)=>Number(b.eligible)-Number(a.eligible)||Number(b.evidenceReady)-Number(a.evidenceReady));const current=r=>Date.parse(r.event.startsAt)>now()&&(!r.quote||r.quote.startsAt===r.event.startsAt&&['recent','aging'].includes(quoteAge(r.quote.updatedAt,now()).status)),shortlist=rankSoccerPicks(results,{mode,allow:r=>r.eligible&&current(r)}),leaders=rankSoccerPicks(results,{mode:'chance',signals:true,allow:r=>r.evidenceReady&&current(r)});return {league:'SOCCER',calibrated:false,generatedAt:new Date(now()).toISOString(),ranking:mode,reports:ordered,shortlist,leaders,failures,budget:{fixtures:ids.length,maxFixtures:6,priceRequests:0},limitations:['Historical signal alignment is not forecast calibration.','Half-time scores must be actually recorded; provider xG is not available.','FT uses regulation plus stoppage, excluding extra time and shootouts.']};
  }finally{busy=false;}
 },async prices({league,eventId,books='us',refresh=false,includeInProgress=false}){
  if(typeof refresh!=='boolean'||typeof includeInProgress!=='boolean')bad('Refresh and include-in-progress must be true or false.');
  let l;try{l=soccerLeague(league);}catch{bad('Choose a supported soccer competition.');}if(!/^espn:game:\d{1,20}$/.test(eventId||''))bad('Choose a soccer fixture.');if(!hasOddsKey())bad('Connect your Odds API key in Line shopping.',503,'ODDS_KEY_REQUIRED');
  const profile=activeProfile(await settings());let selected;try{selected=sourceForProfile(books,profile);}catch(error){if(error.code)throw error;bad('Choose supported price sources.');}
  const {event}=await fixture(league,eventId,refresh,includeInProgress),health=await checkOdds();if(!health.verified)bad('The Odds API connection could not be verified.',503,'ODDS_KEY_REQUIRED');
  const list=await providerFetch(`/v4/sports/${l.odds}/events`,'soccer-events-'+league,75000,refresh),matches=(Array.isArray(list.data)?list.data:[]).filter(g=>name(g.home_team)===name(event.home.name)&&name(g.away_team)===name(event.away.name)&&Math.abs(Date.parse(g.commence_time)-Date.parse(event.startsAt))<=30*60000);
  if(matches.length!==1)return {event,offers:[],message:'No unique price-feed event matched both teams and kickoff. No alternate game was substituted.'};
  const source=selected.effective,q=new URLSearchParams({markets:'totals',oddsFormat:'american',dateFormat:'iso'});q.set(source.mode==='regions'?'regions':'bookmakers',source.value);
  const value=await providerFetch(`/v4/sports/${l.odds}/events/${encodeURIComponent(matches[0].id)}/odds?${q}`,'soccer-prices-'+league+'-'+matches[0].id+'-'+source.id,45000,refresh),normalized=normalizeMarketPayload(value.data,{sport:'SOCCER',sportKey:l.odds,eventId:matches[0].id,market:'totals'}),rows=[];
  if(name(normalized.event.homeTeam)!==name(event.home.name)||name(normalized.event.awayTeam)!==name(event.away.name)||Math.abs(Date.parse(normalized.event.startsAt)-Date.parse(event.startsAt))>30*60000)bad('The price response no longer matches this fixture.',409,'EVENT_UNAVAILABLE');
  for(const quote of normalized.outcomes){if(source.mode==='bookmakers'&&!source.keys.includes(quote.bookmakerKey)||profile?.books?.length&&!profile.books.includes(quote.bookmakerKey)||!['recent','aging'].includes(quoteAge(quote.updatedAt,now()).status)||quote.point>10||quote.point<0||Math.round(quote.point*2)!==quote.point*2)continue;const row={league,eventId,period:'FT',line:quote.point,side:quote.side,price:quote.price,bookmaker:quote.bookmaker,bookmakerKey:quote.bookmakerKey,updatedAt:quote.updatedAt,startsAt:event.startsAt},offerId=createHash('sha256').update(JSON.stringify(row)).digest('hex').slice(0,24);offers.set(offerId,row);rows.push({...row,offerId});}
  while(offers.size>300)offers.delete(offers.keys().next().value);return {event,offers:rows,researchOnly:event.status==='in_progress',refreshed:refresh,source:selected.effective.label,notice:selected.notice,feed:'The Odds API',message:rows.length?(event.status==='in_progress'?'Posted full-time lines observed during play. Historical estimates do not adjust for the score or remaining time. Provider quote times remain unchanged.':'Full-time totals only. Standard 90-minute settlement is assumed; verify the site’s rules.'):'No fresh full-time totals for these sites. Half-time prices are not inferred.'};
 }};
}
