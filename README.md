# PogePicks v1.9.1 — Price & market intelligence

Close the previous server, extract the v1.9.1 project into a new folder, copy your private `.env` if you use provider keys, and launch `start-windows.bat` or `npm start`. There are no new package dependencies.

## Team prices and better comparisons

In **Live odds explorer**, choose **Team moneyline**, **Game total**, **Spread/Run line/Puck line**, or a player prop. NBA/NFL totals use points, MLB totals use runs, and NHL totals use goals. Prices are still supplied by your own The Odds API account; availability depends on the selected providers and plan.

**More team history:** Team scores & H2H can now request 2, 3 or 5 seasons. Requests run in small batches; missing seasons/stages stay explicit. A larger historical sample can include changed rosters and does not by itself establish better predictive accuracy.

Known timestamps no older than 20 minutes are required by default. Old/unknown individual quotes are removed **before** the best price is selected; a fresh second-best book can still be shown. Uncheck the freshness requirement to inspect older/unknown snapshots, whose availability is unverified. Quote ages update locally without background provider calls.

Price rankings compare the same event, market, selection, exact line and settlement outcome set. Two-way and three-way moneylines remain separate. A “best threshold at this price” badge compares returned thresholds only at the same offered American odds; different lines at different prices are not declared a predictive edge. Verify book-specific overtime, regulation, void, tie and exchange-fee rules.

These are quoted gross prices. Exchange commission, liquidity limits, personalized limits and other account-specific fees are not netted out unless already reflected in the provider's price.

**No-vig fair prices** use proportional margin removal from complete outcomes at one book. Totals/props require Over and Under at the same line; spreads require opposite handicaps for the two teams; moneylines include every expected outcome, including Draw for a three-way set. Missing, stale/unknown or more than two minutes apart quotes do not generate a fair estimate. The summary averages eligible per-book probabilities, while details show each book's fair price and overround. These are price-derived market estimates, not forecasts.

Open **Sportsbook & market mapping** to inspect returned provider IDs, market keys, coverage and timestamps. Requested books that returned no data are not advertised as available. NBA two-way moneylines, totals and spreads can be added to the existing combo builder.

## Observed line movement

Open **Observed line movement** after fetching odds. Each series keeps the book, event, market, selection and settlement type separate while tracking changes to its line and price. The first and latest **locally observed** values, a chart and CSV export are available. Gaps over 30 minutes are not connected on the chart.

Collection starts with quotes fetched by this app. It does not infer earlier quotes, sportsbook opening/closing prices or gaps. Paid historical backfill is not included. Each forced **Get current odds** request can consume provider credits; filters and history reads do not. Cached responses do not become new historical observations. Records survive server restarts in ignored `.cache/market-history/`, bounded to 30 days, 2,400 records per event-market and 100 event-market files. `POGEPICKS_HISTORY_DIR` can select another local directory.

## Automation and next steps

