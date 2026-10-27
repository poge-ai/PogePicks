/** Human-friendly, source-aware research summaries. No claim of next-game calibrated probability. */
const percent = value => `${Math.round(value*100)}%`;
const label = value => Number(value).toFixed(3);

export function researchExplanation({report, backtest, real, eligible, direction='over', target=0, stat='stat', window='selected games'}={}) {
  const empty={rate:'Import or automatically load real player game logs to see actual hit counts.', interval:'A 95% historical interval needs actual game results.', backtest:'The backtest requires real, dated games so it cannot run on fictional sample data.'};
  if(!real)return {verdict:'Demo data — not a real analysis', summary:'These are fictional example results. Choose a player with real game logs or import a CSV before drawing conclusions.', ...empty};
  if(!eligible)return {verdict:'Select a real player to begin', summary:'Probability research works on player game logs. Change the analyzer to Player, then select an athlete with real records.', ...empty};
  if(!report || !report.decided)return {verdict:'No decided games for this line',summary:'No games in your current selection finished above or below this exact target. Pushes (ties) are excluded.',rate:'No hits or misses available in this selection.',interval:'No historical uncertainty range can be calculated yet.',backtest:'A backtest may still need more usable past games.'};
  const n=report.decided,h=report.hits,p=report.empirical;
  const pushCount=Math.max(0,report.games-n);
  const summary=`In ${window}, ${h} of ${n} decided games ${h===1?'was':'were'} a hit (${percent(p)}) for ${direction.toUpperCase()} ${target} ${stat}. ${pushCount?`${pushCount} ${pushCount===1?'push was':'pushes were'} excluded. `:''}${n<20?'This is a small sample; a few games can change the percentage a lot. ':'The historical sample is large enough to describe, but not validate, the hit rate. '}This is not the chance of the next game hitting.`;
  const rate=`${h} hits ÷ ${n} decided games = ${percent(p)}. ${pushCount?`${pushCount} tied the line and were excluded.`:'Games that tie the line would be excluded.'}`;
  const interval=report.interval?`The past-game rate has an approximate 95% statistical interval of ${percent(report.interval.low)}–${percent(report.interval.high)}. ${n<20?'Wide because there are few decided games. ':'This still does not describe next-game matchup uncertainty.'} It is not a next-game probability.`:'Not enough decided games to show a historical interval.';
  const backtestText=backtest?.tested>=5&&Number.isFinite(backtest.brier)?`Error score ${label(backtest.brier)} across ${backtest.tested} later games (0 is best, 1 is worst). Each estimate used only earlier games and a fixed target; fewer errors are better, but this alone does not prove forecast accuracy.`: `Not enough evaluation games. The test needs at least 10 decided training games, followed by at least 5 later decided games. ${backtest?.tested||0} later games evaluated so far.`;
  return {verdict:n<20?'Limited evidence — small sample':'Historical pattern available — not a forecast',summary,rate,interval,backtest:backtestText};
}

export function projectionExplanation({projection,matchup,opponent,target,stat}){
 const result={projection:'Projection summary: at least five actual game logs are needed to display a historical baseline.',matchup:'Opponent summary: select a team to see prior meetings. This is not an opponent defensive rating.'};
 if(projection?.available){const diff=projection.scenario-target;result.projection=`The adjusted historical baseline is ${projection.scenario.toFixed(1)} ${stat}, ${Math.abs(diff).toFixed(1)} ${diff>=0?'above':'below'} your ${target} line. This reflects recent games and your manually selected usage factor, not a validated future result or a hit probability.`;}
 if(matchup?.available){const hits=matchup.against.hits,decided=matchup.against.decided;result.matchup=`Against ${opponent}, this player recorded ${hits} hits in ${decided} decided earlier meetings${decided?` (${percent(hits/decided)})`:''}. ${matchup.against.games<5?'Small matchup sample; avoid over-interpreting it.':'Prior meetings do not represent the opponent’s current defense.'} This is history, not a pick.`;}
 return result;
}
