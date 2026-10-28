# PogePicks roadmap (updated for v1.9.0)

## Completed in v1.9.0
- Focused workspaces, a simpler research home page, mobile navigation and less visual crowding.
- NBA combo price calculator shared by manual entry, analysis, team research and odds selections.
- Price arithmetic, potential returns and persistent legs, with correlation/source limitations kept explicit.
- Next combo milestones: add league-specific market validation for other sports and obtain actual same-game combo quotes from an authorized provider before labeling any calculated price as a sportsbook offer.

## Completed in v1.8.0
- Recent completed scores and scoring/allowed averages for both teams, across all four leagues.
- Head-to-head score tables, records, combined totals and user-line Over/Under/push summaries.
- Explicit sample, game-type, location, source freshness and partial-coverage labels.
- This release adds historical team context; opponent defensive ratings, pace, availability and calibrated forecasts remain future work.

## Completed in this hotfix
- Direct connection testing with actionable HTTP/credential errors, separate from game-log existence.
- Daily fixture verification with failures clearly disclosed, and genuinely forced refresh of sportsbook event listings.
- Last-completed-game dates and today's confirmed-final player statistics retained for research.

## Next accuracy milestones
1. Provider contracts and replay tests using *real*, safely captured, anonymized API response shapes from each league.
2. Cross-check game results and player IDs against official league box scores, with late statistical corrections and postponed-game handling.
3. Add schedule/box-score source badges, a per-league status page, and configurable refresh cadence within provider quotas.
4. Build out-of-sample calibrated probabilities only after verified historical coverage; show model uncertainty and evaluation results, not guarantees.
5. Introduce a provider failover dashboard and automatic refresh-after-final for athlete game logs.

---

# PogePicks product roadmap
**Updated October 27, 2026 · Current release v1.9.0**

PogePicks should become easier to use **and** statistically more trustworthy. The roadmap below sets intended priorities, not promised release dates. Statistically sound results may show *no edge* and should never be presented as guaranteed wins.

## Guiding rules
1. **Verified source > more data:** don't fabricate or replace unavailable player stats with zero; label simulated examples.
2. **One player, one identity:** resolve ESPN, league, and provider IDs carefully; ambiguous matches fail closed.
3. **Actual completed games only:** separate regular season, postseason, scratched/DNP, abandoned games, and post-game corrections.
4. **No future information in backtests:** only use information knowable at each historical decision time.
5. **Separate three quantities:** historical hit rate, model-estimated probability, and sportsbook break-even probability.
6. **Compare identical contracts:** same athlete, sport, start time, prop statistic, cutoff, Over/Under side, settlement terms, and source timestamp.
7. **Privacy and terms:** no unauthorized scraping or copying proprietary app feeds; keep paid API credentials on the local server.

## Release plan
| Target | Goal | Concrete deliverables | Quality bar before calling it complete |
|---|---|---|---|
| **v1.7.6 — Done** | Rebrand and add an optional authorized provider | PogePicks name; Realtime Sports API key form; player logs with automatic fallback; roadmap; release notes | Existing dashboard passes regression checks; adapter validates sport/team/player and rejects unplayed games |
| **v1.7.10 — Done** | Reliability & visibility | Per-stat coverage, last-game date, synced/stale labeling, safer on-disk fallback and basic identity-field audits | Fixture tests verify rejection and coverage; source access still depends on provider availability |
| **v1.8.0 — Done** | Team matchup research | Completed team scores, scored/allowed averages, H2H history and user-line Over/Under comparisons | Final/identity/score checks, partial-source labels and explicit sample sizes; live ESPN access still needs validation |
| **Future matchup context** | Availability and tempo | Opponent defensive ratings, minutes/snaps/usage, pace, depth chart and licensed player availability | Features tied to dates with no future information and no unsupported accuracy claims |
| **v1.9.0 — Done** | Focused workspaces & NBA combo prices | Task-based navigation, preserved research context, single-play odds imports, manual NBA plays and theoretical combo returns | Validated price math, persistent plays and explicit same-game/source limitations; no modeled joint win probability |
| **Future probabilities** | Defensible probabilities | Time-ordered walk-forward backtests by league/market; training vs test separation; Brier/log-loss, calibration and intervals | Forecast bins demonstrably calibrated on held-out games; publish sample and failure cases; abstain where evidence weak |
| **Future price research** | Bet-price research | Opening/current quotes and timestamps, licensed combo quotes, matching settlement rules and historical line movement | No line comparisons between different props; stale odds excluded or labeled; quote collection lawful and budgeted |
| **Future research history** | Friendly decision workflow | Dashboard presets, prediction performance history, broader accessibility and optional budget tracking | Users can audit evidence and distinguish historical rates, forecasts and market prices |

## Priority order for models
- Start with NBA points/rebounds/assists and NFL receiving/passing yards, then add MLB/NHL once enough verified history exists.
- Track per-game targets and backtest a reasonable baseline *before* building complex ML.
- Evaluate against bookmaker implied probabilities, but only on historical snapshots from before the relevant game.
- Measure both error and calibration, ideally across different seasons and not just the latest five games.
- Factor correlated picks rather than multiply independent hit rates for same-game parlays.
- In early versions, show *insufficient evidence* rather than declaring a precise edge or confidence grade.

## Known gaps and cautions
- **Real Sports (realsports.io):** no verified public developer API; terms restrict automated collection without permission. We do not scrape it. Contact the publisher for permission if a direct integration is desired.
- **Realtime Sports API:** separate third-party service, optional account/API key required; result shape and live network access not verified by our fixture tests. Its free tier has usage limits and it may have different stat/season availability across leagues.
- **Unofficial/public league endpoints:** may change or throttle. Keep CSV as *optional* troubleshooting backup, not the ordinary user flow.
- The Odds API provides quotes, not a validated next-game player-prop prediction.
- PogePicks is a research aid, not a sportsbook or a guarantee of winning. No automatic bets.

## Useful feedback to collect after each update
Test at least two players for each league, report athlete/team name, selected stat, game count, last game date, provider label and any error, without sharing private API keys. Save the results so integration reliability can be measured rather than guessed.

## Follow-up work identified by v1.7.10
- Validate provider-specific athlete IDs against both player and team directories, including trades and duplicate names.
- Add source-specific audit coverage checks (minutes for NBA, snaps NFL, plate appearances MLB, ice time NHL) **only when those fields are available and meaningfully comparable**.
- Persist team and roster snapshots with timestamps, and validate current and historical opponent IDs against schedules.
- Add end-to-end live smoke checks for one real player in each league; fixture tests cannot guarantee public endpoints will work.
- Extend the v1.8.0 automatic team scores with verified non-score team metrics; CSV remains the fallback for those additional metrics.
