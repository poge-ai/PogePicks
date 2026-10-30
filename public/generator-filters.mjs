/** Local report filters. These never request prices or change the model/shortlist. */
import {decimalOdds} from './combo.mjs';
import {quoteAge} from './freshness.mjs';
export const emptyLineFilters=()=>({search:'',team:'',minOdds:'',maxOdds:'',minProbability:'',maxProbability:'',status:'all',sort:'evidence',side:'all'});
export function lineProbability(candidate){const p=candidate.model?.winProbability??candidate.model?.probability;return candidate.model?.evidenceReady&&Number.isFinite(p)&&p>=0&&p<=1?p:null;}
export function lineExpired(candidate,now=Date.now()){
 if(candidate.manual)return false;
 const starts=Date.parse(candidate.quote?.startsAt);
 return !Number.isFinite(starts)||starts<=now||!['recent','aging'].includes(quoteAge(candidate.quote?.updatedAt,now).status);
}
function bound(value,kind){
 if(value===''||value===null||value===undefined)return null;
 const n=Number(value);
 if(!Number.isFinite(n))throw Error('Enter a valid number for each filter.');
 if(kind==='odds'){const decimal=decimalOdds(n);if(decimal===null)throw Error('American odds must be −100 or lower, or +100 or higher.');return decimal;}
 if(n<0||n>100)throw Error('Probability filters must be between 0 and 100%.');return n/100;
}
export function assessedLines(candidates,filters={},now=Date.now()){
 const f={...emptyLineFilters(),...filters},low=bound(f.minOdds,'odds'),high=bound(f.maxOdds,'odds'),pLow=bound(f.minProbability,'probability'),pHigh=bound(f.maxProbability,'probability');
 if(low!==null&&high!==null&&low>high)throw Error('Minimum odds must have a payout no higher than maximum odds.');
 if(pLow!==null&&pHigh!==null&&pLow>pHigh)throw Error('Minimum probability must not exceed maximum probability.');
 const search=f.search.trim().toLocaleLowerCase();
 const rows=candidates.filter(c=>{
  const d=decimalOdds(c.quote?.price),p=lineProbability(c),eligible=c.eligible&&!lineExpired(c,now);
  return (f.side==='all'||c.side===f.side)&&(!search||`${c.player?.name||''} ${c.quote?.bookmaker||''}`.toLocaleLowerCase().includes(search))&&(!f.team||c.player?.team===f.team)&&(low===null||d!==null&&d>=low)&&(high===null||d!==null&&d<=high)&&(pLow===null||p!==null&&p>=pLow)&&(pHigh===null||p!==null&&p<=pHigh)&&(f.status==='all'||(f.status==='eligible'?eligible:!eligible));
 });
 const nullable=(a,b,direction)=>a===null?(b===null?0:1):b===null?-1:direction*(a-b);
 if(f.sort!=='assessed')rows.sort((a,b)=>{
  let order=0;
  if(f.sort==='evidence'){order=Number(b.eligible&&!lineExpired(b,now))-Number(a.eligible&&!lineExpired(a,now))||nullable(a.value?.robustConservativeReturn??a.value?.conservativeReturn??null,b.value?.robustConservativeReturn??b.value?.conservativeReturn??null,-1);}
  else if(f.sort==='probability-desc'||f.sort==='probability-asc')order=nullable(lineProbability(a),lineProbability(b),f.sort==='probability-desc'?-1:1);
  else if(f.sort==='odds-desc'||f.sort==='odds-asc')order=nullable(decimalOdds(a.quote?.price),decimalOdds(b.quote?.price),f.sort==='odds-desc'?-1:1);
  else if(f.sort==='player')order=(a.player?.name||'').localeCompare(b.player?.name||'');
  return order||(a.id||'').localeCompare(b.id||'');
 });
 return rows;
}
