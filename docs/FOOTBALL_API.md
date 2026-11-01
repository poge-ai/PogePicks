# NFL Football · v1.18.0

Empty exchange scans now explain missing player-prop coverage and offer explicit sportsbook source recovery or unpriced target research. Specific player and offered-odds selection works before scanning. See [SPORTS_DATA.md](SPORTS_DATA.md) for the shared data services.

PogePicks now exposes an NFL data service and a dedicated football Generator inside the existing local server. It normalizes attributed provider data; it does not independently collect stadium statistics or certify live scores. NFL means American football, with all 32 franchises.

The v1.18.0 parser preserves actual carries/targets from every game-log category rather than only the first category, and recognizes additional recorded NFL workload labels. Source recovery and bounded team context are documented in [DAILY_RESULTS_DATA.md](DAILY_RESULTS_DATA.md).

## Use football research

1. Open **NFL Football** from the sidebar, sport shortcut, Jump to menu, or **NFL** phone tab.
2. Choose **Scan NFL market**, then **Load verified NFL games**. Select a day/matchup, one market and your price sources. The existing saved Odds API connection is reused.
3. Supply fee assumptions, then select **Find NFL research candidates**. Choose **Best supported chance** or **Best net value**; switching priority locally reorders loaded results without another provider request. Inspect historical results, experimental win/loss/push estimates, source times, replay and pricing reasons. **All assessed lines** supports team, side, odds, probability and name/site filters.
4. **Export research evidence** downloads the full assessment as JSON. A shortlist may be empty.

**Manual line research** uses a current roster player with your supplied American odds, threshold and commission. It does not verify an executable price or scheduled fixture and does not request odds. Public stats need no additional key; an optional configured player-data provider may still incur requests.

Supported markets:

| Price-feed market | Recorded stat |
| --- | --- |
| `player_pass_yds` | `pass_yds` |
| `player_rush_yds` | `rush_yds` |
| `player_reception_yds` | `rec_yds` |
| `player_receptions` | `receptions` |
| `player_pass_tds` | `pass_tds` |

The model supports full-game player statistics including overtime. Team moneylines, game totals and spreads remain available in Line shopping; this NFL Generator evaluates the five player markets above. It does not add college football or touchdown-scorer contracts.

## Empty scans and recovery

A scan with zero assessed lines has not rejected players through the model. The report now distinguishes no returned market, old/unknown quote timestamps, roster-identity failures and unavailable history. Quote counts show returned, fresh, sent-to-assessment, old and unknown-time records per market. Fresh quotes can still fail later fee, settlement and statistical checks.

**All 5 NFL player markets** is the default live choice. It requests the five supported markets together in one provider HTTP request, then assesses only returned exact contracts. A selected individual market never silently changes. Provider credits depend on requested markets, regions/sources and the plan; one HTTP call is not necessarily one credit. The eight-player / eighty-contract scan bound applies across the combined markets.

**Refresh this scan** explicitly bypasses report and price caches. A new retrieval cannot make the provider's original timestamp newer. **Assess returned lines for research** explicitly allows old/unknown-time contracts to reach the history/model stage; their prices remain expired and cannot qualify. It is useful for reading actual statistics at a returned line, not finding an executable offer. With zero assessments, empty table filters are hidden. Manual line research remains available without any odds lookup.

The local live API additionally accepts `market: "all"`, `refresh: true` and `researchStale: true`. These boolean controls retain identity, selected-source, fee, settlement and qualification checks.

## Recover from exchange-only player coverage

Polymarket/Polymarket US may return no player props even when team markets are posted. A zero-line report keeps setup open. **Choose US player-prop sources** selects US sportsbooks and all five player markets, unchecks **Apply active profile’s site restrictions**, and clears the old report. Saved fee assumptions and settlement checks remain in force; the saved profile is unchanged. Review then submit the scan explicitly. Availability still depends on the provider's posted contracts.

**Research a player without feed prices** opens the current roster in manual research with **Research this target without a price** enabled. Choose the athlete, line and side. It runs the verified history/model without an odds key or price call and clearly shows unpriced historical research. It never invents a sportsbook price or produces a qualified priced pick. Turn the checkbox off to evaluate your own actual odds/fee scenario instead.

