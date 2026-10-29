/** Convert verified final scores into native team scoring history, never made-up metrics. */
export const TEAM_SCORE_STAT={NBA:'points',NFL:'points',MLB:'runs',NHL:'goals'};
export function teamAnalysisData(data,{sport,team,name}={}){
 if(!TEAM_SCORE_STAT[sport]||data?.sport!==sport||data?.team!==team||!Array.isArray(data.games))throw Error('Team history identity did not match the selected team.');
 const stat=TEAM_SCORE_STAT[sport],unique=new Map(),conflicts=new Set();let rejected=0;
 for(const g of data.games){if(g.team!==team||g.sport!==sport||!Number.isInteger(g.scoreFor)||g.scoreFor<0||typeof g.id!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(g.date)||!Number.isFinite(Date.parse(g.date+'T00:00:00Z'))||new Date(g.date+'T00:00:00Z').toISOString().slice(0,10)!==g.date){rejected++;continue;}const old=unique.get(g.id);if(old&&(old.scoreFor!==g.scoreFor||old.date!==g.date||old.opponent!==g.opponent))conflicts.add(g.id);unique.set(g.id,g);}
 for(const id of conflicts)unique.delete(id);
 const rows=[...unique.values()].map(g=>({sport,type:'team',name,team,opponent:g.opponent,date:g.date,stat,value:g.scoreFor,home:g.home,gameId:g.id,source:data.source}));
 const latest=rows.map(r=>r.date).sort().at(-1)||null,games=new Set(rows.map(r=>r.gameId)).size;
 return {...data,rows,games,retrievedAt:data.fetchedAt,sourceState:data.stale?'stale':data.cached?'cached':'fresh',health:{games,latestGame:latest,limitedSample:games<10,rejectedRows:(data.integrity?.rejectedGames||0)+rejected+conflicts.size,coverage:[{stat,games,totalGames:games,percent:games?100:0}],missingStatCategories:[],issues:{}}};
}
