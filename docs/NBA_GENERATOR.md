# NBA Pick Generator · v1.21.0

Choose specific roster players and an offered-odds range before a live scan. Unpriced target research and explicit profile source overrides are available; saved fees and settlement checks remain. See [SPORTS_DATA.md](SPORTS_DATA.md) for the shared data services.

Selected-player counts update immediately. More than eight selections blocks the scan until players are removed or the selection is cleared. Saved manual/unpriced scenarios with different targets, opponents, prices or fees remain separate; repeating an identical scenario refreshes its saved entry. The existing eight-report storage limit still applies.

This workspace researches individual NBA points, rebounds, assists and threes lines. It compares exact offered thresholds and prices with verified roster history, displays an experimental statistical estimate and can return an empty shortlist. It always reports `calibrated: false`. It is not an independently validated forecast model or profitable betting strategy.

The same threshold engine now powers the separate NFL Football workspace with explicit football-specific windows and markets; NBA parameters remain as documented below. See [FOOTBALL_API.md](FOOTBALL_API.md). Soccer uses its own goals model, described in [SOCCER.md](SOCCER.md).

The new [daily results and data guide](DAILY_RESULTS_DATA.md) details recovered NBA three-point/shooting volume, whole-source recovery for partial native history, two-resource team context and recorded workload-change review. The chance formula remains the recent/long mixture; source/context additions do not establish prospective accuracy.

## Use the workspace

1. Open **NBA Pick Generator** in the sidebar/mobile menu.
2. In **Scan NBA market**, select **Load verified NBA games** using your existing Odds API connection. Choose a day within the next seven days or leave all days selected, then choose a matchup. Date headings and tipoff times use your device’s time zone; verified games without a posted price-feed event are visible but disabled. Refreshing retains the selected matchup when it still exists in that day. In step 2, choose a market and an individual Price source, such as Polymarket or Polymarket US, or choose several sites. This choice syncs with Line shopping and saves in this browser.
3. Supply fee assumptions. Saved Book profile fees take priority; the optional fallback applies only to books without a saved fee. Blank means unknown. Entering `0` explicitly creates a zero-fee scenario; the app does not certify actual exchange billing or account fees.
4. Select **Find NBA research candidates**. The request loads the chosen market prices and history for at most eight exactly matched roster players. Up to ten exact contracts per player / 80 total are assessed. Requests can consume provider credits; configured optional stats providers have separate billing/request limits.
5. Choose **Best supported chance** (default) or **Best net value**, then inspect each result's historical L5/L10/L20 counts, experimental win scenario, component-rate range, break-even requirement, source timestamps, testing and offered book prices. Changing the priority reorders loaded research locally. The shortlist contains at most one selection per player for that event.
6. Use **All assessed lines → Inspect** to examine other thresholds and reasons for abstention. **Export research evidence** downloads JSON containing observations, model parameters, replay results, quotes and source references, without API keys.

**Manual line research** uses a current roster athlete and actual completed-game history with your supplied line, side, American odds, fee and optional opponent. It assumes full-game statistics including overtime. No sportsbook price or scheduled event is verified in this mode, and it does not contact the odds provider. Public history needs no additional key; an optional configured player-data provider can still incur its own requests. Manual scenarios remain explicitly labeled and do not establish an executable offer.

No scan starts automatically. Identical simultaneous requests share one scan; matching recent results can be reused for up to 60 seconds. The price-request count is an upper bound because the server can also reuse its existing price cache. At most one distinct scan runs at a time. Current-price qualification ends when quotes expire or a game starts. Loaded research stays viewable, while input changes require a new scan. The browser ages results without fetching more odds.

## Player research desk

After a scan, select **+** or **Inspect** beside an assessed line to open the player research view. The charcoal and violet desk keeps the selected line, offered price and experimental estimate separate from historical hit rates. Buttons under the player name switch between that player’s already-assessed lines without requesting new prices. **Back to projections** returns keyboard focus to the original row.

The game log starts with the last ten available stat records. Choose **L5**, **L10**, **L20** or **All loaded**, then filter by home/away venue, head-to-head opponent or minimum recorded minutes. Filters apply before the recent-game limit. Missing minutes or venue do not qualify for the corresponding split. Summary snapshots may retain only twenty chart records; “All loaded” means records in this report, not the player’s entire career.

The chart shows hits, misses and pushes at the saved fixed line. Hover, tap or use left/right arrow keys on a bar to inspect the date, opponent and available recorded minutes/workload. Historical hit rate excludes pushes; the outcome ring counts all three outcomes. Average and median use the displayed sample. Empty samples remain unavailable. These local filters do not recalculate the forecast, change the shortlist or fetch data.

