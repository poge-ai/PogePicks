# Soccer goals and markets · v1.21.0

**UEFA Champions League** is available under **Europe** in the competition selector. It uses ESPN’s `uefa.champions` fixtures and club history and The Odds API’s `soccer_uefa_champs_league` totals when prices are explicitly requested. No odds key is needed for fixture/history research. There are eight competition presets.

New UCL **Goals** scans default to **UCL + domestic form when needed**. If fewer than 40 recorded FT or HT results are available across the two cup seasons, the service checks national top-division directories in bounded batches. A club must match the exact ESPN team ID in one directory; a same-name club with a different ID, an ambiguous affiliation or a failed lookup cannot fill its sample. Established club IDs from England, Germany and other supported European domestic sources can contribute completed, prior-date matches.

Domestic histories load through their own competition APIs, with existing regulation-score, archive cross-check and recorded-summary checks. Games keep their actual competition IDs. Duplicate or contradictory records are audited, future/in-progress matches cannot train the model, and missing half-time scores are never inferred from full-time goals. The existing ten-period-result, three-venue-game, 80% coverage and prior-only replay requirements remain.

Cards and exports identify each club’s UCL/domestic contribution in the latest 20-fixture coverage window and retain source times, offline/partial flags and the chosen history policy. Combining competitions assumes the club’s domestic form is informative; opponent and league strength differ, and no strength adjustment or prospective UCL calibration is claimed. Enough real records can make an estimate available without making it a qualified pick.

Choose **Champions League only** for the former cup-only behavior. Changing this choice does not request prices; submit a new scan to apply it. Old saved snapshots keep their original observations and policy. Team archives and the Winner/Team shots/Players workflows remain competition-specific. New goal scans need no odds key. Domestic source outages, missing identity matches or inadequate period data can still produce “Limited data.”

FT means 90 minutes plus stoppage time. Recorded first/second-half scores may recover regulation results from a knockout match that went to extra time or penalties; aggregate final scores alone cannot do so. HT prices are not inferred, and live provider availability remains unverified.

If a fixture refresh fails, already-loaded research remains visible with a fixture-unverified label and its original times. Unverified fixtures leave current shortlists and new scan controls until a successful refresh. Match-status filters preserve research while detaching any price whose selected fixture changed.

Club aliases, partially missing seasons and historical opponent identities now join correctly. Recent missing recorded HT/team statistics use verified shared match summaries. Named-club coverage and local FT/HT/availability filters explain remaining limits. See [SPORTS_DATA.md](SPORTS_DATA.md) for the shared data services.

This workspace researches match goals using recorded results. Its amber/teal cards take inspiration from the supplied mobile reference, with PogePicks branding and independently implemented calculations. It does not reproduce the reference site's proprietary model or its confidence scores.

The Signals view now has compact **Goals / Winner / Team shots / Players** controls. Goal-only ranking/filter controls hide in the other markets. See [SOCCER_MARKETS.md](SOCCER_MARKETS.md) for three-way match results, actual shot statistics, recorded player appearances/minutes, source limits and the additional API routes. The existing goal workflow below remains included.

See [today’s results and richer evidence](DAILY_RESULTS_DATA.md) for finished-match cards, retained pregame goal reports, read-only historical outcomes, additional recorded stat fields and upcoming-only scan controls. The API’s future-only default is preserved; `includeToday=1&timeZone=America/Chicago` requests the extended day list.

## Research games during play

Enable **Include games in progress** to select verified ongoing fixtures, including games that crossed UTC midnight within the last 24 hours. This only refreshes the public fixture list; it does not request prices. Upcoming-only scanning remains the default. Finished, postponed, cancelled and unverified-status fixtures cannot be opened as new scans.

Choose **Research in-progress match** or a specific target in Signals. Goals, Winner, Team shots and Players can scan during play. The report keeps the actual kickoff and generation time, but training stops before kickoff. Its full-game estimate ignores the current score, player progress and elapsed/remaining time. It is labeled historical research and cannot qualify for the current-price shortlist. It is not a remaining-game forecast, and a during-play scan is not later presented as a pregame pick that won.

**Refresh posted live lines** explicitly requests the provider’s latest FT thresholds/prices and bypasses the price cache. Quote timestamps are the provider’s original times; a refresh may return the same timestamp, an empty market or an access error. Choose a returned price and Analyze to assess that exact line. Existing reports retain their old lines, prices and observation times until you request a new scan. Provider plans and in-play coverage vary; no missing prices are invented.

