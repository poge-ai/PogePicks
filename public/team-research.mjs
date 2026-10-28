/** Descriptive score research. User-entered lines are not historical closing lines. */
export const SCORE_UNITS={NBA:'points',NFL:'points',MLB:'runs',NHL:'goals'};
export const TEAM_LINES={NBA:112.5,NFL:23.5,MLB:4.5,NHL:2.5};
export const TOTAL_LINES={NBA:224.5,NFL:46.5,MLB:8.5,NHL:5.5};
export function filterTeamGames(games,{seasonType='regular',location='all',window='all'}={}){
  const sorted=games.filter(g=>(seasonType==='all'||g.seasonType===2)&&
    (location==='all'||g.home===(location==='home'))).sort((a,b)=>b.startsAt.localeCompare(a.startsAt)||a.id.localeCompare(b.id));
  return ['5','10','20'].includes(String(window))?sorted.slice(0,Number(window)):sorted;
}
export function scoreSummary(games,{line,market='total'}={}){
  if(!['total','team'].includes(market))throw Error('Unknown score market.');
  const lineValid=typeof line==='number'&&Number.isFinite(line)&&line>=0;
  const count=games.length,average=key=>count?games.reduce((sum,g)=>sum+g[key],0)/count:null;
  let over=0,under=0,pushes=0;
  if(lineValid)for(const game of games){const value=market==='total'?game.total:game.scoreFor;if(value>line)over++;else if(value<line)under++;else pushes++;}
  const decided=over+under;
  return {games:count,scored:average('scoreFor'),allowed:average('scoreAgainst'),total:average('total'),
    wins:games.filter(g=>g.result==='W').length,losses:games.filter(g=>g.result==='L').length,ties:games.filter(g=>g.result==='T').length,
    lineValid,over,under,pushes,decided,overRate:decided?over/decided:null,underRate:decided?under/decided:null};
}
export function headToHeadGames(teamGames,opponentGames,team,opponent){
  const unique=new Map();
  for(const game of [...teamGames,...opponentGames]){
    if(game.team===team&&game.opponent===opponent){if(!unique.has(game.id))unique.set(game.id,game);}
    else if(game.team===opponent&&game.opponent===team&&!unique.has(game.id)){
      unique.set(game.id,{...game,team,teamName:game.opponentName,opponent,opponentName:game.teamName,
        home:typeof game.home==='boolean'?!game.home:null,scoreFor:game.scoreAgainst,scoreAgainst:game.scoreFor,result:game.result==='W'?'L':game.result==='L'?'W':'T'});
    }
  }
  return [...unique.values()].sort((a,b)=>b.startsAt.localeCompare(a.startsAt)||a.id.localeCompare(b.id));
}