Matchup cards show recorded head-to-head and venue samples. **Defense** shows available full-game opponent team scores, with source and partial/offline labels. Defender assignments, position/shot-zone defense ranks, injury status, potential assists and rebound chances are not supplied by the current feed and are not inferred. Recorded workload is descriptive. The same research view is available for NFL, MLB and NHL lines.

## View picks while a game is underway

After a price-feed scan, **Refresh posted lines · credits may apply** requests fresh quotes for the same matchup, selected players, market, sites, odds limits and fee assumptions. This works for upcoming and verified started games in NBA, NFL, MLB and NHL. It bypasses the price cache and keeps the provider’s original update time; it cannot create a market the provider does not return. If refreshing fails, the previous report remains available with its original quote times. Saved reports and manual/unpriced scenarios do not enable this button.

During-play results remain full-game historical research using records from before verified kickoff. Refreshing a line does not incorporate current player progress, score or remaining time, and started-game prices cannot become qualified live picks. The player refresh button is manual; soccer has a separate opt-in visible-page live-price refresh control.

Load verified games to include in-progress games from the last 24 hours alongside the next seven days. Finished, cancelled and postponed games are excluded from new scans. When the feed still supplies player lines, **Research full-game lines** assesses them against completed history before kickoff. Original price times remain visible. These are full-game historical scenarios, without live score, player progress or remaining-time adjustments; they cannot enter the current-price shortlist.

Games without feed prices are selectable too. **Research a player target** opens unpriced manual research with the home roster and opponent selected. Choose a player, statistic, direction and target. No price lookup occurs just by opening this path. Public game lists also work without an odds key.

Successful scans are saved under **Saved player picks on this device**. Reopen a snapshot after kickoff or a page reload. Up to eight recent reports share a bounded browser store; older reports can be evicted. Very large scans save a clearly labeled summary without the full per-game training/replay arrays; displayed estimates, chart records and aggregate testing remain intact. Browser storage can be unavailable or cleared, and reports do not transfer between devices. Export important research. Background schedule updates never erase a loaded report or request new prices. Saved estimates retain their original observations and do not update into live forecasts.

## Choose players and odds before scanning

Expand **Choose players & odds range (optional)**, then **Load players for this matchup**. This requests only the two public rosters. Select up to eight players; an empty selection keeps the existing first-eight matched-player bound. Set optional **Minimum odds / Maximum odds** in American format. Payout ordering is -150, -110, +100, +200; -100 and +100 are equivalent. The server filters the actual offered prices and contracts before loading selected-player histories and constructing the shortlist. A book's quote outside the range cannot become the selected price. The report/export retains `selection` and exclusion counts. Missing matches produce a scan-choice explanation instead of broadening the request.

API live requests additionally accept `players: ["espn:ACTUAL_ID"]`, `minOdds`, `maxOdds` and `useProfile` (boolean, default true). IDs must come from the two verified rosters. `useProfile: false` explicitly ignores only the profile's site restrictions; saved fee assumptions and settlement preferences still apply. The recovery button selects this override visibly without editing the saved profile. No selection change requests prices until the form is submitted.

Under **Manual line research**, check **Research this target without a price** to evaluate history without entering odds/fees. API `mode: "history"` uses the normal team/player/market/line/side/basis fields, with no price or commission. `shortlist` stays empty, price/value fields stay null, and sufficiently supported statistics can appear as unpriced research. It does not verify a scheduled appearance, executable offer or betting edge.

## Filter All assessed lines

The projection table opens after a scan and the configuration folds away. Use **Change game / sources** to edit the inputs. Select **+** or **Inspect** to open its full evidence. Historical rate cells show decided-game denominators and missing samples. Filter by the player’s team, player/site text, minimum/maximum American odds, minimum/maximum experimental probability, or evidence status. Sort by probability, offered payout or player name. **Clear filters** restores the full report ordered by evidence rank. The original assessment order remains a sort choice. The count always shows visible lines versus all assessed lines; an invalid range explains what to change. A filter change clears the old inspector, so evidence always belongs to a visible choice.

American price bounds compare equivalent payouts: -100 and +100 are the same price. Enter valid prices at or beyond ±100. Probability bounds are percentages from 0–100; missing/limited-data estimates are excluded whenever a bound is present, including a zero lower bound. These show experimental joint win scenarios, with pushes excluded from wins; they are not calibrated future chances. The shortlist and full-report export do not change when you filter. No filter action contacts a provider. Candidate-only views exclude expired prices, and expiry is reflected in the table and inspector.

## Named price sources and coverage

All selected-site prices use the existing **The Odds API** feed. There is no direct Polymarket account connection. Polymarket and Polymarket US remain separate provider IDs (`polymarket` and `polymarket_us`). The API accepts `books: "custom:polymarket"` or a comma-separated list of up to ten supported IDs. Source changes do not fetch prices or start scans.

