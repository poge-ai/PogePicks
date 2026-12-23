import {teamScoringContext} from '../public/matchup-context.mjs';
import {rankPlayerPicks} from '../public/pick-ranking.mjs';
import {countTeamCode,countLeagueModels} from './count-league-api.mjs';
/** Bounded NBA/NFL research scans using each league's server-verified history. */
import {createHash} from 'node:crypto';
import {GENERATOR_STATS,FOOTBALL_STATS,GENERATOR_MARKETS,roleRecords,modelProfile,evaluateLeagueLine,MODEL_PROFILES,evaluateFootballLine,evaluateNbaLine,lineValue,researchShortlist} from '../public/nba-generator.mjs';
import {marketOffers} from '../public/market-intelligence.mjs';
import {quoteContract} from '../public/markets.mjs';
import {decimalOdds} from '../public/combo.mjs';
import {activeProfile,profileQuotes,ruleTerms,ruleFor,reviewedRule} from '../public/workbench.mjs';
import {scanOutcome} from '../public/generator-outcome.mjs';
import {quoteAge} from '../public/freshness.mjs';
import {resolveBookSelection,sourceForProfile,bookLabel} from '../public/bookmakers.mjs';
import {footballTeam,footballCode} from './football-api.mjs';
import {nbaTeam,teamCode,playerId} from './nba-model.mjs';
const fail=(message,status=400,code='INVALID_GENERATOR_REQUEST')=>{throw Object.assign(Error(message),{status,code});};
import {findUniqueByName} from '../public/player-name.mjs';
const nameKey=(value,league)=>String(value||'').replace(league==='NFL'?/\s+(?:jr\.?|sr\.?|ii|iii|iv)$/i:/$^/,'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const fee=value=>{if(value===null||value===undefined||value==='')return null;if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>30)fail('Use an explicit profit commission from 0 to 30%, or leave it blank.');return value;};
const hash=value=>createHash('sha256').update(value).digest('hex').slice(0,20);
export function generatorRequest(input,{league='NBA'}={}){
 const markets=GENERATOR_MARKETS[league],selectTeam=league==='NFL'?footballTeam:league==='NBA'?nbaTeam:countLeagueModels(league).nbaTeam;
 if(!input||typeof input!=='object'||Array.isArray(input))fail('Expected a generator request.');
 const fields=['mode','eventId','market','books','limit','fallbackCommission','team','playerId','side','line','price','commission','opponent','basis','ranking','refresh','researchStale','players','minOdds','maxOdds','useProfile'];if(Object.keys(input).some(k=>!fields.includes(k)))fail('Unsupported generator field.');
 const ranking=input.ranking??'chance';if(!['chance','value'].includes(ranking))fail('Choose chance or value ranking.');
 const mode=input.mode||'live',limit=input.limit??3;if(!['live','manual','history'].includes(mode)||!Number.isInteger(limit)||limit<1||limit>5)fail('Choose live, manual or unpriced history mode and 1–5 research candidates.');
 if(input.useProfile!==undefined&&typeof input.useProfile!=='boolean')fail('Profile source filtering must be true or false.');
 const players=input.players??[];if(!Array.isArray(players)||players.length>8||new Set(players).size!==players.length)fail('Choose up to eight unique players.');for(const p of players)playerId(p);
 const odds={};for(const k of ['minOdds','maxOdds']){const v=input[k];if(v!==undefined&&v!==null&&(typeof v!=='number'||decimalOdds(v)===null))fail('Use valid American odds for the requested payout range.');odds[k]=v??null;}
 if(odds.minOdds!==null&&odds.maxOdds!==null&&decimalOdds(odds.minOdds)>decimalOdds(odds.maxOdds))fail('Minimum odds must have a payout no higher than maximum odds.');
 if(input.researchStale!==undefined&&typeof input.researchStale!=='boolean')fail('Research-stale must be true or false.');
 if(input.refresh!==undefined&&typeof input.refresh!=='boolean')fail('Refresh must be true or false.');
 if(!Object.hasOwn(markets,input.market)&&!(mode==='live'&&input.market==='all'))fail(`Choose a supported ${league} player market.`);
 if(mode==='live'){if(!/^[a-zA-Z0-9_-]{8,100}$/.test(input.eventId||''))fail(`Choose a verified upcoming ${league} event.`);let books;try{books=resolveBookSelection(input.books||'us').id;}catch{fail('Choose a supported sportsbook selection.');}return {mode,limit,ranking,refresh:input.refresh===true,researchStale:input.researchStale===true,market:input.market,eventId:input.eventId,books,fallbackCommission:fee(input.fallbackCommission),players,...odds,useProfile:input.useProfile!==false};}
 if(players.length||Object.values(odds).some(v=>v!==null)||input.useProfile!==undefined)fail('Player selection, odds ranges and profile source settings apply to live scans only.');
 const team=selectTeam(input.team).code;playerId(input.playerId);if(!['over','under'].includes(input.side)||typeof input.line!=='number'||!Number.isFinite(input.line)||input.line<0||input.line>999||mode==='manual'&&(typeof input.price!=='number'||decimalOdds(input.price)===null)||mode==='history'&&(input.price!==undefined&&input.price!==null||input.commission!==undefined&&input.commission!==null))fail('Enter a valid line, side and American price, or omit prices in unpriced history mode.');
 if(input.basis!=='full_game_including_overtime')fail('This model supports full-game player stats including overtime.');
 const opponent=input.opponent?selectTeam(input.opponent).code:null;if(opponent===team)fail('Choose a different opponent.');return {mode,limit,ranking,market:input.market,team,playerId:input.playerId,side:input.side,line:input.line,price:mode==='history'?null:input.price,commission:fee(input.commission),opponent,basis:input.basis};
}
export function createGeneratorService({league='NBA',nbaApi,getPrices,getSchedule=async options=>(await nbaApi.schedule(options)).data,getSettings=async()=>({profiles:[],rules:[],preferences:{}}),hasOddsKey=()=>false,now=()=>Date.now()}={}){
 const markets=GENERATOR_MARKETS[league],profileConfig=MODEL_PROFILES[league],code=league==='NFL'?footballCode:league==='NBA'?teamCode:value=>countTeamCode(league,value),wire=({NFL:'americanfootball_nfl',NBA:'basketball_nba',MLB:'baseball_mlb',NHL:'icehockey_nhl'})[league],idField=league==='NFL'?'footballApiId':league.toLowerCase()+'ApiId',evaluate=(records,options)=>evaluateLeagueLine(league,records,options);
 let busy=null;const cache=new Map();
 async function scan(input){
  const request=generatorRequest(input,{league}),settings=await getSettings().catch(()=>fail('Research settings could not be read. Open Research Tools to review or recover the stored settings.',503,'GENERATOR_SETTINGS_UNAVAILABLE')),profile=activeProfile(settings),rules=settings.rules||[],preferences=settings.preferences||{};
  const key=JSON.stringify([request,profile,rules,preferences]),saved=cache.get(key);
  if(!request.refresh&&saved&&now()-saved.time<60000&&(request.mode!=='live'||Date.parse(saved.report.event.startsAt)>now()&&saved.report.candidates.every(c=>['recent','aging'].includes(quoteAge(c.quote.updatedAt,now()).status))))return {...structuredClone(saved.report),reused:true};
  if(busy){if(busy.key===key)return structuredClone(await busy.task);fail('A generator scan is already running. Wait for it to finish.',409,'GENERATOR_BUSY');}
  const task=run(request,{profile,rules,preferences});busy={key,task};try{const report=await task;cache.set(key,{time:now(),report});if(cache.size>12)cache.delete(cache.keys().next().value);return structuredClone(report);}finally{if(busy?.task===task)busy=null;}
 }
 async function run(request,{profile,rules,preferences}){
  const generatedAt=new Date(now()).toISOString(),warnings=[],skipped=[],coverage=[],requestedMarkets=request.market==='all'?Object.keys(markets):[request.market];let event,offers,identities,priceCalls=0,sourceDetails=null;
  if(request.mode==='live'){
   if(!hasOddsKey())fail('Connect your Odds API key in Line shopping, or use a manual scenario.',503,'ODDS_KEY_REQUIRED');
   const selectedProfile=request.useProfile?profile:null,selection=sourceForProfile(request.books,selectedProfile);if(selection.notice)warnings.push(selection.notice);if(!request.useProfile)warnings.push('Active profile site restrictions are ignored for this scan at your request. Saved fees and settlement checks still apply.');
   const prices=await getPrices({sport:wire,eventId:request.eventId,market:request.market==='all'?requestedMarkets.join(','):request.market,books:selection.effective.id,refresh:request.refresh});priceCalls=1;event=prices.event;
   const home=code(event?.homeTeam),away=code(event?.awayTeam);let starts=Date.parse(event?.startsAt||'');
   if(event?.id!==request.eventId||!home||!away||home===away||!Number.isFinite(starts)||starts<=now()-86400000)fail(`${league} event is too old or its team identity cannot be verified.`,409,'EVENT_UNAVAILABLE');
   const schedule=await getSchedule({days:14,includeStarted:true});
   const verified=schedule.events.find(g=>code(g.homeTeam)===home&&code(g.awayTeam)===away&&Math.abs(Date.parse(g.startsAt)-starts)<=30*60000);
   if(!verified||/final|cancel|postpon|suspend|abandon/i.test(verified.status||''))fail(`This event could not be matched to the verified ${league} schedule.`,409,'EVENT_UNVERIFIED');
   starts=Date.parse(verified.startsAt);event={...event,startsAt:verified.startsAt,status:verified.status||null};
   if(starts<=now())warnings.push('Game already started. Full-game historical research only: no current score, player progress or remaining-time adjustment. Returned prices are reference observations, not qualified live picks.');
   const returned=prices.outcomes.filter(q=>q.sport===league&&q.eventId===request.eventId&&requestedMarkets.includes(q.market)&&(selection.effective.mode!=='bookmakers'||selection.effective.keys.includes(q.bookmakerKey)));
   const returnedKeys=[...new Set(returned.map(q=>q.bookmakerKey))];sourceDetails={feed:'The Odds API',requested:selection.requested.label,effective:selection.effective.label,requestId:selection.effective.id,returned:returnedKeys.map(key=>({key,label:bookLabel(key)})),missing:(selection.effective.keys||[]).filter(key=>!returnedKeys.includes(key)).map(bookLabel)};
   const researchStarted=starts<=now(),eligibleQuotes=profileQuotes(returned,selectedProfile),fresh=eligibleQuotes.filter(q=>['recent','aging'].includes(quoteAge(q.updatedAt,now()).status)),terms=ruleTerms(request.researchStale||researchStarted?eligibleQuotes:fresh,rules,{strict:preferences.strictRules===true,now:now(),maxAgeDays:preferences.ruleReviewDays||90});
   const priced=marketOffers(terms,{now:now(),freshOnly:!request.researchStale&&!researchStarted});offers=priced.offers;
   for(const market of requestedMarkets){const raw=returned.filter(q=>q.market===market),current=fresh.filter(q=>q.market===market);coverage.push({market,returned:raw.length,fresh:current.length,accepted:priced.allQuotes.filter(q=>q.market===market).length,stale:raw.filter(q=>quoteAge(q.updatedAt,now()).status==='stale').length,unknown:raw.filter(q=>quoteAge(q.updatedAt,now()).status==='unknown').length});}
   if(eligibleQuotes.length>fresh.length)warnings.push(`${eligibleQuotes.length-fresh.length} old or unknown-time quotes ${request.researchStale||researchStarted?'retained for historical research only':'excluded'}. Refreshing a fetch does not change a provider's quote timestamp.`);
   if(fresh.length>terms.length)warnings.push(`${fresh.length-terms.length} fresh quotes excluded by settlement settings.`);
   if(priced.rejected)warnings.push(`${priced.rejected} invalid or conflicting quote records excluded.`);
   if(offers.length){const rosters=await Promise.all([nbaApi.roster(home),nbaApi.roster(away)]);identities=rosters.flatMap((r,i)=>r.data.players.map(p=>({id:p[idField],name:p.name,team:i===0?home:away,opponent:i===0?away:home,home:i===0,rosterStale:!!r.meta.stale})));}
   else{identities=[];warnings.push(`No fresh ${request.market.replace('player_','')} lines were returned for ${selection.effective.label}. Try another site or compare team moneylines/game totals in Line shopping. No other source was substituted.`);}
  }else{
   const roster=await nbaApi.roster(request.team),match=roster.data.players.filter(p=>p[idField]===request.playerId);if(match.length!==1)fail('Choose a current roster player for this manual scenario.',404,'PLAYER_NOT_FOUND');
   event={id:'manual-'+request.playerId,homeTeam:null,awayTeam:null,startsAt:null};identities=[{id:request.playerId,name:match[0].name,team:request.team,opponent:request.opponent,home:null,rosterStale:!!roster.meta.stale}];
   const quote={sport:league,eventId:event.id,market:request.market,participant:match[0].name,side:request.side,point:request.line,price:request.price,bookmakerKey:'manual',bookmaker:request.mode==='history'?'Unpriced line research':'Manual price scenario',settlement:request.market+':provider-default',updatedAt:null};offers=[{key:quoteContract(quote),ranking:[quote],participant:quote.participant,point:quote.point,side:quote.side,noVigConsensus:null}];
   warnings.push(request.mode==='history'?'Unpriced research uses your chosen target and recorded history. No price, betting edge or upcoming participation was verified.':'Manual prices are user assumptions. No offered sportsbook contract or upcoming event was verified.');
  }
  let oddsExcluded=0,playersExcluded=0;
  if(request.mode==='live'){
   const low=decimalOdds(request.minOdds),high=decimalOdds(request.maxOdds);
   offers=offers.flatMap(offer=>{const ranking=offer.ranking.filter(q=>{const d=decimalOdds(q.price);return (low===null||d>=low)&&(high===null||d<=high);});oddsExcluded+=offer.ranking.length-ranking.length;return ranking.length?[{...offer,ranking}]:[];});
   if(request.players.length&&identities?.length){for(const id of request.players)if(identities.filter(p=>p.id===id).length!==1)fail('A selected player is no longer uniquely present on these two rosters. Reload players.',409,'PLAYER_NOT_FOUND');}
  }
  const matched=[];
  for(const offer of offers){const key=nameKey(offer.participant,league),matches=key?identities.filter(p=>nameKey(p.name,league)===key):[];if(!matches.length&&key){const near=findUniqueByName(identities,offer.participant);if(near)matches.push(near);}if(matches.length!==1){skipped.push({selection:offer.participant,reason:'No unique exact-name identity across the two rosters.'});continue;}if(request.mode==='live'&&request.players.length&&!request.players.includes(matches[0].id)){playersExcluded++;continue;}matched.push({offer,player:matches[0]});}
  const players=[...new Map(matched.map(m=>[m.player.id,m.player])).values()].slice(0,8),allowed=new Set(players.map(p=>p.id));
  if(new Set(matched.map(m=>m.player.id)).size>8)warnings.push(`This scan is limited to the first eight matched roster players; it is not a scan of every ${league} market.`);
  const logs=new Map();for(let i=0;i<players.length;i+=2)await Promise.all(players.slice(i,i+2).map(async p=>{try{logs.set(p.id,await nbaApi.playerGames(p.id,p.team));}catch{skipped.push({selection:p.name,reason:'Verified player history unavailable.'});}}));
  const teamContexts=new Map();if(players.length&&typeof nbaApi.teamGames==='function'){
   const codes=[...new Set(players.flatMap(p=>[p.team,p.opponent]).filter(Boolean))].slice(0,2);
   await Promise.all(codes.map(async team=>{try{const value=await nbaApi.teamGames(team);teamContexts.set(team,teamScoringContext(value.data,value.meta,{asOf:generatedAt}));}catch{teamContexts.set(team,{team,available:false,reason:'Team scoring history unavailable; no matchup adjustment was inferred.'});}}));
  }
  const candidates=[];
  const contracts=players.flatMap(p=>matched.filter(m=>m.player.id===p.id&&allowed.has(m.player.id)).sort((a,b)=>(b.offer.providers||0)-(a.offer.providers||0)).slice(0,10));
  if(matched.filter(m=>allowed.has(m.player.id)).length>contracts.length)warnings.push('At most ten exact contracts per matched player are assessed in one scan.');
  for(const {offer,player} of contracts){
   const history=logs.get(player.id);if(!history)continue;
   const stat=markets[offer.market||request.market];
   const modelAsOf=Number.isFinite(Date.parse(event.startsAt))&&Date.parse(event.startsAt)<Date.parse(generatedAt)?event.startsAt:generatedAt;
   const model=evaluate(history.data.gameRecords,{stat,line:offer.point,side:offer.side,asOf:modelAsOf,opponentId:player.opponent?league.toLowerCase()+':'+player.opponent:null,home:player.home});
   const ranking=offer.ranking.map(q=>{const commission=request.mode!=='live'?request.commission:profile&&Object.hasOwn(profile.fees,q.bookmakerKey)?profile.fees[q.bookmakerKey]:request.fallbackCommission;const value=request.mode==='history'?{decimal:null,commission:null,feeKnown:false,breakEven:null,grossBreakEven:null,edge:null,expectedReturn:null,conservativeReturn:null,robustConservativeReturn:null,posteriorSupport:null}:lineValue(model,q.price,commission);return {quote:q,value};}).sort((a,b)=>Number(b.value.feeKnown)-Number(a.value.feeKnown)||(b.value.decimal-1)*(1-(b.value.commission||0)/100)-(a.value.decimal-1)*(1-(a.value.commission||0)/100)||a.quote.bookmakerKey.localeCompare(b.quote.bookmakerKey));
   const best=ranking[0],reasons=[...model.reasons],notes=[];
   if(request.mode==='history')reasons.push('No price supplied. Historical line research cannot qualify as a priced pick.');
   else if(!best.value.feeKnown)reasons.push('Profit commission is unknown. Supply an explicit scenario fee or save known book fees.');
   if(request.mode!=='history'&&(best.value.conservativeReturn===null||best.value.conservativeReturn<=0))reasons.push('The lower model-rate bound does not beat the quoted break-even requirement.');
   if(request.mode!=='history'&&(best.value.robustConservativeReturn===null||best.value.robustConservativeReturn<=0))reasons.push(`The recent ${model.parameters.robustnessWindows.join('/')}-game lower bounds do not both beat the net price.`);
   if(history.meta.stale||history.meta.partial||history.meta.containsRetainedHistory||history.meta.rosterStale||player.rosterStale)reasons.push('History or roster is stale, partial or contains retained observations.');
   const scoped=roleRecords(league,stat,history.data.gameRecords),statCoverage=scoped.length?scoped.filter(r=>Number.isInteger(r.stats?.[stat])).length/scoped.length:0;
   if(statCoverage<.8)reasons.push('The selected statistic is missing from more than 20% of loaded game records.');
   const rule=ruleFor(best.quote,rules),current=reviewedRule(rule,{now:now(),maxAgeDays:preferences.ruleReviewDays||90});
   if(request.mode==='live'){
    if(rule&&(rule.period!=='full_game'||rule.overtime!=='included'||Number.isInteger(offer.point)&&rule.push!=='refund'))reasons.push('Recorded settlement terms do not match full-game stats including overtime with push refunds.');
    if(preferences.strictRules&&!current)reasons.push('Strict mode requires a current reviewed settlement policy.');
    if(!current)notes.push('Full-game including overtime assumed; sportsbook policy has not been verified here.');
    if(Date.parse(event.startsAt)<=now())reasons.push('Game started: full-game historical estimate only; no live adjustment or current-price qualification.');
    else if(!['recent','aging'].includes(quoteAge(best.quote.updatedAt,now()).status))reasons.push('Quote expired during this scan.');
   }
   candidates.push({id:'pick-'+hash(offer.key),eventId:event.id,player,stat,line:offer.point,side:offer.side,teamContext:{own:teamContexts.get(player.team)||null,opponent:teamContexts.get(player.opponent)||null},historyCoverage:history.data.sourceSelection||null,quote:{...best.quote,startsAt:event.startsAt},dataReady:model.evidenceReady&&statCoverage>=.8&&!history.meta.stale&&!history.meta.partial&&!history.meta.containsRetainedHistory&&!history.meta.rosterStale&&!player.rosterStale,value:best.value,offers:ranking,noVigProbability:offer.noVigConsensus,statCoverage,model,eligible:reasons.length===0,reasons,notes,source:history.meta.source,sourceFetchedAt:history.meta.fetchedAt,manual:request.mode!=='live'});
  }
  const shortlist=researchShortlist(candidates,request.limit,request.ranking),leaders=rankPlayerPicks(candidates,{mode:'chance',limit:request.limit,allow:c=>c.dataReady&&(c.manual||Date.parse(event.startsAt)<=now()||['recent','aging'].includes(quoteAge(c.quote.updatedAt,now()).status))}).map(c=>({...c,researchOnly:true}));
  for(const [index,c] of shortlist.entries())c.assessment={rank:index+1,criterion:`${request.ranking==='chance'?'Best supported win chance':'Best net value'} using the weaker ${c.model.parameters.robustnessWindows.join('/')}-game component bound; one qualified selection per player.`,robustReturn:c.value.robustConservativeReturn,posteriorSupport:c.value.posteriorSupport,validation:c.model.validation.recent};
  const groups=[['history','History / coverage',/games|appearance|history|roster|statistic|conflicting|role|minutes/i,'Refresh player history and review sample size, latest game and role.'],['fees','Unknown fees',/commission is unknown/i,'Enter your actual fee or an explicit fee scenario in scan settings.'],['price','Price / uncertainty',/bound|break-even|net price/i,'The offered price does not clear the stated uncertainty checks.'],['terms','Settlement review',/settlement|strict mode/i,'Review the book’s full-game and overtime terms in Research tools.'],['validation','Replay / recent form',/replay|probability errors|estimates differ/i,'Historical testing or recent form does not support this line.'],['freshness','Expired prices',/quote expired|event started|game started/i,'Saved historical research stays available; started games have no live price qualification.']];
  const diagnostics={filters:{oddsExcluded,playersExcluded},markets:coverage,assessed:candidates.length,qualified:shortlist.length,unmatched:skipped.filter(s=>/identity/i.test(s.reason)).length,historyUnavailable:skipped.filter(s=>/history unavailable/i.test(s.reason)).length,causes:groups.map(([key,label,pattern,action])=>({key,label,action,lines:candidates.filter(c=>c.reasons.some(r=>pattern.test(r))).length})).filter(g=>g.lines),note:candidates.length?'Every assessed line remains available for inspection, including lines that need review.':'No verified line could be assessed. Check source coverage and the roster/history messages.'};
  const report={league,researchOnly:request.mode==='live'&&Date.parse(event.startsAt)<=now(),model:profileConfig.model,modelVersions:[...new Set(candidates.map(c=>c.model.model))],calibrated:false,generatedAt,modelAsOf:Number.isFinite(Date.parse(event.startsAt))&&Date.parse(event.startsAt)<Date.parse(generatedAt)?event.startsAt:generatedAt,mode:request.mode,ranking:request.ranking,event,market:request.market,selection:request.mode==='live'?{players:request.players,minOdds:request.minOdds,maxOdds:request.maxOdds,useProfile:request.useProfile}:null,sourceDetails,profile:profile?.name||null,shortlist,leaders,candidates,skipped,warnings,diagnostics,
   budget:{marketsRequested:requestedMarkets.length,oddsRequests:priceCalls,matchedPlayers:players.length,maxPlayers:8,maxContracts:80,teamHistoryResources:teamContexts.size,maxTeamHistoryResources:2,counting:'Price-request upper bound; server caches can reuse prices. Stats providers have separate request limits.'},
   limitations:['Experimental research ranking, not a validated profitable strategy.','Retrospective fixed-line tests do not use historical sportsbook prices.','Screening multiple lines can overstate apparent value.','Availability, starting role and next-game opportunity remain unverified.']};report.outcome=scanOutcome(report);return report;
 }
 return {scan};
}
