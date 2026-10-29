/** Optional read-only current ESPN team roster integration (unofficial / may change).
 * Resolves canonical team names to provider team IDs and returns player IDs/names.
 * No third-party credentials required; no game statistics are requested here.
 */
import {TEAMS, teamFor, normalizeTeamName} from '../public/teams.mjs';
const LEAGUE_PATH = {NBA:'basketball/nba',NFL:'football/nfl',MLB:'baseball/mlb',NHL:'hockey/nhl'};
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/';
const teamCache = new Map();
const rosterCache = new Map();
const TTL = 6 * 60 * 60 * 1000;
async function fetchJson(url) {
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(), 10000);
  try {
    const response = await fetch(url,{signal:controller.signal,headers:{'Accept':'application/json'}});
    if (!response.ok) throw Error(`Roster source returned HTTP ${response.status}`);
    const data = await response.json();
    if (!data || typeof data !== 'object') throw Error('Roster source returned invalid data.');
    return data;
  } finally {clearTimeout(timeout);}
}
function flattenPlayers(data) {
  const raw = Array.isArray(data.athletes) ? data.athletes : Array.isArray(data.team?.athletes) ? data.team.athletes : [];
  const athletes = raw.flatMap(group => Array.isArray(group?.items) ? group.items : [group]);
  const out = new Map(),conflicts=new Set();
  for (const entry of athletes) {
    const athlete = entry?.athlete || entry;
    const name = String(athlete?.displayName || athlete?.fullName || '').trim();
    const id = String(athlete?.id || '').trim();
    if (!name || !id || name.length > 120 || !/^\d{1,20}$/.test(id)) continue;
    if(out.has(id)&&out.get(id).name!==name)conflicts.add(id);
    out.set(id,{id,name,position:String(athlete.position?.abbreviation || athlete.position?.displayName || '').slice(0,24)});
  }
  for(const id of conflicts)out.delete(id);
  return [...out.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
function findProviderTeam(items,team) {
 const candidates=items.map(entry=>entry.team||entry);
 const wanted=normalizeTeamName(team.name);
 const alias = team.code === 'ATH' ? ['oaklandathletics','athletics'] : team.code === 'LAC' ? ['losangelesclippers','laclippers'] : [];
 const names=candidates.filter(entry=>[entry.displayName,entry.name,`${entry.location||''} ${entry.name||''}`].some(value=>[wanted,...alias].includes(normalizeTeamName(value))));
 if(names.length)return names.length===1?names[0]:null;
 const codes=candidates.filter(entry=>String(entry.abbreviation||'').toUpperCase()===team.code);return codes.length===1?codes[0]:null;
}
async function providerTeams(sport,force=false) {
 const current = teamCache.get(sport);
 if(!force && current && Date.now()<current.expires) return current.teams;
 const json=await fetchJson(`${BASE}${LEAGUE_PATH[sport]}/teams?limit=50`);
 const teams=json.sports?.[0]?.leagues?.[0]?.teams;
 if(!Array.isArray(teams) || !teams.length) throw Error('The roster provider returned no team directory.');
 teamCache.set(sport,{teams,expires:Date.now()+TTL});
 return teams;
}
export async function getTeamRoster(sport,code,force=false) {
 const team=teamFor(sport,code);
 if(!team || !TEAMS[sport]) {const err=new Error('Unknown team for this league.');err.status=400;throw err;}
 const key=`${sport}:${code}`;
 const current=rosterCache.get(key);
 if(!force && current && Date.now()<current.expires) return {...current.value,cached:true};
 const teams=await providerTeams(sport,force);
 const entry=findProviderTeam(teams,team);
 if(!entry?.id) throw Error(`Could not match ${team.name} with the roster provider. Please try again later.`);
 const json=await fetchJson(`${BASE}${LEAGUE_PATH[sport]}/teams/${encodeURIComponent(String(entry.id))}/roster`);
 if(json.team?.id&&String(json.team.id)!==String(entry.id))throw Error('Roster response team ID did not match the requested team.');
 const players=flattenPlayers(json);
 if(!players.length) throw Error(`No current roster was returned for ${team.name}.`);
 const value={sport,team:team.name,code,source:'ESPN public roster endpoint (unofficial)',updatedAt:new Date().toISOString(),players};
 rosterCache.set(key,{value,expires:Date.now()+TTL});
 return {...value,cached:false};
}
export function clearRosterCache(){teamCache.clear();rosterCache.clear();}
export {flattenPlayers,findProviderTeam};