The active Book profile can restrict available sites. A fully excluded explicit selection returns `409 SOURCE_PROFILE_CONFLICT` before a price lookup. Partial overlap restricts the upstream request to the intersection and explains the effective selection. Unexpected upstream sites are excluded. Each report includes `sourceDetails` with requested/effective sites, returned IDs and missing named sources.

If the selected site returns no eligible player lines, the scan does not fetch player rosters or histories. It explains the gap and offers **Try team moneylines in Line shopping**. This action selects the moneyline market without fetching paid prices. Select **Get current odds** when ready. Changing a source, profile, fees or settlement settings clears old results; a pending response from earlier settings is discarded.

## What the model estimates

`nba-threshold-mixture-v4` combines recent and longer fixed-line threshold estimates. It uses up to 200 available stat records from the previous 730 days, restricted to calendar dates before the earlier of scan time and verified kickoff. Explicit nonfinal and nonappearance records are excluded. This conservative date cutoff avoids treating ambiguous same-day records as previously available information. Its components use the latest 20 and 40 available records for the selected statistic, with weights learned from earlier-game forecast log loss. The recent component stays between 25% and 75%; both overlapping histories remain represented. See [the three-update model notes](MODEL_UPDATES.md) for assumptions and verification limits.

Within each component, for wins `W` and losses `L` at the exact line/side, it estimates the conditional chance of winning when there is no push:

```text
p = (W + 2) / (W + L + 4)
```

The Beta(2,2) prior shrinks small samples toward 50%. Each component's 95% rate interval is calculated from Beta(W+2,L+2). The displayed range spans both component intervals; it is neither an exact mixture-posterior interval nor a calibrated future-game confidence interval. Historical hit rates remain separately labeled. Missing values are excluded, real zeroes are retained, conflicting IDs/values/opponent/venue records are excluded, and unsupported statistics are rejected.

Half-point lines have no modeled push. Within each component, an integer threshold uses a Dirichlet(2,2,1) win/loss/push scenario:

```text
push chance = (pushes + 1) / (recorded games + 5)
win chance  = (1 - push chance) * p
loss chance = (1 - push chance) * (1 - p)
```

The final win, loss and push scenarios are the learned-weight averages of the components. The final conditional rate is blended win divided by one minus blended push. This is not an average of conditional rates when component push rates differ. All-push history publishes no decided-outcome forecast and cannot qualify.

With decimal price `D` and supplied winning-profit commission `F` percent:

```text
profit on a winning $1 stake = (D - 1) * (1 - F/100)
break-even conditional rate = 1 / (1 + winning profit)
model return per $1 = (1 - push chance) * (p * winning profit - (1 - p))
```

For example, -110 with a zero-fee assumption breaks even at approximately 52.4% of decided outcomes. The model return uses blended conditional and push rates and is a scenario calculation, not measured future profit. Conservative component calculations substitute each component's lower rate bound and its own push rate; the weaker return is retained. Unknown fees remain unranked for net value. The selected payout is the best among quotes with supplied assumptions for the exact event/player/market/side/line and compatible recorded terms. Unknown-fee offers may have a different actual net value.

Complete fresh same-book Over/Under pairs can also supply a price-derived no-vig estimate as context. That estimate is not used as the player model's prior or training target.

## Learning the recent/long blend

For each historical date, fit the two component forecasts using only earlier dates. Their observed win/push/loss log losses teach the blend for later dates. Start at 50/50, use the last 30 earlier tested outcomes, and apply `recentWeight = clamp(1 / (1 + exp(0.5 * sum(recentLoss - longLoss))), 0.25, 0.75)`. Score every game on a date before updating weights, so same-day outcomes cannot teach one another. The forecast shown today and each replay prediction use this identical procedure. The exported weight, component weights, training dates and learning settings make the calculation inspectable.

The replay now also exports a three-outcome Brier score including pushes, with an expanding-history benchmark. This score has a different scale from the binary decided-outcome Brier score. Synthetic stable/changing-rate regression sequences improve over the former fixed blend on held-out predictions; this is an implementation check, not independent real-world calibration. Existing uncertainty, minimum-sample, role-change and qualification checks remain.

## Evidence and ranking

The displayed main estimate is the blended joint win scenario. Each horizon needs at least 15 decided outcomes, and the longer window needs 30. Each component's fee-adjusted lower-bound return must be positive, alongside the conservative combined-rate check. Integer-line calculations use the respective component push scenario. These are overlapping model windows, not independent confirmations.

A difference above 15 percentage points between the 20/40-game point estimates produces an abstention. Each historical replay prediction now includes an expanding-history Beta(2,2) benchmark trained only on strictly earlier dates. On the latest 20 replay outcomes, the model must have Brier score at most 0.250 and no more than 0.020 above that benchmark (when at least ten outcomes exist). The report exports both scores and up to three recent ten-outcome summaries. These engineering thresholds were not selected through an external accuracy study.

