/** Distinguish an unavailable market from an assessed line that fails qualification. */
export function scanOutcome(report){
 const d=report.diagnostics||{},coverage=d.markets||[],n=report.candidates?.length||0;
 if(report.shortlist?.length)return {code:'qualified',title:'Research candidates ready',message:'Experimental research candidates are ready. Review the assumptions, prices and source times.'};
 if(n)return {code:'assessed',title:'Lines assessed · none qualified',message:'Lines were assessed, but none passed every evidence and pricing check. Review the reasons below.'};
 const returned=coverage.reduce((s,m)=>s+m.returned,0),fresh=coverage.reduce((s,m)=>s+m.fresh,0),accepted=coverage.reduce((s,m)=>s+m.accepted,0);
 if(!returned)return {code:'no_quotes',title:'No posted lines returned',message:'The selected sites returned no lines for this market. '+(report.league==='NFL'?'Try all NFL player markets, another market or a manual scenario.':'Try another market, site or a manual scenario.')};
 if(!fresh)return {code:'quote_age',title:'Quotes need a current update',message:'Returned quotes have old, missing or invalid update times. No players were assessed. Refresh prices or use a manual scenario; model checks have not run.'};
 if(!accepted)return {code:'quote_quality',title:'Quote records need review',message:'Quotes were returned, but no valid unambiguous quote survived the source checks. Review source coverage; model checks have not run.'};
 if(d.unmatched)return {code:'identity',title:'Player identities need review',message:'Prices loaded, but player names could not be uniquely matched to the two rosters. No unsupported identity was used.'};
 return {code:'history',title:'Player history unavailable',message:'Player prices loaded, but verified game history could not be assessed. Review source availability and retry.'};
}
