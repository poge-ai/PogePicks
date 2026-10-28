/** Price arithmetic only. Never treats historical hit rates as win probabilities. */
import {PROP_MARKETS} from './analytics.mjs';
export const COMBO_KEY='pogepicks_nba_combo_v1';
export const MAX_LEGS=10;
export const COMBO_MARKETS={...PROP_MARKETS.NBA,team_points:'Team points',totals:'Game total',h2h:'Moneyline',spreads:'Spread'};
const clean=value=>String(value??'').trim().replace(/\s+/g,' ');
const norm=value=>clean(value).toLocaleLowerCase('en-US');
const numberPrice=value=>typeof value==='string'?Number(value.trim().replace('−','-')):value;
export function decimalOdds(price){
  if(!['number','string'].includes(typeof price)||clean(price)==='')return null;
  if(typeof price==='string'&&!/^[+\-−]?\d+(?:\.\d+)?$/.test(price.trim()))return null;
  const n=numberPrice(price);
  if(!Number.isFinite(n)||Math.abs(n)<100||Math.abs(n)>100000)return null;
  return n>0?1+n/100:1+100/Math.abs(n);
}
export function americanOdds(decimal){return !Number.isFinite(decimal)||decimal<=1?null:decimal>=2?(decimal-1)*100:-100/(decimal-1);}
export function normalizeLeg(value){
  if(value?.sport!=='NBA')throw Error('The combo builder currently supports NBA plays.');
  const participant=clean(value.participant),eventLabel=clean(value.eventLabel);
  if(!participant||participant.length>120)throw Error('Enter a player, team or matchup (up to 120 characters).');
  if(!Object.hasOwn(COMBO_MARKETS,value.market))throw Error('Choose a supported NBA market.');
  if(decimalOdds(value.price)===null)throw Error('Enter American odds of +100 or higher, or −100 or lower (up to ±100,000).');
  const moneyline=value.market==='h2h',spread=value.market==='spreads';
  const line=moneyline?null:typeof value.line==='number'?value.line:typeof value.line==='string'&&value.line.trim()!==''?Number(value.line):NaN;
  if(!moneyline&&(!Number.isFinite(line)||Math.abs(line)>10000||(!spread&&line<0)))throw Error('Enter a valid line for this market.');
  const side=moneyline?'win':spread?'spread':value.side;
  if(!['over','under','win','spread'].includes(side)||(!moneyline&&!spread&&!['over','under'].includes(side)))throw Error('Choose Over or Under.');
  if(eventLabel.length>160)throw Error('Keep the game or matchup label under 160 characters.');
  return {id:clean(value.id).slice(0,80),sport:'NBA',participant,market:value.market,side,line,price:numberPrice(value.price),
    eventId:clean(value.eventId).slice(0,100),eventLabel,bookmaker:clean(value.bookmaker).slice(0,80),
    source:['manual','analysis','team_research','odds'].includes(value.source)?value.source:'manual',
    quotedAt:typeof value.quotedAt==='string'&&Number.isFinite(Date.parse(value.quotedAt))?value.quotedAt.slice(0,40):''};
}
export function sameMarket(a,b){
  if(a.eventId&&b.eventId)return norm(a.participant)===norm(b.participant)&&a.market===b.market&&a.eventId===b.eventId;
  if(a.eventId||b.eventId)return norm(a.participant)===norm(b.participant)&&a.market===b.market;
  const eventA=norm(a.eventId||a.eventLabel),eventB=norm(b.eventId||b.eventLabel);
  // Unknown games cannot establish that two plays for the same player are distinct.
  return norm(a.participant)===norm(b.participant)&&a.market===b.market&&(!eventA||!eventB||eventA===eventB);
}
export function addComboLeg(legs,value){
  if(legs.length>=MAX_LEGS)throw Error(`A combo can contain up to ${MAX_LEGS} plays.`);
  const leg=normalizeLeg(value);
  if(legs.some(existing=>sameMarket(existing,leg)))throw Error('This player/team market is already in the combo for that game. Remove it before adding another line or side.');
  for(const existing of legs){
    const sameGame=existing.eventId&&leg.eventId?existing.eventId===leg.eventId:existing.eventLabel&&leg.eventLabel&&norm(existing.eventLabel)===norm(leg.eventLabel);
    if(!sameGame||norm(existing.participant)===norm(leg.participant))continue;
    if(existing.market==='h2h'&&leg.market==='h2h')throw Error('Opposing moneyline selections for the same game cannot both win.');
    if(existing.market==='spreads'&&leg.market==='spreads'&&existing.line+leg.line<=0)throw Error('These opposing spreads cannot both win at the entered lines.');
  }
  return [...legs,leg];
}
export function comboTotals(legs,stake,{now=Date.now()}={}){
  if(legs.length<2)return {available:false,reason:'Add at least two NBA plays to calculate a combo.'};
  if(legs.length>MAX_LEGS)return {available:false,reason:`Use up to ${MAX_LEGS} plays.`};
  let valid;
  try{valid=legs.reduce((result,leg)=>addComboLeg(result,leg),[]);}catch(error){return {available:false,reason:error.message};}
  const decimal=valid.reduce((product,leg)=>product*decimalOdds(leg.price),1);
  const stakeValid=typeof stake==='number'&&Number.isFinite(stake)&&stake>=0&&stake<=1000000;
  const warnings=[];
  const games=valid.map(leg=>norm(leg.eventId||leg.eventLabel)).filter(Boolean);
  if(new Set(games).size<games.length)warnings.push('Same-game plays can be correlated. A sportsbook may reprice or reject this combination.');
  if(valid.some(leg=>!leg.eventId))warnings.push('Some games are entered manually or unspecified; shared-game relationships may be unrecognized.');
  const players=valid.map(leg=>norm(leg.participant));
  if(new Set(players).size<players.length)warnings.push('Multiple plays involve the same player or team; their outcomes may be related.');
  const books=new Set(valid.map(leg=>norm(leg.bookmaker)).filter(Boolean));
  if(books.size>1)warnings.push('These prices span sportsbooks. This is not a combo quote available at one book.');
  if(valid.some(leg=>leg.source==='odds'&&(!leg.quotedAt||Date.parse(leg.quotedAt)>now||now-Date.parse(leg.quotedAt)>20*60000)))warnings.push('An imported quote is stale or has an unknown update time. Recheck its current price.');
  return {available:true,decimal,american:americanOdds(decimal),priceImplied:1/decimal,stakeValid,
    totalReturn:stakeValid?stake*decimal:null,profit:stakeValid?stake*(decimal-1):null,warnings};
}
export function parseSavedCombo(raw){
  const empty={legs:[],stake:10};
  if(typeof raw!=='string'||raw.length>30000)return empty;
  try{
    const parsed=JSON.parse(raw);
    if(!Array.isArray(parsed.legs)||parsed.legs.length>MAX_LEGS)return empty;
    let legs=[];
    for(const leg of parsed.legs)legs=addComboLeg(legs,leg);
    const stake=typeof parsed.stake==='number'&&Number.isFinite(parsed.stake)&&parsed.stake>=0&&parsed.stake<=1000000?parsed.stake:10;
    return {legs,stake};
  }catch{return empty;}
}
export function legLabel(leg){
  const side=leg.side==='win'?'to win':leg.side==='spread'?(leg.line>0?'+':'')+leg.line:`${leg.side==='over'?'Over':'Under'} ${leg.line}`;
  return `${leg.participant} · ${COMBO_MARKETS[leg.market]} · ${side}`;
}
