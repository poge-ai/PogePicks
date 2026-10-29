# PogePicks NBA API v1 · application v1.11.0

The NBA API runs inside the existing local Node server. The dashboard automatically uses it for NBA rosters, player logs, team history and schedule verification. NFL, MLB and NHL retain their existing adapters. Public stats feeds need no new key; the optional configured player-log provider remains available, and sportsbook odds still use the existing odds provider.

Open **Settings & connections → Your NBA data service** to inspect the local service, load completed team history, export the attributed JSON response or download its OpenAPI 3.1 guide. The status check makes no external provider request. “Available” describes the local service; it does not certify provider access or complete data coverage. Snapshot counts refer to resources loaded in the current server session.

## Read-only endpoints

All paths below begin with `/api/v1/nba`. Only GET is supported. The server retains its localhost binding and Host checks; this release does not deploy a public API service.

| Path | Purpose / parameters |
| --- | --- |
| `/` | Discover supported routes |
| `/status` | Local cache/request counters, loaded source snapshots, timestamps and capacity limits |
| `/teams` | Canonical 30-team franchise directory |
| `/teams/CHI/roster` | Current selected roster with ESPN-namespaced player identities |
| `/teams/CHI/games?seasons=2` | Completed team scores; `seasons` accepts 2, 3 or 5 |
| `/players/espn:123456/games?team=CHI` | Audited player rows, coverage and grouped game records |
| `/players/espn:123456/form?team=CHI&stat=points&line=25.5&window=10` | Fixed-line recent-form comparison |
| `/schedule?days=7` | Verified upcoming fixtures; 1–14 days |
| `/head-to-head?team=CHI&opponent=BOS&seasons=2&line=224.5` | Completed meetings and combined-score comparison |
| `/openapi.json` | Machine-readable endpoint/parameter guide |

`espn:123456` is an illustrative ID; obtain real IDs from the roster endpoint. Player lookup requires the specified roster team and derives the athlete name from that roster. Unmatched or ambiguous identities fail. It is not a historical directory of every former roster member.

Player form supports `points`, `rebounds`, `assists`, `threes`, `steals`, `blocks` and `turnovers`; `window=5|10|20|all`, optional `opponent=BOS`, and `location=all|home|away`. Filters run before selecting the latest available stat records. Missing stat values do not become zero. A push is excluded from decided Over/Under rates. Empty samples return null averages/rates. These are historical comparisons against one user line, not next-game forecasts or historical sportsbook closing-line results.

Normal player/team history caches last five minutes, roster caches last 30 minutes and schedules last one minute. The public schedule adapter reuses far-date windows for up to five minutes while checking nearby dates each minute. Original source times and per-date checks are preserved.

Optional `refresh=1` requests a source refresh, with a 10-second per-resource cooldown. Invalid/duplicate/unsupported query parameters reject before upstream loading. Upstream adapters retain their own bounded requests and caches. Source loads are not a provider-credit billing estimate.

## Response and identity contract

Successful responses contain `api`, `apiVersion: "1"`, `league: "NBA"`, route-specific `data`, and `meta`. Errors contain the same identity fields plus `error.code` / `error.message`. Provider exception strings are not forwarded through the versioned error envelope. Typical statuses are 400 for invalid input, 404 for unknown routes/players, 405 for unsupported methods, 409 for identity conflicts, 429 for resource congestion, and 502 for unavailable/invalid sources without a usable fallback.

- Team IDs use `nba:CHI`. The canonical directory describes franchise membership; roster contents come from the attributed provider.
- Player IDs use `espn:<id>`. A resolved NBA Stats PERSON_ID is retained separately in `player.providerIds.nbaStats` when that source supplies one. An ESPN ID is never assumed to be an NBA Stats ID.
- Player game records namespace provider event IDs, such as `espn:game:…` and `nba-stats:game:…`. Unknown providers receive separate source namespaces. Different providers' event numbers are not treated as interchangeable IDs.
- `rosterTeamContext` describes the selected current roster. Per-game `teamId` is only populated when the source provides the historical team; otherwise it is null. NBA Stats matchup fields preserve actual historical teams. Missing ESPN historical-team fields do not become a claim that the player always played for the selected team.
- Schedule entries have a provisional `scheduleKey` derived from teams/start time and `providerGameId: null`, because the existing schedule adapter does not preserve event IDs. This key is not a sportsbook event mapping.
- Player logs remain regular-season records from the existing adapters. Team score history can include regular season and playoffs, with explicit `seasonType`. NBA Stats season strings and ESPN ending-season years remain attributed provider conventions.

