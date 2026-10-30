/** Compare whole audited source histories. Provider game IDs are never stitched. */
import {auditPlayerLogs} from './data-reliability.mjs';
import {TEAMS,normalizeTeamName} from '../public/teams.mjs';
export function historyCoverage(value,identity){
 const audit=auditPlayerLogs(value,identity),aliases={NBA:{NY:'NYK',GS:'GSW',SA:'SAS',NO:'NOP',UTAH:'UTA',WSH:'WAS'},NFL:{JAC:'JAX',WSH:'WAS',ARZ:'ARI',LA:'LAR'},MLB:{CWS:'CHW',WSN:'WSH',OAK:'ATH',SDP:'SD',SFG:'SF',TBR:'TB',KCR:'KC'},NHL:{LA:'LAK',NJ:'NJD',SJ:'SJS',TB:'TBL',WAS:'WSH'}}[identity.sport],rows=audit.rows.filter(r=>Number.isInteger(r.value)&&r.value<=999&&/^[-a-zA-Z0-9_]{1,100}$/.test(String(r.gameId||''))&&TEAMS[identity.sport].some(t=>t.code===(aliases[String(r.opponent).toUpperCase()]||String(r.opponent).toUpperCase())||normalizeTeamName(t.name)===normalizeTeamName(r.opponent))),stats=[...new Set(rows.map(r=>r.stat))].sort();
 return {rows,summary:{source:value.source||'Recorded player history',games:new Set(rows.map(r=>r.gameId)).size,latest:rows[0]?.date||null,stats,coverage:Object.fromEntries(stats.map(stat=>[stat,rows.filter(r=>r.stat===stat).length])),partial:!!value.partial||audit.report.issues.conflictingGames>0||rows.length!==audit.rows.length,stale:!!value.stale}};
}
export function richerHistory(primary,secondary,identity){
 const a=historyCoverage(primary,identity),b=historyCoverage(secondary,identity),target={NBA:40,NFL:16,MLB:20,NHL:40}[identity.sport];
 const replace=b.summary.games>0&&!b.summary.partial&&!b.summary.stale&&b.summary.games>=Math.min(target,a.summary.games)&&(!a.summary.latest||b.summary.latest>=a.summary.latest)&&a.summary.stats.every(stat=>b.summary.stats.includes(stat)&&b.summary.coverage[stat]>=Math.min(target,a.summary.coverage[stat]));
 return {replace,rows:replace?b.rows:a.rows,sourceSelection:{primary:a.summary,secondary:b.summary,selected:replace?'secondary':'primary',reason:replace?'A complete alternative preserves comparable recorded history and statistical categories.':'The alternative does not safely improve complete, recent comparable coverage.',method:'One audited provider history; no cross-provider game stitching.'}};
}
