# Soccer markets · v1.16.0

Open **Soccer → Signals**, then choose **Goals**, **Winner**, **Team shots** or **Players**. Competition/day controls remain shared. Only the selected market's form is shown. Existing goal snapshots remain in Saved; new market reports have their own JSON export and are not automatically saved there.

## Match winner / most goals

Choose Winner, a verified future fixture and Analyze selected market. The report shows Home win, Draw and Away win for regulation plus stoppage, excluding extra time/shootouts. Within this match, most goals is the same outcome as winning; equal goals mean Draw.

The existing audited FT fit supplies venue-shrunk home/away attack/defence rates. Each team goal count has an independent Gamma-Poisson predictive distribution. Summing the joint score grid yields all three result probabilities. The grid retains goals 0–100 per team; a residual mass at or above 1e-8 prevents publication rather than silently dropping substantial tails. Published probabilities normalize only negligible numerical tails and sum to one.

This is a separate experimental result model. Goal-total proxy tests do not validate it. Representative venue samples and independent scoring rates are assumptions; lineups, injuries and current tactical changes are not fitted. Reports are research only, not qualified sportsbook offers.

## Team shots and shots on target

Choose Team shots, a fixture/team, statistic, exact target and direction. **Over 3.5 shots on target** means at least four. Whole-number lines retain pushes. Optional American odds and commission describe a manually supplied price scenario; no sportsbook lookup occurs.

The API retains recorded `totalShots`/`shotsOnTarget` when a completed regulation schedule supplies them. Football-Data CSV `HS`, `AS`, `HST`, `AST` fields can supply further counts only after canonical clubs, calendar date and FT scores agree. Blank/invalid values remain missing, real zero is retained, and conflicting statistics are excluded. Shots are never inferred from goals or modeled xG. Coverage varies; the US/Brazil presets have no Football-Data CSV adapter.

Team-shot forecasts now combine own production and opponent conceded counts equally when both have sufficient records. If opponent coverage is unavailable, the own-team estimate stays labeled and fails the combined evidence screen. Own-team replay remains a proxy; it does not validate the combined matchup forecast. See [SPORTS_DATA.md](SPORTS_DATA.md).

## Player targets

Choose Players, a fixture/team and **Load verified roster**. Select an actual roster player, shots, shots on target, goals or assists, then a target and direction. The scan checks at most twenty recent verifiable team fixtures. It first tries two season-specific player game logs, with exact athlete/game and historical team/opponent identities with recorded minutes, then uses shared summaries only for missing appearances. Only matching completed regulation box scores with the exact game/team/player identities and actual positive recorded minutes can become appearances. Unused substitutes are not zero-stat appearances. Transfers outside the selected team are not backfilled.

Supported source shapes are keyed player box-score columns and named stats attached to roster entries. An unsupported shape, missing minutes or unavailable box score remains unavailable. Raw fixture tests check adapter behavior; current live ESPN player-stat coverage was not certified in this cloud. FotMob remains external research, not an integrated source. A permitted, supported statistics provider may be needed where public records are insufficient.

Player estimates condition on a recorded appearance with observed minutes. They do not predict lineup inclusion, future participation or next-match minutes. A playing-time shift above 25% triggers review rather than a fabricated role adjustment.

## Target calculations and limits

Selected-stat records come from the latest twenty dated observations/appearances, before the scan day. Equal-weight 8/12-record components use Beta(2,2) decided-outcome rates and integer-line push scenarios. Joint win/loss/push probabilities are blended; pushes never count as wins. At least six valid records are needed to publish an estimate, and ten plus at least 80% stat coverage are needed for the evidence screen. Recent appearance, conflict, playing-time and causal-replay checks also apply. Missing values never become zero.

Replay trains only on earlier calendar dates, starting with six records. It holds today's fixed target unchanged, requires four decided test outcomes and Brier at most 0.250 for the evidence screen. These are engineering choices, not validated accuracy guarantees or historical-price profit tests. Player targets remain a recorded-appearance baseline. Team shots combine own and opponent conceded history; tactical, venue and lineup effects are not fitted. All new market reports return `calibrated: false` and `eligible: false`, even when evidence checks pass or a supplied price shows a positive scenario return.

## API and resource limits

- `GET /api/v1/soccer/teams/espn:team:ACTUAL_ID/roster?league=eng.1`
- `GET /api/v1/soccer/players/espn:athlete:ACTUAL_ID/games?league=eng.1&team=espn:team:ACTUAL_ID`
- `POST /api/soccer-market-research`

Research JSON accepts `league`, `eventId` and `market` (`result`, `team-shots`, `player`). Targets additionally require fixture `teamId`, `stat`, whole/half `line` from 0–40 and `side`. Players require a verified `playerId`. Optional numeric `price`/`commission` apply only to targets; result requests reject those fields. Clients cannot inject historical records or provider URLs. Local Origin/Host and 16 KB body guards remain enforced.

New soccer snapshots use private namespace `soccer-api-v6`; saved keys are unchanged. Roster/player/summary caches last five minutes. Shared summaries coalesce across player requests, with three concurrent fetches, a bounded queue and up to 48 cached responses. History loads finish before player-cache loads begin, preventing nested-cache starvation. Source retrieval times, failures and evidence are exported. No paid price request or automatic scan is started by changing markets.

The v1.18.0 day list can show finished/observed in-progress matches, while advanced market selectors and new scans remain upcoming-only. Additional recorded team statistics and usage recovery are described in [DAILY_RESULTS_DATA.md](DAILY_RESULTS_DATA.md).
