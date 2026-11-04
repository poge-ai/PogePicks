# PogePicks v1.22.0 — Multi-game scans and shared picks

Choose **Choose games to scan** in a player-pick workspace or soccer controls, select up to six games, then press **Scan selected games**. Player scans run one game at a time using the selected market, sites, odds range and fees; clear single-game player selections first. Soccer batch scans assess goal markets without reusing a single-match price. Selecting games alone does not request research or prices; player scans can consume provider credits.

Use **Add to My picks** on research cards/rows to collect selections across games and sports. The **My picks** button opens the shared browser list, where you can review original lines, prices and times, remove selections, or export JSON. It holds up to 20 selections and persists on this browser. Each game/player market has one slot; remove it before changing the side or threshold. No wager is placed and no combined probability or combo payout is calculated.

Soccer blank scores stay missing, genuine zero scores remain zero, and conflicting club identities or wrong-competition directories are rejected. Earlier score snapshots must be refreshed under the current validation policy. Player and goal rankings keep probability and value separate, account for pushes, and use coverage/replay support when estimates tie. Multi-game player recommendations include at most one qualified line per game. Missing coverage can still require review; these changes do not establish improved prediction accuracy.

**Research during play:** enable **Include games in progress** in Soccer to scan Goals, Winner, Team shots or Players after kickoff. Estimates use verified history from before kickoff and ignore current score/progress; they remain historical research, not live-adjusted predictions. Refresh posted FT lines explicitly, or opt into one refresh per minute while viewing visible goal Signals. API credits may apply. Existing reports keep their original observations. NBA/NFL/MLB/NHL player scans also have **Refresh posted lines**, with previous reports retained if refreshing fails. See [the soccer guide](docs/SOCCER.md) and [player research guide](docs/NBA_GENERATOR.md).

**Champions League Over/Under:** choose **Soccer → Europe · UEFA Champions League** for verified fixtures, full-time/recorded half-time goals research and explicit price requests. New UCL goal scans supplement sparse cup history with verified domestic form. Clubs are matched by exact ESPN IDs, and cards show the real competition counts. Choose **Champions League only** to keep cup-only research. Knockout totals exclude extra time and shootouts; missing scores remain unavailable. See [the soccer guide](docs/SOCCER.md).

**Recent-feature refinements:** saved manual player scenarios retain different targets/opponents/prices, player controls show selection counts and block more than eight, soccer research survives a failed schedule refresh, hosted health checks accept HEAD, and grouped soccer game-log categories retain actual recorded statistics. The new charcoal/violet player research view includes interactive game windows, venue/opponent/minutes splits, outcome charts and descriptive matchup panels. Automated checks use fixtures; live provider availability and forecast accuracy remain unverified.

**Keep seeing player picks after kickoff.** NBA, NFL, MLB and NHL game choices include verified games in progress. Research returned full-game lines or choose your own player target when no prices are posted. Open **Saved player picks on this device** to revisit earlier scans after kickoff or reload. Original observations stay visible; these estimates do not use live player progress or remaining time.

**Adaptive experimental probability:** recent and longer histories now earn their blend weights from strictly earlier game predictions, with bounded weights and separate win/push/loss replay scores. Started-game research excludes the active game from training. Synthetic regression improvements do not establish real-world forecasting accuracy. See [the player research guide](docs/NBA_GENERATOR.md).

**Soccer keeps today's finished matches.** Choose **Matches → Match status → Finished**, or leave **All statuses** selected to see recorded results alongside upcoming games. Dates follow your device's local day. Cards show actual final/HT scores and supplied match statistics; in-progress scores are labeled as provider observations. Finished games are excluded from new scans; in-progress research requires the explicit option above.

Already-loaded pregame goal reports remain reviewable after kickoff. A matching final result can show the historical target hit/miss/push; past research leaves current shortlists and is not a newly generated pick. Save a snapshot if you want to keep it after reloading the page. See [daily results and data details](docs/DAILY_RESULTS_DATA.md).

**More useful data across all sports:** recovered NBA shooting composites, NFL carries/targets and preserved category context, MLB total bases from complete recorded hit components, NHL workload fields, and additional soccer possession/passing/stat coverage. Partial native histories can recover through a complete comparable ESPN history, using one source rather than stitching duplicate games.

