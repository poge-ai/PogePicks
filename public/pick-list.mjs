import {decimalOdds} from './combo.mjs';
import {quoteAge} from './freshness.mjs';
export const PICK_LIST_KEY='pogepicks_shared_picks_v1',MAX_PICKS=20;
const text=(v,max=180)=>typeof v==='string'?v.trim().slice(0,max):'';
const stamp=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?v:null;
export function normalizePick(value){
 if(!value||!['NBA','NFL','MLB','NHL','SOCCER'].includes(value.sport))throw Error('Choose a supported sport.');
 const pick={sport:value.sport,eventId:text(value.eventId),eventLabel:text(value.eventLabel),participant:text(value.participant),slot:text(value.slot),market:text(value.market),side:text(value.side),line:value.line===null?null:value.line,price:value.price===null?null:value.price,bookmaker:text(value.bookmaker),startsAt:stamp(value.startsAt),quoteAt:stamp(value.quoteAt),generatedAt:stamp(value.generatedAt),source:text(value.source,500),kind:['posted','manual','unpriced'].includes(value.kind)?value.kind:'unpriced',researchOnly:value.researchOnly===true,eligibleAtScan:value.eligibleAtScan===true,probability:Number.isFinite(value.probability)&&value.probability>=0&&value.probability<=1?value.probability:null};
 if(!pick.eventId||!pick.participant||!pick.slot||!pick.market||!pick.side||pick.line!==null&&(!Number.isFinite(pick.line)||Math.abs(pick.line)>10000)||pick.price!==null&&decimalOdds(pick.price)===null)throw Error('This selection has an invalid game, line or price.');
 pick.key=JSON.stringify([pick.sport,pick.eventId,pick.slot,pick.market]);
 return pick;
}
export function addPick(picks,value){const pick=normalizePick(value);if(picks.some(p=>normalizePick(p).key===pick.key))throw Error('That game/player market is already selected. Remove it before choosing another line or side.');if(picks.length>=MAX_PICKS)throw Error(`Keep up to ${MAX_PICKS} research selections.`);return [...picks,pick];}
export function readPicks(storage){try{const raw=storage.getItem(PICK_LIST_KEY)||'[]';if(raw.length>100000)return [];const rows=JSON.parse(raw);if(!Array.isArray(rows)||rows.length>MAX_PICKS)return [];return rows.reduce((items,row)=>addPick(items,row),[]);}catch{return [];}}
export function pickState(pick,now=Date.now()){
 if(pick.researchOnly)return 'During-play historical research';
 if(pick.kind==='unpriced')return 'Unpriced research';
 if(pick.kind==='manual')return 'Manual price assumption';
 if(!pick.startsAt||Date.parse(pick.startsAt)<=now)return 'Game started · recheck this selection';
 if(!['recent','aging'].includes(quoteAge(pick.quoteAt,now).status))return 'Quote expired or update time unknown';
 return pick.eligibleAtScan?'Passed checks at scan time · confirm current offer':'Needs review';
}
export function playerSelection(c,report){return normalizePick({sport:report.league,eventId:c.eventId,eventLabel:report.event.awayTeam?`${report.event.awayTeam} @ ${report.event.homeTeam}`:'Manual player scenario',participant:c.player.name,slot:c.player.id,market:c.stat,side:c.side,line:c.line,price:c.quote.price,bookmaker:c.quote.bookmaker,startsAt:report.event.startsAt,quoteAt:c.quote.updatedAt,generatedAt:report.generatedAt,source:c.source,kind:c.quote.price===null?'unpriced':c.manual?'manual':'posted',researchOnly:!!report.researchOnly,eligibleAtScan:!!c.eligible&&!report.restored,probability:c.model.evidenceReady?(c.model.winProbability??(c.model.probability===null?null:(1-(c.model.pushProbability??0))*c.model.probability)):null});}
export function soccerSelection(report,outcome=null){
 const winner=report.market==='result',participant=winner?(outcome==='draw'?'Draw':report.event[outcome]?.name):report.player?.name||[report.event.home,report.event.away].find(t=>t.id===report.teamId)?.name||report.event.home.name+' – '+report.event.away.name;
 return normalizePick({sport:'SOCCER',eventId:report.event.id,eventLabel:report.event.home.name+' – '+report.event.away.name,participant,slot:winner?'match-result':report.player?.id||report.teamId||'match-total',market:winner?'Match result':report.market?report.stat:report.period+' goals',side:winner?outcome:report.side,line:winner?null:report.line,price:report.price?.american??null,bookmaker:report.quote?.bookmaker||'',startsAt:report.event.startsAt,quoteAt:report.quote?.updatedAt,generatedAt:report.generatedAt,source:report.source?.home?.source||report.sources?.[0]?.source||'Recorded soccer history',kind:report.price?.american==null?'unpriced':report.quote?'posted':'manual',researchOnly:!!report.researchOnly,eligibleAtScan:!!report.eligible,probability:winner?report.probabilities?.[outcome]:report.estimateAvailable===false?null:report.probability});
}
