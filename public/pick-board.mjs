/**
 * Daily pick board scoring. Combines three independent signals for a priced line:
 *   - the books' fair chance (average no-vig price across books),
 *   - the simulator's chance from the player's recent games,
 *   - injury status.
 * The "blended" chance is an even mix of the first two. That is a modelling choice, not a measured optimum: the market is
 * usually the better guide, so the simulator is never allowed to dominate. Strong disagreement is flagged, not trusted.
 */
import {decimalOdds} from './combo.mjs';
import {findUniqueByName} from './player-name.mjs';
import {normalizeTeamName,TEAMS} from './teams.mjs';

export const SIM_WEIGHT=0.5;
export const STAT_FOR_MARKET={player_points:'points',player_rebounds:'rebounds',player_assists:'assists',player_threes:'threes'};
export const MIN_SIM_GAMES=15;
export const DISAGREE=0.15;

/** The two NBA team codes named in a label such as "Charlotte Hornets @ New York Knicks", in the order they appear. */
export function teamsInLabel(label){
  const text=normalizeTeamName(label),found=[];
  for(const team of TEAMS.NBA){const at=text.indexOf(normalizeTeamName(team.name));if(at>=0)found.push({code:team.code,at});}
  return found.sort((a,b)=>a.at-b.at).map(t=>t.code);
}

export function injuryFor(injuries,teamCodes,name){
  for(const code of teamCodes){
    const team=(injuries?.teams||[]).find(t=>t.code===code);
    const hit=team&&findUniqueByName(team.players,name);
    if(hit)return {status:hit.status,detail:hit.detail||'',code};
  }
  return null;
}

/** One board row. `sim` is a simulateLine result (or null); `injury` from injuryFor (or null). */
export function scoreLine(candidate,{sim=null,injury=null}={}){
  const simUsable=sim?.available&&sim.pDecided!==null&&sim.games>=MIN_SIM_GAMES;
  const simChance=simUsable?sim.pDecided:null;
  const blended=simUsable?SIM_WEIGHT*simChance+(1-SIM_WEIGHT)*candidate.fair:candidate.fair;
  const decimal=decimalOdds(candidate.price),flags=[];
  const out=injury&&/^out\b/i.test(injury.status),doubtful=injury&&/doubt/i.test(injury.status),uncertain=injury&&/quest|day|prob|gtd/i.test(injury.status);
  if(injury)flags.push(`${injury.status}${injury.detail?` (${injury.detail})`:''}`);
  if(sim?.available&&!simUsable)flags.push(`Thin history (${sim.games} games)`);
  if(sim?.noStat)flags.push('No history for this stat from the data source');
  else if(sim&&!sim.available)flags.push('No simulator estimate');
  if(sim?.minutes?.flag&&!sim.minutes.projected)flags.push(sim.minutes.flag==='up'?'Minutes trending up':'Minutes trending down');
  if(simUsable&&Math.abs(simChance-candidate.fair)>DISAGREE)flags.push('Simulator and books disagree strongly');
  const edge=blended-candidate.implied,penalty=doubtful?0.04:uncertain?0.02:0;
  return {...candidate,simChance,blended,edge,ev:blended*decimal-1,flags,excluded:Boolean(out),score:edge-penalty,
    basis:simUsable?'books + simulator':'books only'};
}
export const rankBoard=rows=>rows.filter(r=>!r.excluded).sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