NBA/NFL/MLB/NHL generators now show recorded team scoring and opponent context from at most two additional team-history resources. Available volume fields support explicit role-change review. These are descriptive records and qualification checks, not invented probability adjustments or a claim of measured forecasting accuracy.


**Use PogePicks privately on your iPhone:** this update includes password-protected hosted mode and a [Render setup tutorial](docs/PRIVATE_HOSTING.md). The included `render.yaml` configures a paid Node web service and persistent data disk; review Render's costs before creating it. Choose your own website password, deploy through your own account, then open its HTTPS link in Safari and add it to the Home Screen. No live deployment or hosting charge has been created here.

Desktop startup continues to use localhost. Hosted pages, assets and APIs require the owner login, with exact public-origin checks for writes. The hosted server has separate storage, so enter your sports API key there once. Keys, Research Tools and sports/quote history persist on the configured disk; browser-only saved research stays on that device. See the guide for updates, password changes and limits.


Choose **Player picks → NBA → Choose players & odds range** to load the two rosters, select up to eight players and set optional minimum/maximum American odds. The next scan applies these choices before assessing history and ranking lines. Leave players/ranges blank for the existing broad scan. Available offers stay at their actual posted thresholds and prices. You can still research your own exact line and odds under **Manual line research**.

**NFL source recovery:** prediction exchanges can return team markets without any player props. An empty scan now keeps settings open and offers **Choose US player-prop sources**. This selects US sportsbooks, all five player markets and an explicit per-scan override of profile site restrictions. Saved fees and settlement checks still apply. Review the settings and submit the scan; changing choices does not request prices. Your saved Book profile is unchanged.

**Research without a posted price:** choose **Manual line research → Research this target without a price**. Load a player, choose a statistic, target and side, then evaluate recorded history. This needs no odds connection, invents no price and never qualifies as a priced pick. Optional stats-provider charges may still apply. The same controls are available in NBA, NFL, MLB and NHL research.

**More usable soccer history:** canonical club joins include Espanol/Espanyol and other explicit aliases. Exact club/date/final-score matches fill recorded half-time scores; attributed archives can also fill gaps within a partially loaded season. Verified historical opponents remain resolvable after relegation. Missing recent scores/team shots are requested from at most twenty shared ESPN summaries per team, with exact fixture/final-score checks and three simultaneous summary requests. Missing records remain unavailable.

Soccer now shows period coverage for each named club in the actual twenty-fixture recent coverage window. Filter **Full-time / Half-time** or **Estimates with enough data**, and use **Refresh selected match history** to recheck public sources. These controls make usable full-time research easier to find when first-half records are absent. They do not lower sample/venue/recent-game requirements or claim that every match has enough evidence. See [the soccer guide](docs/SOCCER.md).

All NBA/NFL/MLB/NHL generators, soccer markets, saved keys, readable phone layouts and Research Tools remain included. Public providers remain attributed. No npm dependencies or frontend build are required. Forecasts are experimental and uncalibrated; tests do not establish live coverage, future accuracy or profitability. See [sports data details](docs/SPORTS_DATA.md).

**NFL Football:** open the new navigation section. Load a verified game to compare passing yards, rushing yards, receiving yards, receptions or passing touchdowns. Or choose **Manual line research** to evaluate your own line and price with actual roster history. The shared threshold algorithm uses football-specific 8/16-game evidence windows, chronological replay, fee assumptions and explicit reasons when nothing qualifies. The main NFL analyzer now shares the same API. See [the football guide](docs/FOOTBALL_API.md).

**Soccer Over/Under:** choose a competition, then **Analyze match** or **Scan next 6 matches**. Matches, Signals, Saved and Teams provide regulation-time and recorded first-half goal research, season/recent hit rates, score coverage, local saved snapshots and club archives. Eight competition presets are included; coverage varies. The amber/teal interface takes inspiration from the supplied reference. See [the soccer guide](docs/SOCCER.md).

Goal history needs no Odds API key. In the soccer model settings, **Get full-time prices** explicitly requests current totals using your existing saved connection. Select a price, supply fee assumptions and analyze the exact contract. Both club identities and kickoff must match. Half-time prices are not inferred, and unavailable half-time scores remain missing.