See [the automated-betting feasibility assessment](docs/AUTOMATED_BETTING.md) for official API evidence, prerequisites and a paper-first approach. This version retrieves prices and calculates research outputs; it does not place real-money orders. The roadmap now contains [six additional initiatives](ROADMAP.md#six-new-initiatives-after-v191).

Validation uses provider-shaped fixtures and browser checks. Actual provider access, quote accuracy and execution eligibility have not been live-certified. Run `npm test` for automated verification.

## Previous release: v1.9.0 — Focused workspaces & NBA combo builder

Close the previous server, extract the v1.9.0 project to a new folder, copy your private `.env` if you use optional keys, and run `start-windows.bat` on Windows or `npm start` from the folder. Confirm **v1.9.0**. Node LTS is recommended; no packages or frontend build are needed.

## A calmer workspace

The sidebar and workspace dropdown now show one task at a time: overview, player/team analysis, team scores, deeper research, odds, saved research, settings, CSV import and roadmap. Switching views preserves selections and loaded data. Browser Back/Forward and section links still work. Optional player-provider setup lives in **Settings & connections**; source audits and detailed explanations can be expanded when needed.

## Build an NBA combo

1. Open **Combo builder**, then **+ Add play**, or prepare a supported NBA line from the analyzer or Team scores & H2H.
2. Enter a player/team, market, side, line and actual American odds. Add a game/date label to identify the intended game. Prices must be at least +100 or at most −100; no price is invented for research selections.
3. Alternatively, load NBA prices in **Live odds explorer** and use **+ Over/Under to combo** or **+ Combo** in the best-price table. The selected quote retains its event, book and update time.
4. Add at least two different plays (up to ten). Repeated same-player/team markets for the same or an unverified game are rejected, including duplicate sides or alternate lines. Different NBA markets and games can be combined.
5. Enter a hypothetical USD stake. The builder displays combined American/decimal prices, price-implied break-even, total return including stake, and net profit excluding stake. Edit a leg's price, remove a play, clear the combo or copy a summary. Price edits become manual prices rather than retaining a provider quote label.

The combo saves in this browser, without keys or an account. The pilot accepts NBA plays only, while its shared play format is ready for later league expansion. Manual entry works without an API key. Existing analysis and team research still support all four leagues.

**Calculation limits:** combined decimal price is the product of the entered single-play decimal prices. This is a theoretical price calculation, not a book's parlay quote or a calibrated win probability. Same-game/related selections may be repriced or rejected. Mixed-book prices may not be available together at one book. The builder flags these limitations and stale/unknown quote times. Historical hit rates never determine the leg prices or a combo win probability.

Run `npm test` for the automated suite. Browser validation uses simulated provider responses; live provider access and real sportsbook combo pricing have not been certified.

## Previous release: v1.8.0 — Team scores & head-to-head

## Start v1.8.0

1. Close the previous server window and extract `PogePicks v1.8.0.zip` to a new folder.
2. Keep your private `.env` file: copy it from the previous folder if you used optional provider keys. No key is required for team scores.
3. On Windows, double-click `start-windows.bat`. On Mac/Linux run `sh start-mac-linux.sh`, or run `npm start` from the project folder.
4. Confirm **v1.8.0** in the dashboard. Leave the server terminal open.

Node.js 18+ is required; Node.js LTS is recommended. There are no npm package dependencies or build steps. Run `npm test` for the automated suite.

## Team scores & head-to-head

- Choose NBA, NFL, MLB or NHL from the league tabs and open **Team scores & H2H** in the sidebar.
- Choose a team and opponent, then press **Load team scores**. Both teams get their own recent final-score table, win/loss record and averages scored, allowed and combined.
- Choose last 5, 10, 20 or all returned games. Location and regular-season/playoff filters apply before the recent-game window.
- Compare **Combined game score** to a game-total line, or **Each team’s own score** to a team-score line. NBA/NFL use points; MLB uses runs; NHL uses goals. Defaults are editable examples, not live sportsbook lines.
- Read Over, Under and Push counts. Percentages use decided games only; a push is not a loss. Your current line is applied to past scores, not compared to historical closing lines.
- Head-to-head merges both schedules once per game, displays the selected team’s perspective and uses all available meetings from the two requested seasons, independently of the recent-game window. Home/away filters for H2H use the first team’s location.
- Open **Score sources & coverage** for timestamps, requested seasons, excluded records and partial-data warnings. **Refresh scores** bypasses the 15-minute server cache. Changes to lines and filters make no new provider calls.

Scores come from ESPN’s unofficial public team schedules. Only explicitly completed games with matched team identities and valid final scores are included. Missing scores remain unavailable. No simulated scores are substituted when a source fails. Preseason is excluded; playoffs are opt-in. Final scores may include overtime, extra innings or a shootout deciding goal, so check sportsbook settlement rules.

Historical scoring averages and head-to-head samples do not establish calibrated next-game probabilities or prove improved prediction accuracy. Pace, injuries and availability modeling remain future work. Live ESPN access was blocked by the cloud network policy during development; automated and browser checks used provider-shaped fixtures. Validate live scores on your computer against the provider.

The server API is `GET /api/team-logs?sport=NBA&team=CHI`; add `refresh=1` to refresh. Allowed league/team combinations are validated server-side. The existing player analyzer, CSV workflow, odds comparison, appearance settings and optional provider connections remain available.

## Earlier release documentation — v1.7.10

The following notes describe the previous release; use the v1.8.0 startup instructions above.

# PogePicks v1.7.10 — Connection & freshness hotfix

This cumulative release includes all previous PogePicks features.

## What's new
- **Realtime Sports API authentication test:** Save & verify your actual key. Use **Test connection** in the provider settings anytime to diagnose bad key (401), account access (403), rate limit (429), network failure or success.
- **Safer opaque key input:** Keys with punctuation are allowed; your key is never included in downloads or browser API results.
- **Game schedule accuracy:** Requests ESPN's unsupported range-free *single-date* scoreboard entries for the next two weeks, displays only verified future games, labels partial results and when they were checked.
- **Player statistics freshness:** Shows when data was downloaded and the date of the latest recorded completed game. Refresh player logs when the game finishes; results still depend on the underlying league provider.
- **Manual odds refresh:** Skips stale local event cache; odds still depend on provider and posted markets.

## Setup on Windows
1. Close your previous PogePicks server.
2. Extract `PogePicks v1.7.10.zip` to a new directory (not inside the ZIP).
3. Copy your old `.env` into the extracted folder **or** enter each key using the website forms.
4. Run `start-windows.bat`, then visit `http://localhost:3000`.
5. Confirm version **v1.7.10**. To verify Realtime Sports API go to **Data Provider → Test connection**.

**Important:** Realtime Sports API at `www.realtimesportsapi.com` is a separate provider from `realsports.io` and `the-odds-api.com`; their keys are not interchangeable. Public ESPN/MLB/NHL/nflverse sources remain usable without this optional key.

A valid key can still have no usable player logs due to provider response changes, missing coverage, invalid identity match or quotas. If live provider data fails, PogePicks will show errors or cached historical records with labels; it does not invent game data. Live API authentication was tested with simulated provider fixtures, not your personal key.

## Privacy and safety
Keep `.env` private; do not post screenshots showing your key. Data and predictions are informational. Historical hit rates are not guaranteed next-game probabilities.

## New in v1.7.10 — usability polish
- Jump between sections from the top toolbar, or use the live current-selection summary and shortcut links.
- Use the configurable **0.5 / 1 / 5** target-line +/- increment (saved in this browser).
- View quote freshness classifications (recent, aging, stale, unknown). Optionally hide quotes older than 20 minutes; this never makes additional odds API calls. Unknown timestamps are not described as fresh.
- All settings and theme customization from v1.7.8 remain available.

## What was added in v1.7.8
Open **Settings & colors** in the sidebar or **Customize** in the header. Choose one of five background palettes or pick any HEX accent color. Appearance saves in your current browser and will not change data or API keys. Use **Reset colors** to restore Midnight.

# PogePicks v1.7.10
**Local sports statistics and sportsbook price research · October 27, 2026**

PogePicks is the new permanent name for the former StatEdge project. This cumulative release preserves all earlier features and adds provider-reliability checks: NBA, NFL, MLB, NHL support, automatic player game logs, matchup and projection research, probability explanations, side-by-side analysis, watchlist, upcoming schedule, The Odds API integration, Polymarket filters (where supported upstream), and best-odds price ranking remain included.

## Quick start on Windows
1. Install Node.js LTS from https://nodejs.org if it isn't already installed.
2. Extract the folder `PogePicks v1.7.10` — don't run the launch script inside a ZIP archive.
3. From the previous StatEdge/PogePicks version, copy your private **`.env`** file into this new folder if you had previously entered your Odds API key. If not, simply start without it.
4. Double-click **`start-windows.bat`**. It opens `http://127.0.0.1:3000` when the correct version starts.
5. Confirm that the dashboard shows `v1.7.10` and select a sport, team and player. Game logs automatically attempt to load from the available providers. CSV is optional.
6. If Chrome shows old content, press Ctrl+Shift+R. Close the previous website's terminal first if port 3000 is occupied.

On Mac/Linux use `./start-mac-linux.sh`, or run `node server.js` from the folder. No npm packages are required for runtime; `npm test` runs local tests.

## New in v1.7.10 — Data reliability
- **Coverage by stat:** Data Center now shows games with recorded data for each supported stat, number of excluded records, most recent historical game date, and a copyable diagnostics report. This is **data completeness**, not a confidence-of-winning metric.
- **Safer historical records:** Audit rejects mislabeled player/league rows, unsupported categories, invalid numbers, invalid/future dates, duplicates and unconfirmed same-day records. Players still depend on correct upstream identity matching.
- **More resilient optional-provider caching:** Parsed responses saved to a dedicated local `.cache` directory; normal cached responses are valid for 30 minutes. If both data feeds are unavailable, previously saved premium logs may be reused for up to 24 hours and are clearly labeled stale.
- **Rate-limit handling:** Simultaneous duplicate sync requests are combined. After a provider authorization or rate-limit failure, the optional feed is paused for 10 minutes; free league sources still get tried.
- **Data connection states:** Optional provider setup displays whether it was never tested, successfully synced, failed or temporarily paused. Sync is never confused with simply saving a key.
- **CSV remains optional:** Keep it for unsupported metrics or outages; automatic player logs remain the first choice.

## Earlier features (from v1.7.6)
- **Renamed** from StatEdge to PogePicks throughout the visible UI, launchers, server, and release notes. Release archives use exactly `PogePicks vX.Y.Z.zip` going forward.
- **Optional authenticated data integration:** [Realtime Sports API](https://www.realtimesportsapi.com/), a *separate business* from [Real Sports](https://realsports.io/). It publishes documented player search and season game-log endpoints across NBA/NFL/MLB/NHL.
- **Automatic fallback:** When Realtime Sports API is configured, PogePicks tries it for selected player logs; when absent, blocked or incomplete, PogePicks tries its existing NBA Stats / nflverse / MLB Stats / NHL Web API with ESPN fallback. A failed live request never silently changes to fictional data.
- **Local settings panel:** Save/remove an optional Realtime Sports API key in the browser dashboard. The key is written only to the local Node server's `.env` file, never echoed back to the browser. **Saved does not mean verified.** Live verification happens on the next player request.
- **Product roadmap:** See the new Roadmap section in the site, and `ROADMAP.md` for accuracy and usability goals.
- Version and What's New update inside the app.

## Connecting Realtime Sports API
1. Register through https://www.realtimesportsapi.com/ for an API key. Its free tier has limited monthly calls.
2. In PogePicks, find **Connect Realtime Sports API** near the top of the dashboard.
3. Paste the **Realtime Sports API** key and press **Save key**. This is **not** your Odds API key; the two providers require different credentials.
4. Choose a player and press **Sync selected athlete**. The data center reports `Realtime Sports API` *only when it actually returned usable rows*. If it fails, the app shows the error and uses the existing league provider fallback.
5. To remove it, click **Remove** in the same settings panel, or remove `REALTIME_SPORTS_API_KEY` from `.env` while the server is shut down.

**Optional `.env` settings** (never share real values):
```env
ODDS_API_KEY=
REALTIME_SPORTS_API_KEY=
PORT=3000
```

The provider's Free plan currently advertises 1,000 calls in the first 30 days, then 125 calls/month at 1 request/second. Athlete searches and each queried season require calls; this code waits between season requests. This plan can change; check provider pricing before connecting. Historical logs are fetched only on demand and results from the new source are cached for 30 minutes in memory. Existing keyless feeds retain disk caching.

## Important differences between the two similarly named services
**Real Sports (realsports.io)** is a sports-fan application. No official public developer API was verified for this project, and its publicly posted terms restrict automation, scraping and systematic data collection without authorization. PogePicks does **not** scrape Real or bypass account controls. A link to Real is provided for *manual reference only*.

**Realtime Sports API** is an independent service with documented, authenticated requests. PogePicks integrates that service legally using your own developer key. No content is copied from Real Sports.

## Sources, safety and current limitations
- Native player-log integration for NBA/NFL/MLB/NHL is subject to providers' availability and changing schemas. CSV is still available for unsupported statistics, team data or outages.
- Identity matching must be unique by exact player name and team; ambiguous athletes are rejected instead of choosing the wrong player.
- Missing statistics are not converted into zeros. Unsupported stat categories may be absent for a particular athlete, season or position.
- **Not a live-provider certification:** server and browser tests use fixture responses. An actual Realtime Sports API key, its current game-log response shape, and access on your Windows device still need live testing; parsing may need adjustments.
- The Odds API is optional for sportsbook odds; it does not supply validated prop-hit probabilities.
- Historical hit rates and smoothed estimates are descriptive research, **not predictions guaranteed to beat sportsbook markets**. No automated betting is included.

## Troubleshooting
- **No players:** refresh roster. Player directories depend on an unofficial ESPN source independent of the game-log provider.
- **No game logs:** check the live status and data center. Try Sync, then check coverage for another athlete. If Realtime API fails, the error is shown with the fallback source. No simulated games are inserted.
- **API key saved but not verified:** that's expected. Select a player and sync; the correct source should be shown. The optional API may lack that season/metric or reject calls.
- **API quote empty:** separate from game logs; try another upcoming event and verify The Odds API key in Live Odds Explorer.
- **Older dashboard showing:** close the older launcher and hard-refresh the new browser tab. The launcher checks exact version.

For development notes and planned features, see `CHANGELOG.md` and `ROADMAP.md`.

## Understanding the new source health panel
1. Select **Player**, choose a team and athlete, and wait for automatic logs.
2. Open **Data quality & stat coverage** under Live Data Center. For example, `points: 12 / 14 games` means points were recorded in 12 of the 14 games having any supported stats. **Missing values are not zero.**
3. `FRESH FETCH` means the server just retrieved a source response, `CACHE` means a recently saved response, and `OFFLINE BACKUP` means an older saved result displayed because providers failed. Neither label certifies the provider's external accuracy.
4. **Sync selected athlete** bypasses the normal 30-minute cache, unless a provider is on temporary rate-limit cooldown. Avoid repeated clicks to save API credits.
5. The report does **not** provide a validated probability of a future prop winning. Small samples can still be misleading.

### Limitations
The NBA Stats, nflverse, MLB, NHL and ESPN public feeds remain unverified live in the automated test environment. Cached logs can become stale; changes to upstream API formats still require maintenance. Only player historical logs are automatically integrated. Automatic team-level logs, independently verified provider ID mappings and opponent defensive adjustments remain future improvements.
