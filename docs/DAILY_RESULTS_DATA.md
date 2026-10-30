# Today's soccer results and richer research · v1.18.0

## Keep today's soccer matches

Open **Soccer → Matches**, choose a playing day, and leave **Match status → All statuses** selected. The list includes today's finished matches, observed in-progress matches, waiting-for-update games and upcoming fixtures. **Finished** narrows the list to final results. Dates use your browser's time zone, including when your local day differs from UTC.

Finished cards show the provider's final score and expandable recorded FT/HT results, shots, corners or possession/passing fields when supplied. Extra-time/shootout scores remain distinct: an observed final score is not automatically a regulation score. Unknown scores remain unavailable. In-progress scores are the last provider observation, not a certified live feed.

Only upcoming scheduled fixtures appear in scan, current-price and advanced-market selectors. Finished-only views disable those actions. **View team history** opens recorded club results. The server continues to reject started fixtures for new goal/winner/player scans and price matching.

Pregame goal reports already loaded in the browser remain available after kickoff. When an exact final fixture matches the original ID, clubs and kickoff, the report can show a historical target hit/miss/push from recorded FT or HT totals. Its generation timestamp must be before kickoff. These are fixed-target statistical comparisons, not sportsbook settlements or proof of profit. Past reports do not remain in qualified shortlists. Save a report in the existing browser Saved view if you want it after a page reload.

Source refreshes can remove or correct results. An unverified future fixture cannot retain a qualified result after a schedule change. No new forecast is generated retrospectively from its known final score.

## API listing contract

`GET /api/v1/soccer/schedule?league=eng.1&days=7` keeps its future-only default for research services.

`GET /api/v1/soccer/schedule?league=eng.1&days=7&includeToday=1&timeZone=America%2FChicago` adds observed matches from the viewer's current local day. `includeToday` accepts `0`/`1`; `timeZone` must be a supported IANA zone and defaults to UTC. Invalid or duplicate parameters fail before data requests. Cache keys include the view mode and zone, and bounds are reapplied when a cache entry is served. Yesterday's completed games leave this day list at local midnight; historical team archives remain available separately.

Listing records include `status` (`scheduled`, `in_progress`, `final`, `awaiting_update`), optional `observedScore`, `statusDetail`, `clock`, separately verified regulation/half-time scores and recorded team statistics. IDs, participants, league, source times and duplicate conflicts remain audited. A waiting pregame status after its listed kickoff is not treated as a future fixture. Schedules are not certified from offline snapshots.

## More recorded fields across sports

| Section | Added/recovered evidence |
| --- | --- |
| NBA | `3PT`/`3PM` composites and made/attempted field goals, threes and free throws; actual zero makes remain valid |
| NFL | `CAR`, `TAR`/`TGT`/`TGTS`, completions, slash/hyphen CMP/ATT, and preserved passing/rushing/receiving context in one game record |
| MLB | Total bases from a complete recorded hits/doubles/triples/home-runs breakdown; additional walks, hit types, batting strikeouts, earned runs and walks allowed where supplied |
| NHL | Goalie shots faced/goals allowed, shifts, power-play points/goals and actual special-team time where recorded |
| Soccer | Additional recorded possession, passing, blocked/off-target shots, saves and offsides; last-ten-match stat coverage appears in goal evidence |

MLB recovery uses `total bases = hits + doubles + 2 × triples + 3 × home runs`. Every component must be supplied, integral and internally possible. Missing components are never assumed zero. Recovered total-base rows expose `derivedFrom`. NBA shooting and NFL completion composites also require valid made/completed counts no higher than their recorded attempts.

Previously, NFL game grouping could retain only the passing category's context and lose carries/targets from later categories. All categories now merge into the same game. Conflicting observations for one opportunity field remove that field; later duplicates cannot silently restore it.

## Recover partial history without stitching providers

If a dedicated NBA/NFL/MLB/NHL player source reports partial history, the loader can check the bounded public ESPN game-log fallback. A complete, non-stale alternative must preserve comparable game counts, recency, actual player identity, opponent validity and stat-category coverage. The selected result is one whole provider history, never a sum of overlapping provider IDs. A failed or weaker alternative leaves the primary's partial label intact.

Exports retain `sourceSelection` with the original/alternative coverage, selection reason and method. This is history-provider recovery; your selected sportsbook/quote source is unchanged. It does not fabricate lines for an exchange that has posted no player props. Optional paid data connections retain their existing behavior.

## Team and workload context

NBA/NFL/MLB/NHL generators request at most two additional team-history resources for the selected teams/opponents when player lines can actually be assessed. Recorded last-5/10/20 scoring/allowed means, actual sample sizes, source times and partial/offline states are attached as `teamContext`. These public history reads request no new sportsbook prices. A history failure stays explicit and does not become an invented opponent adjustment.

The existing opportunity-change review now also uses recorded NBA shot attempts, MLB plate appearances/batters faced, and NHL goalie shots faced when enough observations exist. A recent role change can block qualification; it does not change the probability formula. Historical team scoring, possession and workload context are descriptive, not independent confirmations or fitted injury/lineup adjustments.

Minimum samples, recent missing-stat checks, chronological replay, win/loss/push arithmetic, fees, settlement and quote-age checks remain. Forecasts remain experimental and `calibrated: false`. Prior-day player training and prior-only replay rules still prevent scan-day/future observations from leaking into tests.

Verification includes automated source/parser/model cases, local-day and final-status boundaries, server rejection of past scans, whole-source recovery, context bounds, browser review after kickoff and phone layouts. Live sports-provider coverage and prospective accuracy remain unverified in this cloud environment. The private hosting setup from v1.17.1 remains included.