**Model limits:** these are experimental research estimates. Soccer uses venue-adjusted Gamma-Poisson goal predictions; modeled goals are not provider xG. Neither source coverage nor signal alignment is a confidence score. NFL snaps/injuries, soccer lineups and prospective forecast calibration are unverified. No automated bets are placed.

**Game updates:** while the relevant workspace is visible, public schedules and posted game lists check each minute; main team scores check every five minutes. Pause/resume or select **Check now** in the top status bar. Original source times remain visible. These controls never request sportsbook prices or start research scans. Prices and research require explicit actions. The NBA charcoal research desk, saved keys, readable charts and all Research Tools remain included.

Choose **Polymarket**, **Polymarket US**, another named site, or **Choose several sites** in Price sources. The choice saves in this browser and stays in sync across Line shopping, NBA, NFL and soccer research. Quotes still come through **The Odds API**; this is not a direct exchange connection. Market coverage depends on your feed and the selected site. An empty player-prop result does not fall back to another site. Try team moneylines or game totals in Line shopping, then request prices explicitly.

New users can start at [the Getting started guide](docs/GETTING_STARTED.md), also available inside the app. On phones, Home / Picks / NFL / Soccer / Prices / More stay at the bottom of the screen. Book profiles have named-site checkboxes, and saved research tables use readable cards on small screens.

The generator compares posted NBA points/rebounds/assists/threes lines with verified player history, experimental probability estimates, quoted break-even requirements and supplied fee assumptions. It displays chronological testing, source times, uncertainty and explicit reasons when no candidate qualifies. See [the generator guide](docs/NBA_GENERATOR.md) for workflows, assumptions and calculations.

Use **Scan NBA market** with your existing Odds API key, or **Manual line research** with supplied prices and actual roster history. No automated betting is added. The NBA data API from v1.11.0 remains the shared backend.

Open **Settings & connections → Your NBA data service** to check local service status, load team history, export an attributed response or download the API guide. Read [the NBA API guide](docs/NBA_API.md) for endpoints, storage and the three testing/improvement rounds. The service runs inside the existing local PogePicks server; source statistics still come from the attributed providers.

All six Research Tools from v1.10.2–v1.10.5 remain included.

Open **Research tools** in the sidebar or mobile menu:

| Tool | Included Research Tools |
| --- | --- |
| Price alerts | Exact-book/contract targets, optional polling while the page is visible, daily attempt caps, pause, crossing alerts and cooldowns |
| Settlement rules | Source-referenced policies, review expiry, comparable-term groups and optional strict comparisons |
| Exposure map | Shared games/teams/athletes, filled versus reserved hypothetical stake, optional NBA combo scenario and advisory concentration limits |
| History imports | Authorized CSV/backfill files, preview, deduplication, conflict checks, filters, source-specific charts and provenance exports |
| Paper lab | Persistent previews, queues, partial fills, cancellation, settlement corrections, retry protection and ledger reconciliation |
| Book profiles | Up to five profiles, book/region preferences, explicit request-control application and comparisons using supplied fee assumptions |

Research Tools data saves privately across release folders. Export/preview/restore backups exclude API keys and browser-local board/combo data. Restoring pauses monitoring and retains current request usage. Paper orders are simulations; no real bets are placed. See [the Research Tools guide](docs/RESEARCH_TOOLS.md) for workflows, storage limits and release-by-release changes.

The readable research rows/cards, mobile navigation, saved-key support and workflow fixes from v1.10.0–v1.10.1 remain included. The dashboard and What's New show only v1.22.0 and v1.21.0.

## Open this version on Windows