**Best supported chance** sorts qualifying lines by the weaker component's lower joint win scenario, then the blended win estimate and net value. **Best net value** sorts by the weaker fee-adjusted lower-bound return, then expected return. Both retain one selection per player. Each shortlisted line exports an `assessment` with its evidence rank and criterion. `posteriorSupport` is the smaller modeled posterior mass above the fee-adjusted break-even rate across the two horizons; it is not the chance of winning the next game. Unknown fees, missing data and stale quotes still block qualification.

This strengthens the stated evidence screens. It does not provide prospective calibration or prove better real-world accuracy/profitability. Current-line selection and overlapping historical samples still limit interpretation. Frozen pregame predictions, synchronized historical prices and held-out outcomes remain required for those claims.

## Testing and abstention

Chronological replay uses the same recent/long mixture to predict each historical decided result from strictly earlier calendar dates, using at most 40 prior records after an initial 20-decided-game training sample. Same-day outcomes never train each other. The report includes Brier score, log loss, forecast bins and individual replay predictions. It replays **today's unchanged line**; it has no historical sportsbook prices, historical availability snapshots or historical betting-profit validation. A neutral 50% forecast has Brier score 0.250. Beating that benchmark does not establish an edge over bookmakers.

An experimental candidate requires all of these checks:

- At least 30 decided games in the latest 40 available stat records, and at least ten chronological replay outcomes.
- A recorded appearance within 14 days, and Brier score no worse than the neutral 0.250 benchmark.
- At least 80% selected-stat coverage across loaded game records. The app does not turn missing stats into zeroes.
- No unresolved conflicting records; no stale/partial/retained history or stale roster identity.
- No observed minutes shift over 25% when enough real minutes records exist. Missing minutes are disclosed as unavailable context; no fabricated adjustment is made.
- Supplied fee assumptions and positive model return even at both the base and robust 20/40-game lower model-rate bounds.
- For live scans, a uniquely matched player, a verified future NBA event and fresh known quote times no older than 20 minutes.
- Compatible known settlement terms. Regulation-only/overtime-excluded records, and non-refund integer-line push policies, do not match this model. Strict rule mode additionally requires a current reviewed policy. Otherwise full-game/overtime assumptions remain visible and provisional.

These thresholds are engineering screening choices, not empirically proven safety/accuracy guarantees. The returned candidate remains experimental even when it passes every check. H2H and home/away histories are displayed as context and are not silently fitted as predictive adjustments. Screening many lines introduces selection bias. Injury status, current lineups, next-game minutes, pace and joint pick probabilities remain unverified.

## Text and charts

**Settings & connections → Text size** saves Comfortable/Large in this browser. Main labels, controls, tables and notes use larger responsive type. Long buttons wrap within phone screens.

Performance charts show actual value labels, distinct hit/miss/push colors, a clearly labeled target, dates and opponents. Long histories scroll horizontally while labels retain their size. Focus a chart bar/dot and use Left/Right, or tap/hover it, to read its recorded details. Each chart has a single keyboard tab stop with arrow navigation. Quote-history charts show a single observation when that is all the data available, preserve real timestamps, and leave gaps over 30 minutes unconnected.

## Local API and verification

`POST /api/nba-generator` accepts JSON with either a bounded live request or a manual scenario. It uses the existing local Host/Origin restrictions and accepts at most 16 KB of request data. The client cannot supply fabricated player history. Internal source errors and credential values are not exported. Malformed saved research preferences are preserved and reported separately from source outages.

```json
{
  "mode": "live",
  "eventId": "a_verified_provider_event_id",
  "market": "player_points",
  "books": "us",
  "ranking": "chance",
  "limit": 3,
  "fallbackCommission": 0
}
```

Optional `ranking` accepts `chance` (default) or `value`. Manual requests use `mode: "manual"`, `team`, an actual roster `playerId`, one supported `market`, numeric `line` and `price`, `side`, `commission`, optional `opponent`, and `basis: "full_game_including_overtime"`. No credentials belong in this JSON.

Automated checks cover beta calculations, push/fee math, chronology, evidence replay, small samples, stale history/quotes, sparse coverage, identity matching, resource bounds, strict terms, origin guards, exports, text preference persistence, chart navigation and phone layouts. Provider-shaped fixtures exercise positive and abstention paths; they do not certify live NBA accuracy, provider availability, probability calibration or profitability. Those require real, time-stamped out-of-sample evaluation across players and seasons.

Release verification is recorded in CHANGELOG.md. Fixture-backed checks cover named-source filtering, profile conflicts, unavailable player props and guided/mobile workflows. The cloud outbound policy prevents live provider verification here; source coverage and real-world model calibration remain unverified.