Optionally enable **Refresh live posted lines every 60 seconds**. This may use provider credits. It only polls while the selected fixture is in progress and the visible Soccer goal Signals view is open. It pauses on other tabs/workspaces or when the page is hidden, stops when the fixture becomes unavailable, and turns off after a failed automatic request or a game/source change. Reloading does not resume it. It refreshes the price table, not the model or saved reports.

API callers can pass `includeInProgress: true` to `/api/soccer-research` or `/api/soccer-market-research`. `GET /api/soccer-prices?league=eng.1&eventId=ACTUAL_ID&includeInProgress=1&refresh=1` requests posted in-play lines; `/api/v1/soccer/schedule` supports `includeInProgress=1`. Default schedule reads remain future-only. During-play reports export `researchOnly: true`, the pre-kickoff `modelAsOf`, the actual `generatedAt`, original quote times and `eligible: false`.

Run `npm run test:inplay-browser` for the fixture-backed desktop/mobile check of scanning, line changes, automatic-refresh pausing and refresh-failure recovery. This verifies application behavior, not live provider coverage or calibrated in-play accuracy.

## Use the four views

1. Open **Soccer Over/Under** from the sidebar, sport shortcut or **Soccer** phone tab. Select a competition and playing day. Today’s finished/observed in-progress matches remain visible alongside the next seven days of scheduled fixtures. Choose Match status to filter; current-day bounds use the browser’s time zone.
2. In **Matches**, choose **Analyze match** for six default lines: both sides of FT 2.5, HT 1.5 and HT 0.5. **Scan next 6 matches** explicitly assesses at most six fixtures from the current day selection.
3. In **Signals**, compare the model estimate with observed current-season and recent-five-per-team rates and recorded-score coverage. The top list keeps one selection per fixture and separates qualified price scenarios from signals whose prices are not qualified. Choose **Best supported chance** or **Best net value** to reorder loaded results locally; unpriced signals cannot become value offers. **Show evidence-aligned signals only** filters locally. **Inspect** opens the corresponding reasons, predictive assumptions, chronological proxy checks, source times and sample sizes.
4. Open **Choose a match and exact goal line** to select FT/HT, a threshold and side. Manual American odds and profit commission are optional assumptions. Blank fees mean unknown; `0` explicitly assumes zero commission.
5. **Save research** stores a dated snapshot in this browser, up to 30 cards. **Saved** allows review/removal. These records are not refreshed offers and do not sync between devices. **Export soccer evidence** downloads the loaded assessment as JSON without credentials.
6. **Teams** shows only clubs whose records were loaded. Choose a club and **Load team archive** to inspect actual FT/HT scores. Presets compare HT 0.5, HT 1.5 and FT 2.5. The table reports observed Over rates, games and mean goals for/against, not a proprietary balanced score.

FT means regulation 90 minutes plus stoppage, excluding extra time and shootouts. HT means the first half plus stoppage. Half-time estimates require recorded first-period scores; full-time goals never stand in for missing half-time evidence. Quarter-goal settlement, Asian totals and live-match forecasting are outside this release. Recorded player targets are available through the Players submarket.

## Competition coverage

| Preset | API league key |
| --- | --- |
| England · Premier League | `eng.1` |
| Spain · La Liga | `esp.1` |
| Germany · Bundesliga | `ger.1` |
| Italy · Serie A | `ita.1` |
| France · Ligue 1 | `fra.1` |
| USA · MLS | `usa.1` |
| Brazil · Serie A | `bra.1` |

Public ESPN directories, scoreboards and team schedules are unofficial, attributed sources and need no additional key. Their competition/season/half-time coverage can vary or fail. The app does not claim every club or fixture has usable history. Other competitions are excluded from a selected league's fit when their source identity identifies them. New presets are not a promise of live feed validation.

## Coverage recovery and filters

Archive joins include explicit club aliases such as Espanol/Espanyol. Verified historical fixture opponents extend the current directory for relegated-club matches. Archives may fill missing matches inside an otherwise loaded season, retaining day-only precision and source times. Exact club/date/final-score agreement is required for backfilling fields; ambiguous nearby dates are not duplicated and conflicting scores are excluded.

The API requests at most twenty recent missing-data ESPN match summaries per team. These share a three-request concurrency bound and a five-minute cache across clubs/player research. Header event ID, home/away IDs, date, final status and regulation scores must match before recorded half-time/team statistics are merged. Missing fields remain missing; no HT score is calculated from an FT score. Summary outages do not invalidate otherwise verified FT scores; their missing period/stat coverage remains visible.