1. Close the previous PogePicks server terminal.
2. Download this branch using GitHub’s **Code → Download ZIP**, then extract the ZIP to a new folder.
3. Double-click **start-windows.bat**. Install [Node.js LTS](https://nodejs.org/) first if prompted.
4. Confirm **v1.22.0** in the dashboard. Leave the terminal open while using the app.

On Mac/Linux run `sh start-mac-linux.sh`, or run `npm start` from the project folder and open `http://127.0.0.1:3000`. Node 18+ is required; current LTS is recommended. If an old dashboard appears, close its server and press Ctrl+Shift+R in the new tab.

## API keys that survive updates

Use **Line shopping → Odds API connection & key** for [The Odds API](https://the-odds-api.com/). The optional **Realtime Sports API** connection is under **Settings & connections**. These are separate services with different keys; Realtime Sports API is also separate from realsports.io.

Keys save on the Node server in your private computer-account configuration folder:

| System | Default file |
| --- | --- |
| Windows | `%LOCALAPPDATA%\PogePicks\credentials.json` |
| macOS | `~/Library/Application Support/PogePicks/credentials.json` |
| Linux | `${XDG_CONFIG_HOME:-~/.config}/pogepicks/credentials.json` |

Future releases on the same computer and account reuse this file automatically. Keys are never returned to the browser, put into browser storage, or included in this repository or release archive. The file is local plaintext protected by account permissions; Unix files use mode 0600. It is not encrypted or synced between computers.

**One-time migration from v1.9.1 or earlier:** copy your existing private `.env` into the newly extracted release folder before the first launch, or enter your keys once using the forms. Startup imports existing keys into the shared settings. Thereafter you do not need to copy `.env` for keys. A blank template does not erase a saved key.

**Remove a key** using its form. This clears the shared saved value, so an older `.env` in a v1.10.0-or-newer folder does not restore it. Existing legacy `.env` files are left untouched; releases older than v1.10.0 still use those files. Explicit nonempty process environment credentials override saved settings on startup; remove that environment override if you want the saved removal to apply after restart.

Project `.env` remains supported for `PORT=3000`. `POGEPICKS_CONFIG_DIR` selects a different private configuration directory for testing or portable setups. Keep the directory private and outside `public/`. Migration/save failures appear in Settings; existing configuration is not silently overwritten if malformed.

## Research board and write-ups

1. In **Player analysis**, choose a league, Player, team and athlete. Wait for completed-game logs to load, or import your own actual logs in **Optional CSV backup**.
2. Select a stat, target line, direction and location. L5/L10/L20 tiles use up to that many loaded games, independently of the main chart’s game-window setting. H2H uses the opponent chosen in **Deeper research**. These are loaded-game windows, not necessarily a single season.
3. Select **Save to board**. The board stores up to 32 dated snapshots in this browser. Search by player/team/stat, filter league or direction, and sort by saved time, L10 historical rate or consecutive results. Desktop **Rows / Cards** choice saves in the browser; narrower screens always show cards.
4. Cards show decided hit counts, actual sample sizes and the newest ten hit/miss/push results, newest first. An exact-line push is excluded from hit-rate denominators and interrupts the consecutive-result strip’s streak. Save the same line again to refresh a snapshot. Demo data cannot be pinned or exported as a research card.
5. Open **How to research** for a six-step checklist covering source quality, opportunity, recent windows, matchup, exact-contract pricing and ticket context. Over/Under/Not sure choices are personal notes retained for the current page session; no automatic pick score is generated.
6. Choose **Write it up** from Analysis or a saved card. Select historical angles, edit and copy the text, or download an SVG research image. The image always uses that snapshot’s newest ten recorded games, independent of text edits and selected text angles.

Cards contain fixed-line historical comparisons, not historical sportsbook closing lines or next-game probabilities. Snap share, target share, injuries and defense-vs-position rankings are not currently supplied; the checklist calls out where independent context is needed.

## Team scores and head-to-head

Choose two teams in **Team scores & H2H**. Load 2, 3 or 5 seasons of final scores from ESPN’s unofficial public schedules. Choose recent games, location and regular-season/playoff filters. Compare combined-game scores or each team’s own scoring against a user-entered line, with explicit Over/Under/push counts. H2H merges both schedules once per game and uses the requested history independently of the recent-game window.

Source timestamps, missing seasons and incomplete coverage are shown. Final scores may include overtime, extra innings or a shootout deciding goal; confirm the intended market’s settlement rules. Older rosters and small H2H samples may not describe the current matchup.

## Line shopping and market history

Choose a verified upcoming matchup, moneyline, total, spread or player prop, then **Get current odds**. The provider and posted markets determine coverage. Cards rank offers for the same event, market, selection, exact line and settlement set. Expand a card for all book quotes and fair-price detail, or open the full table. NBA quotes can be added directly to the combo builder.

Known provider timestamps no older than 20 minutes are required by default, before choosing the best book. Unknown/old quotes can be inspected by changing the freshness filter. Price-gap values describe the percentage-point reduction in break-even requirement versus the worst quoted price for that exact contract; they are not expected profit. Threshold comparisons require the same offered price. Gross prices do not include account-specific exchange commissions, liquidity or limits.

No-vig fair prices use proportional margin removal from a complete, same-book outcome set. Outcomes must be fresh and within two minutes of each other; totals/props need the same line, spreads opposite handicaps, and moneylines every expected result including Draw where applicable. The summary averages eligible per-book probabilities. These remain price-derived market estimates.

**Observed line movement** charts actual fetched observations, with no invented opening/closing prices or backfill. Gaps over 30 minutes are not connected. Local history persists in ignored `.cache/market-history/`, bounded to 30 days, 2,400 records per event-market and 100 files. `POGEPICKS_HISTORY_DIR` can override its directory. Unlike shared keys, this history remains release-folder-local unless you choose a shared history directory.

**Get current odds** bypasses the short cache and may consume API credits. Filters, quote-age updates and local history reads do not fetch paid odds. Scheduled checks require explicit arming in Research tools with a daily attempt cap and interval; automatic checks also require the opt-in checkbox and a visible page. Reloading does not resume them. Manual requests and provider credit billing are separate from the alert-attempt cap. Sportsbook & market mapping displays only returned coverage and explicit provider IDs.

## NBA combo builder

Add up to ten NBA plays manually, prepare a line from Analysis/team research, or import a quoted price. Research preparation leaves the price blank for you to enter actual American odds. The builder multiplies single-play decimal prices and displays theoretical combined American/decimal odds, hypothetical stake, return including stake and profit excluding stake. Edit prices, remove legs or copy the ticket; it saves in this browser.

The result is a price calculation, not a sportsbook parlay offer or joint win forecast. Same-game and related selections may be repriced or rejected. Mixed-book quotes may be unavailable together. Repeated same-player/team markets and clearly incompatible outcomes are rejected; source, correlation and quote-age notices remain visible. Historical hit rates are never used to price a leg.

## Data and troubleshooting

- Player logs use NBA Stats / nflverse / MLB / NHL with ESPN fallback, and optionally Realtime Sports API. Directories and feeds can change or be unavailable. Missing stats remain missing; failed live fetches do not substitute demo games.
- Data Center separates the latest completed game from fetch time, shows per-stat coverage and rejected records, and can copy a report. Cached and stale fallback records are labeled. Coverage does not measure predictive accuracy.
- **No players/logs:** refresh the team roster or sync the athlete, read source errors, and try another athlete. CSV remains an optional backup.
- **Saved but unverified key:** use Test connection. Authentication, quota, network access and actual player-game coverage are separate checks.
- **Empty odds:** verify the key, upcoming event, selected books, posted market and API plan.
- Appearance, analysis controls, board cards and NBA combos save in the current browser/origin. Keys and Research Tools data save in separate computer-account files.

## Development and release notes

Run `npm test` for the automated calculation, data, server and persistence suite.

For optional reproducible browser checks, use Node 22+ with Chrome/Chromium installed and run `npm run test:browser`. Set `CHROME_BIN` to the executable if it is not in a standard location. This separate development check starts isolated fixture-backed servers and a temporary headless browser, exercises existing workflow regressions plus all six tools, lost-response retries and backup/restore, and checks layouts at 320, 390, 768 and 1440 pixels. It also checks chart keyboard navigation, saved text sizes, live/manual generator flows, insufficient-evidence results, strict rules, quote expiry and evidence export. It shuts down its processes afterward. Screenshots save in the OS temporary directory under `pogepicks-browser-artifacts`; `BROWSER_ARTIFACT_DIR` overrides that path. The application itself still supports Node 18+.

Automated HTTP and browser checks use provider-shaped fixtures; no personal provider credentials are required. Live provider accuracy, access and availability have not been certified in this cloud environment.

The dashboard and What’s New show only the current and immediately previous release. When releasing, prepend the new entry in `public/release.mjs`, update `VERSION`, package/launcher metadata and append to [CHANGELOG.md](CHANGELOG.md); `recentReleases` keeps the interface limited to two entries even across minor-version gaps. The complete history stays in that changelog.

See [ROADMAP.md](ROADMAP.md), [UI-IDEAS.md](UI-IDEAS.md) and [the automated-betting assessment](docs/AUTOMATED_BETTING.md). This app does not place real-money bets. Historical estimates and backtests do not establish calibrated future outcomes.