`meta.fetchedAt` retains the original source retrieval time; `servedAt` is this API response time; `checkedAt` is the last resource load. Cache labels distinguish fresh, provider-cache, memory and disk. `partial`, `stale`, `containsRetainedHistory`, warnings and age fields describe limitations. Game recency is reported separately from HTTP/cache recency.

## Validation and correction handling

The source adapters and API check roster identity, valid calendar dates, future records, explicit DNP/incomplete statuses, numeric values and same-day final status. Real zero results are retained. Ambiguous duplicate identities and conflicting values for the same player game are excluded. Conflicting opposing-team score reports are excluded from H2H instead of selecting an arbitrary result.

Each successful snapshot records a revision and counts of added, changed and removed game records compared with the previous snapshot. This is correction detection between fetched observations, not a complete event-by-event historical audit. A successful complete response can replace/remove old records. Partial history retains older records only for failed/unfetched windows, keeps their original source times and marks them as retained. Different player source namespaces are not blended to fabricate coverage.

## Persistence and outages

NBA snapshots save under `nba-api/` beside the private per-user credentials file, so they survive extracted release-folder changes on the same computer/account. `POGEPICKS_CONFIG_DIR` selects that parent folder. No additional database service or npm package is required. Research Tools backups do not include NBA source snapshots; these are a separate, rebuildable source cache.

- Snapshot writes use private mode 0600 and atomic replacement. Integrity digests and deep data checks reject damaged or future-dated snapshots. Digests detect accidental changes; they are not proof of provider authenticity.
- Disk limits: 128 files, 64 MB total, 4 MB per file, up to 90 days since storage. Cleanup runs on writes. The memory cache also holds at most 128 resources. Run one server per private configuration folder; independent server processes do not coordinate snapshot write ordering.
- At most four resource loads run concurrently, with up to 24 pending resources. Identical concurrent requests share one load, including simultaneous refresh requests. Source failures back off for 60 seconds.
- A validated previous roster can be served offline for up to 24 hours from source retrieval; player/team history for up to seven days. An offline roster identity is disclosed. Older/unusable data produces an error. Failed upstream schedule checks fail closed; started games are removed even from cached schedule views.
- Storage failures leave valid live data usable with a persistence warning. API keys are stored by the existing separate credential service and are not placed in NBA snapshots or exports.

This API standardizes, audits and retains attributed provider data. It does not supply independently collected live statistics, injuries, a new odds feed, guaranteed complete history or calibrated forecasts. Provider availability and permitted reuse/redistribution remain relevant.

## Build and three improvement rounds

| Stage | Work and verification |
| --- | --- |
| Initial build | Versioned NBA routes, canonical teams, roster-derived player identity, games, form and H2H. Full suite: 169 passing tests. |
| Round 1 · correctness | Added failing regression cases for invalid dates, mismatched IDs, DNPs, same-day finals, ambiguous rosters and conflicting scores; fixed all six. Full suite: 175 passing tests. |
| Round 2 · reliability | Added private snapshots, restart recovery, request coalescing/concurrency limits, outage backoff, partial-window retention, correction counts and cached-schedule expiry. Full suite: 183 passing tests. |
| Round 3 · integration | Connected existing NBA dashboard routes, added source-identity/duplicate checks, preflight parameter validation, safe error envelopes, OpenAPI, status/history/export UI and desktop/mobile browser coverage. Full suite: 189 passing tests. |

Run `npm test` for unit/HTTP/persistence checks and `npm run test:browser` with Node 22+ and Chromium for browser regressions. The app supports Node 18+. Tests use provider-shaped fixtures. The live ESPN probe in this cloud was denied by the configured outbound network policy; live NBA/ESPN coverage and optional paid-provider access are not certified by the fixture tests. Verify selected real athletes and teams locally with the displayed source timestamps before depending on a dataset.