Goal cards show each named club's actual period-score counts. **Show period** and **Data coverage** filter the loaded report locally, making complete FT research available when HT data is insufficient. **Refresh selected match history** requests a new public-history scan subject to existing cache cooldowns; it makes no sportsbook-price request. Inspecting a ranked signal resets result filters so its card is always reachable. Failed minimum history, venue, latest-five or source checks remain reasons for abstention.

The team-history API includes `coverage` with recent available/FT/HT counts, summary requests, recorded HT additions and unavailable requests. Goal exports include `periodCoverage` per club, the declared `parameters.coverageWindow: 20`, and both source coverage records. The underlying goals formula and minimum sample/replay rules remain experimental.

## Goal model

`soccer-venue-gamma-poisson-v2` uses at most 40 recorded results per team and fits the latest 20 results with scores for the selected period. For each team, it calculates overall goals for/against, with two weak prior exposures (one goal per exposure for FT, half a goal for HT). It blends the latest ten matching-venue matches toward that overall rate with five pseudo-game exposures:

```text
venue rate = (matching-venue goal sum + 5 × overall prior-adjusted rate)
             / (matching-venue games + 5)
λ home = average(home attack at home, away defence away)
λ away = average(away attack away, home defence at home)
mean total goal rate = λ home + λ away
```

Each fitted rate also has a Gamma approximation with variance `shape / exposure²`. The total-rate variance is one quarter of the sum of the four attack/defence rate variances. Moment matching gives a Gamma total rate and a Gamma-Poisson (negative-binomial) predictive goal distribution. Summing below/above the exact line gives Under/Over probability, retaining an exact-goal push for whole-number lines. This extends the original fixed-rate Poisson calculation to include parameter uncertainty; it does not account for all covariance, opponent, lineup or future-condition uncertainty. See [MODEL_UPDATES.md](MODEL_UPDATES.md).

These are modeled rates, not official provider xG. Gamma rate approximations, independent rate components and representative historical samples are assumptions; the model has no verified injuries, lineups, weather, red cards or in-play adjustments.

An estimate needs at least ten recorded period results and three matching-venue games for each club, plus at least 80% period-score coverage for each club’s latest twenty fixtures. The displayed combined coverage deduplicates shared fixtures. At least four of each club's latest five appearances must have the selected period's actual score. Conflicting shared match records and provider IDs mapped to incompatible fixtures are excluded. Missing data, offline/partial sources or a club without an appearance in 21 days block evidence qualification. A model estimate can be displayed while its reasons still prevent qualification.

Chronological team-total proxy replay holds out up to twelve matches per club, fitting only earlier calendar dates with at least ten period records and three venue records. Shared fixtures count once. At least six decided proxy outcomes are required; Brier must be at most 0.250 and no more than 0.020 worse than the fixed-rate Poisson proxy baseline. This tests a historical team-total approximation at today's selected line, not the full opponent-adjusted fixture forecast, historical prices or betting profitability. Exact predictions and training cutoffs are exported.

**Evidence aligned** means the model side probability is at least 60%, both clubs' recent 20-record rates support the side at least 50%, and the deduplicated current-season and recent-five-per-team rates also support it at least 50%. Shared meetings count once in the combined season/recent sample. These screens are engineering choices, not calibrated confidence percentages or independent confirmations.

With a supplied price and known commission assumption, the app calculates a push-aware return scenario. It also tests the weaker 2.5th-percentile Beta(2,2)-adjusted historical rate across the two clubs. Both returns must be positive to qualify a price scenario. This historical stress check is not a confidence interval for the predictive forecast. Manual scenarios stay labeled; only a matched feed offer can be labeled a priced research candidate. Forecast calibration and betting profitability have not been established.

## Full-time price lookup

Expand **Compare current full-time prices**, choose named sites and select **Get full-time prices**. This explicitly uses the existing saved Odds API connection; provider credits may apply. Polymarket and Polymarket US remain distinct selections with source-dependent coverage.

The app requires a unique feed match for both club names and kickoff within 30 minutes, then checks the returned event again. Only fresh whole/half-goal FT totals from the selected sources and allowed active profile are offered. No alternate fixture or sportsbook is substituted. Choose **Research this price**, then **Analyze selected match** to recheck that exact offer. Saved profile fees take priority over manual commission assumptions. Strict settlement mode blocks feed candidates until soccer terms have a supported review workflow; standard 90-minute settlement remains provisional otherwise.

An offer must still match competition, fixture, period, line and side. Quotes older than 20 minutes, rescheduled fixtures and started games cannot qualify. Half-time prices are not invented from FT offers. Changing model inputs, sources or research settings clears attached offers/results. Game checks and local filters never request prices or start scans.