The optional player/odds choices and API `players`, `minOdds`, `maxOdds`, `useProfile` and `mode: "history"` behave as described in [the generator guide](NBA_GENERATOR.md#choose-players-and-odds-before-scanning).

## Shared algorithm, football parameters

`nfl-threshold-mixture-v4` reuses the [NBA model's](NBA_GENERATOR.md) recent/long Beta(2,2) components, joint win/loss/push mixture, fee-adjusted exact-contract comparisons and chronological replay. Earlier-game joint log losses learn the recent/long blend, bounded to 25–75% recent weight. Replay learns and predicts strictly from earlier dates, including its weights. Started games support full-game historical research, with history cut off before kickoff and no live adjustment or current-price qualification. See the NBA guide for saved reports and unpriced game selection. The outer component-rate range is not a calibrated future-game interval. NFL has fewer games, so its explicit profile differs:

| Parameter | NFL | NBA |
| --- | --- | --- |
| Longer / recent component windows | 16 / 8 games | 40 / 20 games |
| History cutoff / maximum stat records | 1,095 days / 80 | 730 days / 200 |
| Minimum decided records in main fit | 12 | 30 |
| Minimum decided records per robustness window | 6 | 15 |
| Initial replay sample / minimum test outcomes | 8 / 6 | 20 / 10 |
| Latest appearance age limit | 35 days | 14 days |

Same-date outcomes never train each other. Both lower-bound return scenarios must be positive after supplied fees, using each component's own integer-line push rate. Recent/main model disagreement above 15 points, poor causal replay, stale/partial history, unresolved identity conflicts, insufficient stat coverage or incompatible settlement terms block qualification. Chance ranking prioritizes the weaker component's lower joint win scenario; value ranking prioritizes its fee-adjusted lower return. Both retain at most one line per player. See [the model refinement notes](MODEL_UPDATES.md).

These are engineering screening choices, not empirically validated football accuracy thresholds. NFL snaps, depth-chart changes, injuries, weather, opponent strength and next-game role are not modeled. Missing opportunity data stays disclosed. Legitimate negative rushing/receiving/passing yards remain signed observations; missing stats never become zeroes. Historical L5/L10/L20/H2H cells are descriptive and separate from the 8/16-game model windows.

A live request checks at most eight roster-matched players and ten exact contracts per player. Named sources, active Book profiles, saved fees, reviewed-rule settings and quote expiry follow the NBA workflow. Quote age must be at most 20 minutes; clocks do not refresh a quote merely because a report was rerun. Unknown fees remain unranked.

## Local endpoints

Use the same localhost address as the app, normally `http://localhost:3000`. Versioned data routes support GET only. Errors retain the `league: "NFL"` envelope.

| Endpoint | Purpose |
| --- | --- |
| `/api/v1/football` | Route discovery |
| `/api/v1/football/status` | Local cache and source diagnostics |
| `/api/v1/football/teams` | Canonical 32-team directory; e.g. `nfl:GB` |
| `/api/v1/football/teams/CHI/roster` | Current roster with IDs such as `espn:3139477` |
| `/api/v1/football/teams/CHI/games?seasons=2` | Recorded final scores, including ties |
| `/api/v1/football/players/espn:3139477/games?team=CHI` | Audited player history; use an actual ID from the selected roster |
| `/api/v1/football/players/espn:3139477/form?team=CHI&stat=pass_yds&window=8&line=239.5` | Historical fixed-line summary |
| `/api/v1/football/schedule?days=7` | Verified future fixtures |
| `/api/v1/football/head-to-head?team=CHI&opponent=GB&seasons=2` | Recorded meetings with conflict exclusions |
| `/api/v1/football/openapi.json` | Downloadable OpenAPI guide |

`POST /api/football-generator` accepts the same bounded JSON shape as `/api/nba-generator`, with an NFL market and NFL team/event identity. Optional `ranking` is `chance` (default) or `value`. Roster IDs are verified server-side; clients cannot supply invented history. JSON requests are limited to 16 KB and the existing localhost Host/Origin restrictions apply.

The main NFL roster/player/team-score routes share this service. Rosters cache for 30 minutes, completed histories for five minutes and nearby schedules for one minute. Private snapshots live under `football-api-v2` in the same account configuration folder as credentials, with their own bounded storage. Valid age-bounded history can be shown during outages with its original source time; failed schedules never become offline verified fixtures. Statistics remain attributed to ESPN, nflverse or the explicitly configured player-data source.

Automated provider-shaped fixtures cover identities, signed yards, ties, replay, bounded requests, prices, exports and mobile layouts. Live upstream availability and prospective forecast calibration remain unverified.

## v1.14.1 source and layout repairs

The old combined `player_stats/player_stats.csv` release was still reachable but had an older publication date. The loader now follows nflreadr's current season-specific `stats_player/stats_player_week_YEAR.csv` files for the current and prior NFL seasons. It joins `players/players.csv` ESPN IDs to a unique GSIS ID before selecting any statistics, then joins each row to an actual final regular-season schedule with both scores present. Names alone do not select production history. Previous-team records retain the same player ID and their actual game team. The legacy cache is separated from the new source cache.

Verified source links and test scope are in [DATA_SOURCES.md](DATA_SOURCES.md). A current sample player returned 21 completed games from 2025/2026 during the live check. This demonstrates feed/identity/date integration; it does not establish next-game accuracy.

Game records include actual passing attempts, carries and receiving targets where nflverse records them. The model compares three recent observations with at least five earlier observations. A change above 50% in either direction, emergence from a zero baseline, or a fall to zero, blocks qualification for role review. The threshold probability itself remains unchanged; opportunity is a separate evidence check, not an estimated injury/lineup adjustment. Other sources can lack these fields; missing role context stays labeled.

NFL and NBA now share the same scan grid, text spacing, warnings, filters and responsive projection styles. **Why no qualified picks?** shows scan counts and the main failed checks. Blank commission is still unknown; enter an actual fee or an explicit zero-fee scenario rather than treating a missing fee as zero. Lines that fail remain available under **All assessed lines** and **Lines to review**. Strict settlement and uncertainty checks can still correctly return an empty shortlist.
