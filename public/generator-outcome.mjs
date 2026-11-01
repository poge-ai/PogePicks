/** Distinguish an unavailable market from an assessed line that fails qualification. */
export function scanOutcome(report){
 if(report.researchOnly)return {code:'started',title:'Player picks · game started',message:'Full-game historical research is available while the game is underway. Estimates do not use live scores, player progress or remaining time; prices cannot qualify as current picks.'};
 const d=report.diagnostics||{},coverage=d.markets||[],n=report.candidates?.length||0;
 if(report.mode==='history'&&n)return {code:'unpriced',title:'Historical line research · no offered price',message:'Verified history was assessed against your chosen target. No betting price or value was verified; inspect the sample and evidence checks.'};
 if(report.mode==='history')return {code:'history',title:'Player history unavailable',message:'No verified player history could be assessed for this target. Refresh the roster/history and review source availability; no estimate was invented.'};
 if(report.shortlist?.length)return {code:'qualified',title:'Research candidates ready',message:'Experimental research candidates are ready. Review the assumptions, prices and source times.'};
 if(n)return {code:'assessed',title:'Lines assessed · none qualified',message:'Lines were assessed, but none passed every evidence and pricing check. Review the reasons below.'};
 const returned=coverage.reduce((s,m)=>s+m.returned,0),fresh=coverage.reduce((s,m)=>s+m.fresh,0),accepted=coverage.reduce((s,m)=>s+m.accepted,0);
 if((d.filters?.oddsExcluded||d.filters?.playersExcluded)&&!d.unmatched&&!d.historyUnavailable)return {code:'filters',title:'No lines match your scan choices',message:'Posted lines did not match the selected players or odds range. Widen the choices and request a new scan; no other player or price was substituted.'};
 if(!returned)return {code:'no_quotes',title:'No posted lines returned',message:'The selected sites returned no lines for this market. '+(report.league==='NFL'?'These sources may list team markets without player props. Choose US player-prop sources below, or research a player without feed prices.':'Try another market, site or a manual scenario.')};
 if(!fresh)return {code:'quote_age',title:'Quotes need a current update',message:'Returned quotes have old, missing or invalid update times. No players were assessed. Refresh prices or use a manual scenario; model checks have not run.'};
 if(!accepted)return {code:'quote_quality',title:'Quote records need review',message:'Quotes were returned, but no valid unambiguous quote survived the source checks. Review source coverage; model checks have not run.'};
 if(d.unmatched)return {code:'identity',title:'Player identities need review',message:'Prices loaded, but player names could not be uniquely matched to the two rosters. No unsupported identity was used.'};
 return {code:'history',title:'Player history unavailable',message:'Player prices loaded, but verified game history could not be assessed. Review source availability and retry.'};
}