## API, caching and storage

| Route | Purpose |
| --- | --- |
| `GET /api/v1/soccer` | Endpoint discovery |
| `GET /api/v1/soccer/leagues` | Supported presets |
| `GET /api/v1/soccer/teams?league=eng.1` | Club IDs such as `espn:team:359` |
| `GET /api/v1/soccer/schedule?league=eng.1&days=7` | Future fixtures with `espn:game:` IDs |
| `GET /api/v1/soccer/teams/espn:team:359/games?league=eng.1` | Two seasons of completed regulation/recorded HT results |
| `GET /api/v1/soccer/status` | Local source/cache diagnostics |
| `GET /api/v1/soccer/openapi.json` | OpenAPI guide |
| `POST /api/soccer-research` | Explicit model scan; server-loaded history only |
| `GET /api/soccer-prices?league=eng.1&eventId=ACTUAL_ID&books=us` | Explicit FT price lookup |

Use an actual fixture ID returned by the schedule. Research JSON accepts `league`, either `eventId` or 1–6 unique `eventIds`, optional `period`, `line`, `side`, `price`, `commission`, `ranking` (`chance` or `value`) and a server-returned `offerId`. A feed offer requires one exact fixture and contract. Reports include the chosen priority, a qualified-price `shortlist` and evidence-ready `leaders` with one selection per fixture. Started matches/expired quotes are excluded from both top lists. Unknown/duplicate query parameters and invented client-history fields are rejected. Local Host/Origin and 16 KB JSON guards apply to model scans.

Directories cache for 30 minutes, schedules for one minute and histories for five minutes. A seven-day source load reads ten UTC scoreboard dates in batches of four to cover boundary dates, then filters to the exact forward window. Visible soccer game checks can repeat this load each minute; pause them with the shared update control. Team histories request two seasons. Identical pending resource loads share results; requests have four active resource slots and a 24-resource queue cap, cooldown and failure backoff.

Validated private snapshots live in the account configuration folder under `soccer-api-v6`, separate from credentials. History can fall back to an age-bounded snapshot (up to seven days) when a valid competition directory is available, retaining original timestamps and an offline label. Failed directories/schedules are not certified through an offline fallback. Each store is capped at 128 files / 64 MB, with 4 MB per file. Saved cards are browser snapshots and separate from these server caches.

Fixture-backed automated checks cover probability math, missing HT, score conflicts, extra time, identities, outages, explicit source requests, expiry, storage, reload races and mobile layouts. This cloud's network policy prevents live provider validation; real-world coverage, prediction accuracy and calibration remain unverified.

## v1.14.1 cross-source result coverage

ESPN remains the directory and verified upcoming-fixture source. Completed history additionally reads two seasons from openfootball's CC0 JSON datasets and, for the five European presets, Football-Data.co.uk's published result CSVs. These are goal-result sources, not xG, lineup or injury providers. Archive requests share an hour-long cache per competition/season/source; failures back off for one minute. Two clubs requesting the same files share the downloads. Source downloads are fixed URLs, capped at 4 MB with a 10-second timeout.

For a match already in ESPN history, a secondary record must match unambiguous canonical clubs, the same calendar date and the regulation FT score before a missing HT score is filled. Native or secondary FT/HT disagreement excludes that match and marks the API response partial. Duplicate provider IDs for the same match cannot inflate season, recent or model samples. Supplemental outages do not erase valid ESPN evidence; their unavailable state remains visible.

For a season without native records, known club IDs can be mapped to recorded archive results. These records have `archive:` IDs, `datePrecision: "day"`, the actual source date and source attribution. Their ISO midnight is only a day-index representation, not a claimed kickoff. Team archives display **kickoff not supplied**; these records never become verified future fixtures. If no usable team records can be mapped, coverage stays incomplete.

Source details include retrieval time and the latest recorded date (`dataThrough`). The openfootball files inspected on October 30, 2026 ended on September 20; this is useful historical backfill, not verified current coverage. An appearance older than 21 days blocks evidence qualification even if the file was downloaded moments ago. The Football-Data.co.uk parser is tested against its published result-column format and fixtures; current live access could not be checked under this cloud's network policy.

**FotMob:** a link is provided for the user's own additional research. No FotMob content, xG or lineup data is loaded into these estimates. worldfootballR documents removal of its FotMob integration following a terms change, and the current cloud policy does not permit live FotMob access. Direct access would need a permitted, supported integration rather than an assumed public feed. See [DATA_SOURCES.md](DATA_SOURCES.md) for references and verification scope.
