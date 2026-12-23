## Unreleased — Matchup ladder

- **One "Today's picks" page:** the Pick lab, Parlay bot, +EV and the Line shopping bulk loader are merged into one page that opens first. One button, "Load today's slate", loads the games and every game's prices, then checks the best lines against recent games. Tabs: Best lines, Parlay bot, Price edges, Simulator, My results. The old scanners moved under "More tools" in the sidebar; old `#edge`, `#bot` links open the matching tab.
- **Why 3-pointers may be missing is now visible:** per-market line counts above the table (tap to filter), a "No history for this stat from the data source" note with a "Check data" button that runs the source diagnostic, and a warning when only one price source (such as Polymarket) is selected.
- **Parlay bot no longer dead-ends:** with fewer than two lines priced better than the books' fair price (always the case with a single price source) it now builds the most likely legs, clearly labeled as not +EV.
- **3-pointer data check:** Pick lab > Simulator can test ESPN and NBA Stats separately for one player and show the columns, raw 3-pointer cells and exact errors. **Optional balldontlie source:** with `BALLDONTLIE_API_KEY` set, it supplies a complete history when the free sources have no 3-pointer values. See `docs/THREES_DATA.md`.
- **Load every game at once:** a Line shopping panel that requests chosen markets for every priced game on the selected day (two at a time, with a size preview, cancel, stop-on-repeated-failure and optional automatic reload) and shares the result with the Pick lab, +EV page, parlay bot and ladder.
- **Alternate lines:** the four main NBA player markets have `_alternate` versions in Line shopping; the matchup ladder auto-fills each rung's price from the best fresh loaded price.
- **Closing-line value:** closing snapshots are kept in the browser and the tracker/scorecard show how picks compared with the close.
- **Minutes:** the simulator reports recent minutes versus average, flags role changes, and accepts expected minutes.
- Cleaner layout: the research shortcut bar is one scrolling row, the game-refresh bar is quieter, and panel/table spacing is tighter (presentation only).
- Add a **Matchup ladder** to Deeper research for NBA player points. Pick the teams that rank in the bottom 10 on defense against the player's position, set a points ladder (default 15+, 20+, 25+) and enter the sportsbook's American odds for each rung. Each rung shows how often he reached it against those teams, a 95% range, the fair odds that rate implies, the probability the book's price implies, and the difference. See [the matchup ladder guide](docs/MATCHUP_LADDER.md).
- **NBA games, box scores & injuries:** a new page with a date picker, each day's games, full box scores (finished games are accepted only when each team's player points add up to its final score; players who did not play keep their reason) and the ESPN injury report for both teams, with statuses shown exactly as reported. New read-only routes `/api/nba/games`, `/api/nba/box-score` and `/api/nba/injuries`; results are cached briefly and the last copy is served, marked stale, if the source fails. ESPN's feeds are unofficial and could not be reached from the build environment, so the field names follow public documentation and the parsers fail with a clear message rather than guess.
- **+EV, arbitrage and cheat sheets:** a new page built from the odds you have loaded (no extra requests). +EV lists lines whose best price beats the books' average no-vig price; Arbitrage finds opposite sides at different books that together cost less than 100%, with stakes and profit, and a warning to verify; the cheat sheet shows the top lines per market. Price comparisons only, not forecasts.
- **New look:** near-black surfaces with a purple glow behind a rounded page sheet, pill league tabs and controls, quieter tables, heat-colored L5 / L10 / L20 / H2H hit-rate tiles, and a bar chart with dotted bars, green and red zones either side of the prop line, and value badges. Colors still follow the palette and accent settings. Layout and style only; no data logic changed.
- **3-pointers:** the matchup ladder has a Points / 3-pointers switch, with threes-allowed-by-position rankings and one-click weak-defense picks. Game logs now also read 3-pointers from `3PM`, `3PT`, `FG3`, "made/attempts" combined columns and slash-separated values.
- **Parlay bot:** a chat panel on the Line shopping page builds 2 to 8 leg parlays, best-play lists and prop checks from the fresh prices already loaded (no extra odds requests, no AI model). It compares prices only, never forecasts results, and returns fewer legs rather than padding with bad prices. See `docs/PARLAY_BOT.md`.
- Compute **defense-by-position rankings** from ESPN box scores: the points each team allowed to players listed at PG, SG, SF, PF, C (and all guards or forwards) over its last 20 games. The ladder picks the player's position and offers one click to choose the 10 weakest defenses, skipping the player's own team. Rankings build in the background, are cached on disk, only download new games afterwards, and count a game only when its box score points add up to the final score. New read-only route `GET /api/defense-by-position`.
- Player odds are now matched to player history ignoring accents, apostrophes, periods and a missing or extra Jr./Sr. suffix (for example "Luka Dončić" with "Luka Doncic", "PJ Washington" with "P.J. Washington"), and only when exactly one player fits. This reduces "missing stats" for priced players; ambiguous names are still skipped with the reason shown.
- The server now answers 500 instead of hanging if a route fails unexpectedly.
- Test fixtures no longer use fixed calendar dates, so the browser check works at any time of year.
- The ladder is descriptive history, not a forecast. An edge is only labelled as holding when the low end of the 95% range still beats the price and at least 10 games were played against the picked teams. Prices are never fetched or saved.


## Unreleased — Pick lab
- New Pick lab page: daily board (books fair price blended with a simulation, injury flags), player-stat simulator, pick tracker with automatic grading, and an accuracy scorecard (Brier score, calibration, comparison with the market price).
- Team colour badges on the new page. Details: `docs/PICK_LAB.md`.

## v1.22.0 — Multi-game scans and shared picks (November 4, 2026)

- Select up to six verified price-feed games in NBA/NFL/MLB/NHL, with sequential per-game requests, independent quote/history context and partial-failure results. Open a full game report, refresh its actual event, or export the batch. Respect existing market, site, odds, fee and profile filters; do not reuse a single-game player selection across matchups.
- Select the soccer goal fixtures to scan instead of relying only on the next-six shortcut. Keep game IDs, in-progress opt-in and each club's verified UCL/domestic history distinct. No single-event offer or manual price is copied across a batch.
- Add a shared browser My picks list across player sports and soccer Goals/Winner/Team shots/Players. Preserve lines, prices, source and observation times; cap at 20, prevent opposing/duplicate entries for the same game/player market, support reload/removal/export and label unpriced, manual, expired and during-play research. Do not invent a joint probability or sportsbook payout.
- Reject blank/nondecimal score text instead of converting it to zero. Reject conflicting directory identities and explicitly mismatched competitions. Re-fetch cached directory/schedule/history snapshots that predate the stricter score policy; invalid old snapshots cannot qualify through offline fallback.
- Preserve exact unconditional player win estimates, adjust fallback lower bounds for pushes and leave unsupported bounds unavailable. Use coverage and prior-only replay support to break tied estimates, preserving the separate chance/value objectives and existing qualification checks. Limit slate recommendations to one qualified player line per game without filling with weaker candidates.

- Verification: 423 automated tests plus the desktop/mobile regression suite and dedicated multi-game, UCL form and in-progress browser checks pass. Checks use provider-shaped fixtures; live provider availability and improved real-world prediction accuracy were not established.

## v1.21.0 — In-progress research and posted-line refresh (November 4, 2026)

- Add explicit soccer opt-in for verified in-progress fixtures across Goals, Winner, Team shots and Players. Keep upcoming-only defaults, include prior-day games still being played within 24 hours, and exclude finished, postponed and unknown-status games.
- Keep actual kickoff/generation times and train only on pre-kickoff records. Label during-play estimates as full-game historical research, exclude them from current-price shortlists and prevent later pregame-pick outcome claims.
- Add forced soccer quote refresh with original provider timestamps and exact-contract binding. Optional one-minute refresh only runs for a visible goal Signals view and active fixture, pauses outside that view and stops on automatic failures. Source/game changes and reloads do not silently resume it. Provider credits and in-play availability still apply.
- Add manual posted-line refresh to NBA/NFL/MLB/NHL player scans, preserving scan choices and retaining previous reports after a refresh failure. No current-score, player-progress or remaining-time forecast is fabricated.
- Add regression checks for midnight boundaries, active-game leakage, source flags, changed thresholds, saved/exported research, visible-only polling, mobile layouts and refresh recovery.
- Verification: 408 automated tests, the existing desktop/mobile browser suite and the dedicated in-progress browser suite pass. These use provider-shaped fixtures; live provider coverage and in-play forecasting accuracy remain unverified.

## v1.20.1 — Verified domestic form for sparse UCL samples (November 4, 2026)

- New UCL goal scans can supplement sparse cup histories with each club’s own domestic league. National directories use exact ESPN club IDs; ambiguous affiliations, same-name clubs with different IDs and unavailable sources cannot supply invented matches.
- Preserve original competition IDs and score provenance. Existing duplicate/conflict checks, completed-match filtering, regulation scoring, recorded-HT requirements, venue/coverage thresholds and prior-only replay remain in place.
- Show per-club UCL/domestic sample counts, the selected policy and source times on cards and exports. A Champions League only option preserves the previous behavior. Saved snapshots retain their original policy and observations.
- Explain that mixed opposition has different league strength; no strength adjustment, prospective accuracy or automatic price qualification is asserted. Missing HT or unavailable domestic history can still require more data.
- Add regression checks for the three-UCL-game case, source identity failures, absent HT records, domestic cache keys, price-request isolation and saved/mobile views. No generated test fixtures are used as application data.
- Verification: 397 automated tests, the existing browser regression suite and the dedicated desktop/mobile UCL form check pass. Live provider availability and this specific hosted fixture were not verified from the cloud environment.

## v1.20.0 — Champions League and recent-feature refinements (November 4, 2026)

- Add UEFA Champions League to Soccer Over/Under, the competition API and OpenAPI, using competition-specific history and the dedicated full-time odds feed. July qualifiers select the new cup season. Domestic archive data cannot fill cup-history gaps; missing coverage keeps existing evidence requirements.
- Preserve regulation totals from recorded halves in knockout fixtures, excluding extra time and penalties. No live data coverage or forecasting accuracy is certified by fixture tests.
- Include the charcoal/violet player research desk, local history/split/minutes controls, chart details, outcome ring and descriptive matchup panels. Defender tracking, injury verification and shot-zone ranks remain unavailable.
- Refine v1.19.0 saved research: retain distinct manual targets, opponents, prices and fee scenarios rather than replacing every scenario for the same player/market.
- Refine v1.18.0 soccer listings: retain loaded research through failed schedule refreshes, remove unverified fixtures from shortlists, re-render successful manual updates and detach prices when status filters change the selected fixture.
- Refine v1.17.1 private hosting: support HEAD liveness probes without exposing app configuration or requiring website credentials.
- Refine v1.17.0 player controls: show selected counts, flag over-limit selections and disable the scan until at most eight players are selected.
- Refine v1.16.0 soccer player history: merge separate statistical categories within verified game identities before requiring recorded minutes. Unknown appearances and contradictory records remain excluded.
- Verification: 391 automated tests and desktop/mobile browser regressions pass, including Champions League persistence, FT/HT scans, exact-price binding, knockout scoring, schedule-outage exports and selection-limit feedback. Live provider coverage remains unverified.

## v1.19.0 — Player research during games (November 1, 2026)

- Keep NBA/NFL/MLB/NHL player reports through kickoff, background game-list changes and browser reloads. Bounded browser snapshots retain original source/quote times and separate historical research from current-price qualification.
- Include verified in-progress games in player-research choices. Research available full-game lines, or open unpriced target research for a verified game without feed prices. Other pregame price pickers retain their existing filters.
- Cut started-game model history off before verified kickoff, including games crossing UTC midnight. Reject explicit nonfinal/nonappearance records and use the verified start even when the odds feed differs.
- Replace fixed 50/50 recent/long blending with bounded prior-only log-score weights. Export three-outcome replay metrics including pushes, preserve same-day isolation and retain existing evidence/price qualification screens.
- Verification: 379 automated tests plus browser regressions cover all four started-game API routes, saved-report restoration, active-game exclusion, prior-only weights, push replay and responsive layouts.
- Synthetic held-out stable/changing-rate checks improve over the former blend. Real-game forecast calibration and live provider coverage remain unverified; these are full-game research scenarios, not live-adjusted picks.

## v1.18.0 — Daily soccer results and richer evidence (October 30, 2026)

- Soccer retains today's observed finished/in-progress matches in the viewer's local day, with final/HT scores, status filters and recorded match details. Cached day bounds reapply at local midnight; started matches never enter new pregame scans or price selectors.
- Already-loaded pregame goal reports survive score/status updates and can show fixed-target historical outcomes against exact recorded finals. They leave active shortlists; mismatched fixtures, missing regulation scores and reports generated after kickoff cannot produce retrospective pick claims.
- Added `includeToday`/`timeZone` soccer schedule options while preserving the future-only default, separate caches and no offline schedule certification.
- Recovered NBA `3PT` shooting composites/volume, NFL `CAR`/`TAR` and completions, complete-hit-breakdown MLB total bases, NHL workload/special-team fields, and additional recorded soccer possession/passing/stat context.
- Fixed per-category NFL opportunity loss. Conflicting metrics are excluded instead of overwritten. Partial native player histories may use one complete comparable ESPN source, with exported coverage comparisons and no cross-provider game stitching.
- Player generators add at most two public team-history context resources. Recorded workload changes extend role review; descriptive team scores and volume do not modify the forecast formula. Missing data and existing statistical/price checks remain explicit.
- Verification: 362 automated checks passed; source/model/day-boundary cases and browser checks cover past-match retention, pregame snapshot review, past-game scan exclusion, extended context and 320–1440px layouts. Live coverage and prospective forecast accuracy remain unverified.

## v1.17.1 — Private hosting setup (October 30, 2026)

- Added opt-in hosted mode with an owner username/password, bounded failed-login attempts and authentication before every app page, static asset, API and mutation. Default desktop mode remains loopback-only.
- Hosted writes require the exact configured HTTPS origin; forwarded Host/IP headers do not grant access. Missing passwords, origin or explicit private storage settings prevent hosted startup. Passwords are not returned in status or logged.
- Added a Render blueprint with Node 24, `npm start`, a 1 GB persistent private disk, manual deployments and a minimal public `/healthz` response. Instance/disk charges are chosen and confirmed in the user's own account; no deployment or billing action was performed here.
- Added an iPhone/Render tutorial covering private GitHub connection, branch selection, password setup, HTTPS, first-time API key entry, Home Screen shortcuts, backups and updates.
- Verification: 343 automated tests and browser checks passed. Tests cover hosted Host/Origin/auth rejection, private assets/APIs, provider-shaped scans, saved key/settings persistence across restarts, rotated passwords and the existing desktop/browser workflows. Live Render deployment and iPhone sign-in remain unverified.

## v1.17.0 — Soccer coverage and player scan choices (October 30, 2026)

- Player generators accept explicit roster IDs and American payout bounds before scanning. Quotes, candidates and shortlists respect the choices; invalid bounds/IDs fail without silently widening the scan.
- NFL no-quote recovery explains prediction-exchange coverage and keeps scan settings open. Explicit US sportsbook recovery turns off profile site restrictions only for the scan, retaining saved fees/rules and requiring an explicit scan submission.
- Unpriced manual target research runs actual roster/history checks with no odds connection. No price, break-even requirement or return is invented, and an unpriced line never becomes a qualified betting offer.
- Soccer adds explicit club aliases, historical-opponent identity joins, partial-season archive gap recovery and bounded shared match-summary hydration for recorded HT/team statistics. Conflicting finals are excluded and missing fields stay unavailable.
- Soccer's declared recent twenty-fixture coverage window now matches its overall fit window; latest-five, minimum period/venue and conflict screens remain. Named-club coverage, FT/HT and availability filters, and explicit history refresh improve navigation.
- Verification: 335 automated tests and browser checks passed. Added server/model regressions for scan selection, profile recovery, unpriced NFL, club/date joins, actual summary fields, request coalescing and recent-score gaps. Browser checks cover the screenshot's empty NFL exchange workflow, selected NBA players/odds, exports and 320–1440px layouts. Live provider coverage and predictive accuracy remain unverified in this cloud.

## v1.16.0 — Broader data and sport generators (October 30, 2026)

- Player picks now includes separate NBA, MLB and NHL generators under one sport picker. NFL and soccer retain their workspaces, with explicit source and quote-age recovery.
- APIs retain recorded opportunity data and expose recent coverage/context. MLB/NHL add audited versioned services; native MLB team IDs and exact pitcher outs are normalized.
- Generators use role-appropriate samples, recent missing-stat checks and clearly labeled statistical leaders when no price qualifies. Conflicting game records are excluded.
- Soccer player history expands to twenty verified appearances with game-log and box-score fallback. Team-shot research adds opponent conceded counts, without inventing missing data or claiming calibrated accuracy.
- NBA attempt fields, NFL volume/air-yard context, MLB plate appearances/pitches/outs and NHL ice time/shots faced are optional real observations. No missing field becomes zero or a fabricated adjustment.
- Fixed native MLB opponent-ID mapping, baseball innings-to-outs conversion, broad league validation, same-game conflict handling and regulation-only soccer player joins.
- Added independent sport state, shared responsive forms, current-source exports and API/OpenAPI discovery. No scheduled price scan is added.
- Verification: 321 automated tests plus fixture-backed browser checks for all generators, source failures, exports, identity/sample rules and phone layouts. Live upstream coverage and predictive accuracy are unverified in this cloud.

## v1.15.0 — NFL recovery and soccer markets (October 30, 2026)

- NFL scans now distinguish absent markets, old/unknown quote times, identity failures and assessed lines. Explicit all-five-market requests and fresh-price retries retain exact sources and original quote times.
- Old returned lines can be assessed only through an explicit research action; expired prices remain excluded from the shortlist. Empty scans hide irrelevant table filters.
- Soccer adds compact Goals, Winner, Team shots and Players controls. Three-way match results retain Draw; recorded shots, player appearances and minutes power separate experimental target estimates.
- Soccer source coverage remains explicit. No missing shot/minute is inferred from goals, and new market estimates are research rather than verified executable picks.
- Player summary loads coalesce with a three-request limit; history loads avoid nested-cache deadlock. Roster/game IDs, final status, dates, regulation period, numeric stats and actual minutes are checked.
- UI hides goal-only ranking controls in other soccer markets and irrelevant NBA combo shortcuts in NFL/soccer. Existing six-tab phone navigation is retained.
- Verification: 307 automated tests plus fixture-backed browser workflows, exports, failure recovery and layouts at 320/390/768/1440 px. Live user credentials and current upstream coverage were not tested in this restricted cloud.

## v1.14.4 — Clearer picks and navigation (October 30, 2026)

- Choose Best supported chance or Best net value in player research. Ranking loaded results is local and does not request prices. Win, push, loss and fee-adjusted value remain distinct.
- NBA, NFL and Soccer are directly reachable through sport research shortcuts and phone navigation. Home offers a short research path and a remembered last-workspace link.
- Soccer offers ranked one-per-fixture signals, filters, priced-pick separation and exported ranking choices. No weak-data or expired quote is promoted simply to fill a shortlist.
- Fixed a phone-tab stylesheet override that wrapped More onto a second row; all six targets remain on one row at 320 px with Large text.
- Validation: 291 automated tests plus fixture-backed browser checks for ranking, exports, quote expiry, soccer proxy evidence and responsive navigation. No prospective accuracy or profitability claim.

## v1.14.3 — Soccer predictive checks (October 30, 2026)

- Soccer goal estimates integrate Gamma rate uncertainty through a moment-matched Gamma-Poisson distribution instead of treating fitted rates as exact. FT/HT stay separate.
- Added prior-only team-total proxy replay, recent period-score coverage checks and provider-ID conflict detection. The proxy does not validate the full opponent-adjusted fixture forecast.
- Soccer reports expose predictive parameters, replay evidence and separate qualified-price shortlists from unpriced historical signals; one selection per fixture.
- Validation at this milestone: 288 automated tests. Source coverage and prospective forecast accuracy remain separate, unverified claims.

## v1.14.2 — Recent-form player models (October 30, 2026)

- NBA/NFL threshold forecasts now blend recent and longer joint win/loss/push scenarios. Prior-only replay uses the identical forecasting formula; component intervals and evidence remain exported.
- Chance and net-value ordering are separate. Chance prioritizes the weaker component’s supported win rate after allowing for pushes; only fully qualified lines can enter a shortlist.
- Added coherent all-push handling and duplicate opponent/venue conflict checks. These remain experimental models, without prospective accuracy or profitability claims.
- Validation at this milestone: 283 automated tests. Source coverage and prospective forecast accuracy remain separate, unverified claims.

## v1.14.1 — NFL repairs & source checks (October 30, 2026)

- Fixed the NFL Generator's missing shared layout rules. NFL and NBA use the same aligned scan grid, label spacing, warnings, filters, projection table and phone-card styles. Removed the separate partial football styling fork. Large-reading layouts are checked at desktop, tablet and phone widths.
- Added scan diagnostics: assessed/qualified lines, unmatched players, unavailable history and counts for fee, price/uncertainty, terms, role/history, expiry and replay failures. **Why no qualified picks?** explains empty shortlists while retaining assessed lines and evidence. No qualification threshold was lowered to manufacture picks.
- Replaced the legacy combined nflverse URL with current/prior season `stats_player_week_YEAR.csv` releases. A unique ESPN-to-GSIS directory match selects player records, then final regular-season schedules verify dates, teams and opponents. Previous-team history stays associated with the same athlete; same-name athletes, absent scores, future dates and conflicting values cannot mix. Unavailable or outdated dedicated history still checks ESPN. The new cache is separated from legacy snapshots.
- NFL model v2 retains the 8/16-game threshold math and adds recorded attempts/carries/targets evidence. A recent three-game role shift above 50%, emergence from a zero baseline or a fall to zero blocks qualification when sufficient earlier records exist. This does not invent a probability adjustment or imply injury/lineup verification. API records and exports include opportunity and stable provider identities.
- Soccer history supplements ESPN with openfootball's published CC0 FT/HT results and Football-Data.co.uk CSV results. Missing recorded HT scores are filled only after exact canonical clubs, date and FT agree. Disagreeing FT/HT records are excluded and mark coverage partial. Duplicate provider IDs for the same match cannot inflate season/recent/model evidence. Archive-only history retains source dates, day precision, attribution and a missing-kickoff label; it never becomes a verified future fixture.
- Added source retrieval/coverage details and cross-check counts. Supplementary outages preserve valid native evidence. Latest appearances older than 21 days block soccer qualification even when the file was freshly downloaded. Shared archive caches, bounded downloads and failure backoff limit repeated requests. Improved named-club mapping for exact event matching.
- Added a normal FotMob research link without claiming connected FotMob data. The cloud cannot reach FotMob; worldfootballR also documents a historical terms-related integration removal. No assumed licensed feed, signature workaround or fabricated xG/lineup input is added. References and verification limits are in `docs/DATA_SOURCES.md`.
- Validation: **277 automated tests**, fixture-backed browser flows at 320/390/768/1024/1440 pixels, NFL positive/no-fee scans, role-change abstentions, source/score conflicts, archive-only dates, HT backfill, duplicate prevention and exports. The production NFL loader was verified live against current nflverse files and returned 21 completed 2025–2026 games for a sample current identity. Openfootball was inspected and was behind the current date; Football-Data.co.uk/ESPN/FotMob live coverage remains unverified under this cloud's outbound policy. Prospective predictive accuracy and betting returns remain unvalidated.
- Dashboard release notes show only v1.14.1 and v1.14.0. Saved API keys and Research Tools remain included.

## v1.14.0 — Football & Soccer (October 29, 2026)

- Added a versioned NFL API at `/api/v1/football` for all 32 teams, audited roster/player identities, recorded player and team games, recent form, head-to-head and verified schedules. Main NFL analysis requests share this service. NFL ties and legitimate signed yardage remain valid; conflicting records and stale sources retain visible warnings. NBA continues through the same shared cache/data core with its existing contract.
- Added NFL Football research for passing/rushing/receiving yards, receptions and passing touchdowns. The shared threshold engine has explicit NFL parameters: 8/16-game lower-bound checks, 12 decided main-fit results, prior-only chronological replay, net-price assumptions and a 35-day latest-appearance limit. Exact live offers, manual scenarios, filters, charts, source/profile/settlement checks and evidence exports follow the NBA workflow. No calibrated accuracy or profitable-pick claim is made.
- Added `/api/v1/soccer` with seven competition presets, canonical club/fixture identities, seven-day upcoming schedules and two-season regulation/recorded half-time scores. Extra time/shootouts are excluded when period evidence identifies them. Missing half-time scores stay unavailable. Private bounded snapshots, source timestamps, failure backoff and shared in-flight loads support the service; failed schedules are never presented as offline verified fixtures.
- Added an experimental venue-shrunk Poisson goals model, FT/HT exact-line estimates, observed season/recent rates, coverage and lower historical-rate price stress checks. Weak goal priors avoid literal zero-rate forecasts from finite all-zero samples. Future/cross-competition/conflicting records cannot inflate research. Small or missing-period samples do not publish estimates, modeled goals or forecast return scenarios.
- Added a dedicated Soccer Over/Under workspace inspired by the supplied amber/teal mobile reference: Matches, Signals, Saved and Teams. Includes explicit six-fixture scans, selectable goal lines, actual club archives, browser-local dated snapshots and evidence export. Compact phone headers, sticky soccer tabs, readable cards and guides explain how to use each view. Signal alignment and score coverage are not confidence scores; modeled goal rates are not provider xG.
- Added explicit full-time price lookup using the existing saved Odds API connection. Both clubs and kickoff must uniquely match; offers remain tied to competition, fixture, period, exact line/side and quote timestamp. Named sites, active profile restrictions, known fee scenarios, expiry and provisional/strict settlement handling apply. No half-time price inference, direct exchange account connection or automatic betting is added.
- Fixed source-setting/reload timing interrupting initial soccer fixture loads, delayed competition replies overwriting newer selections, stale quote labels and attached-offer invalidation after model/settings changes. Malformed browser snapshots are ignored. Added OpenAPI documents and step-by-step NFL/soccer guides. Dashboard release notes show only v1.14.0 and v1.13.0.
- Validation: **262 automated tests** and fixture-backed Chromium workflows at 320/390/768/1440 pixels, including NFL positive/abstention scans and exports, soccer FT/HT math/coverage, exact-event prices, expiry, source conflicts, archives, saved/reloaded cards, malformed requests and competition races. Live provider availability, soccer half-time coverage and prospective forecast calibration remain unverified under this cloud's outbound policy.

## v1.13.0 — Live research desk (October 29, 2026)

- Connected the main Team analyzer to verified completed scores: native NBA/NFL points, MLB runs and NHL goals, with real game dates and original source times. New team selections use team scoring thresholds. Imported history remains selected until changed, explicit examples remain available, and missing/offline history has an honest empty/stale label.
- Added visible-page game checks with pause/resume and Check now controls. Schedules and posted game lists check each minute, team scores every five minutes. Nearby schedule dates cache for one minute and farther dates for five, with shared in-flight requests and per-date source checks. Older provider snapshots cannot gain a new freshness window by passing through another cache layer; explicit NFL refreshes also recheck the shared weekly bundle. History caches now last five minutes and rosters 30 minutes across their nested layers. This control never requests sportsbook prices or starts a Generator scan.
- Preserve stable research during background checks; clear quotes/reports when games disappear or are rescheduled, including time changes under the same event ID. Player history updates on demand and through requested scans; optional provider charges remain separate. Failed schedules never become offline verified fixtures.
- Added experimental NBA model v2: 20/40-game lower-bound pricing checks, recent-window disagreement screens, causal expanding-history replay benchmarks, recent fold summaries and explicit ranking criteria. Net payout after supplied fees and the weaker window determine the shortlist order; candidates still require the existing identity, history, freshness and settlement checks. Forecast calibration and betting profitability are not claimed.
- Reworked the research desk around the supplied reference: charcoal/violet surfaces, compact filters, player rows, selected-site prices, real L5/L10/L20/H2H counts and readable mobile cards. Scan settings fold away after a result; Inspect opens uncertainty, replay and ranking reasons. The design applies once; Settings can restore the previous palette and preserves subsequent choices.
- Validation: 245 automated tests and fixture-backed browser checks at 320/390/768/1440 pixels. Coverage includes final-score charts, real-versus-example state, sane default team lines, cache expiry/corrections, postponements, clock changes, request coalescing, hidden/paused refresh, no price calls during game checks, stable/rescheduled games, model deterioration, ranking math, persisted colors and phone layouts. Live upstream coverage remains unverified under this cloud’s outbound policy.
- Dashboard release notes show only v1.13.0 and v1.12.2. All prior research tools remain included.

## v1.12.2 — Filtered lines & weekly games (October 29, 2026)

- Added filters to All assessed lines for American odds, experimental probability ranges, player team, player/site search and evidence status. Sort by payout, probability or player; clear filters to restore the full assessment order. Team/opponent and probability coverage are visible in the table. Filters use loaded data and do not change the shortlist or exported report.
- Probability bounds exclude limited-data estimates rather than interpreting them as zero. American price bounds compare actual payout, including equivalent -100/+100 prices; invalid and reversed ranges explain what to fix. Expired quotes leave candidate-only views, and table/card/inspector status stays aligned.
- Grouped verified upcoming games by local playing day for the next seven days in Line shopping and the NBA Generator. Day filters, date-labeled options and preserved selections on refresh improve planning. Games without posted price-feed events remain visible but cannot be scanned. Removed the schedule’s 32-game display cutoff.
- Fixed old game-list and price-request errors overwriting a newer league/source selection, guarded missing provider event envelopes and validated explicit schedule-day parameters, including duplicate/invalid values. Date grouping handles UTC midnight and daylight-saving changes.
- Added six proposed roadmap ideas: saved research views, weekly research planner, source coverage explorer, prospective model scorecard, availability change timeline and executable-price review. Dashboard release notes show v1.12.2 and v1.12.1 only.
- Validation: 228 automated tests plus fixture-backed browser workflows at 320/390/768/1440 pixels, including combined filters, unavailable estimates, odds boundaries, expiry, day groups, unpriced games, selected-game refresh preservation and delayed error races. Live provider access remains restricted in this cloud; this release does not claim probability calibration or live market coverage validation.

## v1.12.1 — Named sources & simpler mobile research (October 29, 2026)

- Added shared individual-site selectors in Line shopping and the NBA Generator: Polymarket and Polymarket US stay distinct, and multiple named sites can be selected explicitly. Browser preferences migrate and persist; changing a source never requests prices automatically.
- Resolve explicit site selections against the active Book profile before a price lookup, reject full conflicts, explain partial overlap and exclude unexpected upstream sites. Generator reports include requested/effective/returned source details; empty coverage avoids roster/history lookups and offers an explicit team-moneyline action.
- Added Getting started workflows, a short glossary, numbered Generator steps and named-site profile checkboxes that preserve other saved provider IDs. Moved Get current odds after source selection so the flow follows the page order.
- Added reachable mobile bottom navigation and a scrollable More menu with Escape/focus handling, touch targets, simpler headers and narrow-screen research cards. Source/profile/rule changes invalidate pending Generator results; changed profiles cannot attach outdated Line shopping replies.
- Dashboard and What's New show v1.12.1 and v1.12.0 only. Prices still use The Odds API; direct exchange connectivity and live Polymarket player-prop coverage are not claimed.
- Validation: 218 automated tests, plus fixture-backed browser workflows at 320/390/768/1440 pixels covering exact-site quotes, unavailable player props, profile conflicts, synchronized/persistent choices, pending-result invalidation, guides and mobile navigation alongside existing research features. Cloud outbound restrictions prevent live provider verification; real source coverage and model calibration remain unverified here.

## v1.12.0 — Clearer charts & NBA Pick Generator (October 29, 2026)

- Increased readable type for core controls, tables and notes; added a saved Comfortable/Large reading setting. Fixed long-button and chart-legend overflow on phones, and gave workspace descriptions full width on smaller screens.
- Replaced shrinking SVG charts with readable axes, direct values, exact line markers, source-aware time plots, single-observation support and explicit gaps. Added keyboard/touch details and preserved chart focus across detail-height changes. Removed an unvalidated fair-price label from the performance-chart subtitle.
- Added a separate NBA Pick Generator for one game's points/rebounds/assists/threes lines, plus manual-price scenarios using verified roster history. Matching requests share bounded loads; active book profiles, fee assumptions and settlement preferences apply.
- Added an experimental Beta threshold model, push-aware price calculations, chronological replay, model-rate ranges, explicit evidence/coverage abstentions and reproducible research exports. Results remain labeled uncalibrated; no profitable strategy or next-game accuracy is claimed.
- Existing NBA API, Research Tools, saved keys and latest-two release notes remain included. Live provider coverage still needs independent verification.
- Validation: 211 automated tests, plus fixture-backed browser workflows at 320/390/768/1440 pixels covering reading preferences, chart keyboard controls, manual/live scans, abstentions, strict terms, expiry and exports. The cloud's ESPN live probe was denied by its outbound policy.

## v1.11.0 — PogePicks NBA Sports API (October 29, 2026)

- Added `/api/v1/nba` for teams, rosters, completed player/team games, recent-form comparisons, H2H and verified upcoming fixtures, with canonical/provider-specific identities and an OpenAPI 3.1 guide.
- Connected existing NBA dashboard requests to the shared service. Added private per-user snapshots, original source times, correction counts, partial-window retention, source-failure backoff and bounded/coalesced loading.
- Completed three review rounds: corrected invalid dates, DNP/final flags, ambiguous IDs and conflicting game values; verified persistence/outages and request limits; added preflight validation, safe errors and responsive status/history/export controls in Settings.
- Kept actual provider attribution and explicit missing/historical-team context. No independent live-stat feed, injury source, new sportsbook feed or forecast accuracy claim is introduced. This release includes the cumulative v1.10.5 Research Tools.
- Validation: 189 automated tests and fixture-backed browser checks at 320/390/768/1440 pixels, including API status/history/export and failed-load handling. Live ESPN verification was blocked by the cloud network policy.

## v1.10.5 — Research Tools series (October 28, 2026)

- Completed the six-tool refinement series: alert cooldown/crossing controls, reviewed-rule expiry, exposure concentration limits, portable history provenance, paper-ledger reconciliation and research-tools backups.
- Added regression fixes for concurrent requests, duplicate fills, exact-contract matching, reload persistence, dataset limits and narrow-screen layouts. Dashboard release notes show only this version and v1.10.4.
- Fixed stale backup-preview confirmation, rejected reuse of a paper preview ID for another book, and added filesystem locking plus importable recovery copies. Validated with 165 automated tests and fixture-backed desktop/mobile browser workflows; live paid-provider coverage is not certified by these checks.

## v1.10.4 — Research Tools series (October 28, 2026)

- Added alert visibility/event-start protections, strict reviewed-rule comparisons, reserved-versus-filled exposure, imported-history filters/charts, paper remainder cancellation and settlement corrections, and multiple book profiles.
- Improved all six tools with explicit unknown-data handling, account-fee assumptions and source-aware historical views.

## v1.10.3 — Research Tools series (October 28, 2026)

- Added browser-active scheduled alert polling and rearming, rule-aware comparison groups, exposure grouping controls, import previews and merge protection, partial paper fills and fee-adjusted book comparison.
- All six tools retain their first-release workflows, with private per-user persistence across release folders and additional regression coverage.

## v1.10.2 — Research Tools series (October 28, 2026)

- Six working Research Tools foundations: sportsbook preferences and assumed commissions, source-referenced settlement rules, exact-price alerts, hypothetical exposure mapping, historical CSV imports and a paper-order ledger.
- Alert provider checks require an explicit request budget and interval; local checks use already-loaded quotes. Historical imports retain declared rights and timestamps separately from observed quotes.
- Paper previews, explicit queues, exact-contract repricing, full simulated fills and user-entered settlement use persistent private records. No real-money orders are sent.

## v1.10.1 — Readability & workflow fixes (October 28, 2026)

- Added aligned desktop research rows with L5/L10/L20/H2H cells, explicit sample counts and H2H opponent labels, result strips and source/time disclosures. A saved Rows/Cards preference and automatic cards with expandable mobile filters retain the existing research board data.
- Increased text/label sizes and contrast, aligned filters, grouped sidebar navigation and made mobile menu/release notes accessible. Main workspace navigation keeps the header visible; mobile analysis controls precede the chart.
- Fixed roster refresh resetting custom lines and overwriting selected numeric increments. Preserved the selected line unless the resolved player/stat changes.
- Fixed automatic roster/log sync replacing an explicit CSV import; imported opponents now populate the H2H selector. Explicit Sync latest logs still switches to provider records.
- Fixed write-up angle changes overwriting edited notes; rebuilding a draft is now an explicit action. Global keyboard shortcuts no longer navigate away while a dialog is open.
- Fixed combo removals/clears not persisting with an invalid or blank stake. Plays save independently using the last valid stake; invalid odds edits are labeled unsaved.
- Added an optional dependency-free Chromium regression command covering workflow persistence, import source selection, dialogs/navigation and desktop/tablet/phone layouts. The latest-two release summaries now show v1.10.1 and v1.10.0.

## v1.10.0 — Research studio & persistent settings (October 28, 2026)

- Refreshed the dashboard with charcoal surfaces, violet navigation, league cards, clearer spacing and responsive exact-contract line-shopping cards. Existing appearance choices remain available.
- Added a browser-local research board with search, league/direction filters, snapshot sorting, L5/L10/L20/H2H counts, sample sizes and recent hit/miss/push strips from actual loaded records. Demo records cannot be saved as research cards.
- Added a six-step contextual research checklist with personal session assessments, and editable write-ups with selected historical angles, copy text and escaped SVG image export.
- Moved server-side API credentials to a private computer-account configuration folder shared across extracted releases, with one-time legacy .env migration, atomic restricted-permission writes, environment overrides and persistent removal tombstones. No secrets go into browser storage or public responses.
- Limited dashboard update previews and What’s New to the current and immediately previous release while retaining the complete changelog.
- Retained team history, exact-market/no-vig calculations, observed quote history, NBA combo building and data-source audits. No new prediction, defense-rank or automated betting data is fabricated.

## v1.9.1 — Price & market intelligence (October 27, 2026)

- Added team moneyline, game total and spread market selection for all four leagues, with normalized team selections, null moneyline thresholds, signed handicaps, and two/three-way outcome-set separation.
- Added optional 3/5-season team score history with bounded request batches and explicit coverage limits; older rosters are not treated as current lineup evidence.
- Added exact-contract price ranking with stale/unknown individual quotes excluded by default before selecting the best book; threshold badges compare only the same offered price.
- Added synchronized same-book no-vig probabilities/fair American prices and overround, with incomplete, stale, unknown-time or mismatched-line pairs excluded.
- Added bounded on-disk local quote observations, line/price movement charts, observed-change summaries and CSV exports. Cached responses are deduplicated; no opening/closing or unobserved history is fabricated.
- Added returned sportsbook/market mapping, source timestamps, age updates without API polling, and forced odds refresh with a visible credit-use notice.
- Added an official-source automated-betting feasibility assessment and six future roadmap initiatives. No order-placement or account-login automation was added.

## v1.9.0 — Focused workspaces & NBA combos (October 27, 2026)

- Replaced the single stacked page with focused workspaces, a task-based overview, persistent navigation, mobile workspace switching and browser history support. Research inputs and results survive navigation.
- Moved optional player-provider settings into Settings & connections, folded detailed audits/explanations, and increased spacing and readability. Team score tables use the available width.
- Added an NBA combo builder with manual entry, analyzer/team-research preparation and direct single-quote imports from NBA odds cards or best-price tables.
- Added American/decimal price arithmetic, hypothetical stake, stake-inclusive return, profit, editable/removable plays, copying and browser-local persistence. No historical hit rates are used as prices or joint forecasts.
- Added NBA scope validation, a ten-play limit, duplicate-market protection, and notices for same-game/related plays, unknown game identities, mixed books and stale/unknown quotes.
- Quoted odds retain source metadata; edited prices become manual. Quote imports from a response for an obsolete sport/event selection are discarded.

## v1.8.0 — Team scores & head-to-head (October 27, 2026)

- Added completed team-score history for NBA/NFL/MLB/NHL, using ESPN team schedules with identity matching, final-state checks, validated scores and two seasons of regular-season/playoff coverage.
- New dedicated dashboard section compares both teams' recent scores, scored/allowed/combined averages and records, with last-5/10/20/all, location and game-type filters.
- Added team-score versus combined-game Over/Under research using user-entered lines, explicit pushes and decided-game percentages. Defaults are examples, not sportsbook quotes.
- Added deduplicated head-to-head history from both schedules, preserving selected-team orientation, full returned meeting coverage and small-sample warnings.
- Added source timestamps, empty/partial/failure states, cache bypass, request coalescing and a 15-minute cache. Team-selection changes discard outstanding browser responses.
- Shared server/browser/launcher release version; Windows launcher, release notes and documentation updated. Existing player analysis and optional providers retained.
- Automated tests cover parser rejection, all four scoring units, zero scores, same-day finals, doubleheaders, ties, cache/refresh behavior and Over/Under/H2H calculations. Browser checks use fixtures; live ESPN was blocked by the cloud proxy and remains unverified here.

## v1.7.10 — Authentication & freshness hotfix (October 27, 2026)

- Realtime Sports API key format no longer assumes letters/digits only: opaque keys may contain punctuation. A server-side provider-authentication check now differentiates invalid credentials, denied access, exhausted quota and network problems.
- Save & verify and a separate Test connection button; no keys returned to browsers or shipped in the download. A verification success does not guarantee all athlete game-log endpoints exist.
- ESPN upcoming schedules use single-date requests, filter out started or completed games and disclose partial failures instead of silently showing incomplete month data.
- Data Center distinguishes the time of the last completed game from the time logs were downloaded; cached data cannot be mistaken for a new game.
- Manual odds event refresh bypasses the older server cache; odds quote cache shortened.
- Previous updates retained. Live provider access cannot be guaranteed from the test environment and should be checked locally.

## v1.7.9 — Research workflow polish
- New navigation shortcut, dynamic selection summary, and sportsbook quote-age warning/filter.
- Line increments configurable and persistent; last-40-game selections are restored correctly, and copied summaries now use league-neutral source labeling. No changed odds API request patterns.
- Version numbering and the first-launch What’s New screen updated.

## v1.7.8 — Custom appearance settings
- New Settings & Colors section with instant theme preview, five background palettes, any custom HEX accent, accessibility-aware accent contrast, local persistence, and Restore Defaults.
- Preserves all v1.7.7 analysis, odds, roster, log and API connection behavior.
- Settings do not store or reveal provider API keys.

# PogePicks change history

## v1.7.7 — October 27, 2026
- Added per-stat completed-game coverage cards, source age labeling, last-game date, audit warnings and copyable data-quality reports.
- Added a conservative validation layer that excludes bad dates, ambiguous/unconfirmed same-day data, duplicate game/stat observations and mismatched player fields. Missing stats remain missing.
- Added a persistent, credential-free authorized-provider cache with 30-minute normal TTL, 24-hour stale fallback and atomic writes; repeated simultaneous requests are deduplicated.
- Added temporary rate-limit/authentication cooldown for the optional provider (free feed remains available), and more useful last-success/last-error connection statuses.
- Preserved past dashboard, odds comparison, game-log, CSV fallback and roadmap features.
- Verified 73 fixture-backed automated tests. Live providers and Windows browser environment still require user-side testing.

# PogePicks Release Notes

## v1.7.6 — October 27, 2026
- Rebranded StatEdge as **PogePicks** across the visible website, launcher, server, documentation and release archive.
- Added optional authenticated **Realtime Sports API** player game-log provider for NBA, NFL, MLB and NHL, with athlete/team matching, two-season requests, supported-stat mapping and auto fallback to public league feeds.
- Added a local-server API-key form (new `/api/realtime-configure` endpoint) without sending the private key back to the browser.
- Added an in-app **Roadmap** with accuracy, model calibration and data-integrity milestones; expanded `ROADMAP.md`.
- Kept Real Sports (realsports.io) as a reference link only—its terms do not permit unapproved automated scraping.
- Full test suite includes previous regression tests and new adapter/credential tests. Live key/provider compatibility is not verified.

# PogePicks v1.7.6 — Automatic Player Statistics Upgrade

## v1.7.6 · October 27, 2026

- Added primary league-specific data sources: NBA Stats API, nflverse dated weekly statistics, MLB Stats API, NHL Web API. Automatic per-athlete ESPN fallback remains.
- Resolved cross-provider player IDs by actual name matching (NBA/MLB/NHL) rather than assuming IDs are interchangeable. Ambiguous matches are rejected.
- Extended player game windows with L40 and maintained all-games (current + previous season when supplied) support.
- Player stats now sync when a roster athlete is selected; CSV importing is optional, not required for available supported player statistics. Team stats still require CSV.
- Displays source-specific provenance, freshness / stale flags and sample warnings; does not replace failed real data with fictional data.
- Added local disk caching to preserve previously fetched data across local server restarts, with outage fallback.
- Updated first-launch What’s New screen, versioned Windows launcher, API server version and installation guidance.
- Tested with provider-shaped fixtures; live APIs remain unverified in this environment.

---

# PogePicks v1.7.4 — Four-League Player Analysis + Workflow Upgrade

- Automatic NFL, MLB, NHL player game-log adapters; retain NBA. Ambiguous/missing stats are excluded rather than converted to zero.
- Research summaries, opponent history, descriptive projections and walk-forward backtests operate on supported real game logs in any league.
- Major QoL: side-by-side historical comparison workspace (up to three source-labeled snapshots).
- Major QoL: data center displaying current source, coverage, season and timestamp with refresh control.
- Minor QoL: jump to probability research; reset context filters; show local refresh timestamp.
- ESPN is an unofficial third-party source; we have not verified production responses with your API keys.
- Preserved odds comparison, sportsbook/Polymarket filters, schedule, watchlist and CSV fallback.

---

## v1.7.4 — Plain-language research and section summaries (October 27, 2026)

- Research summary updates when the sport, player, sample window, line or direction changes.
- Hit rates explained as hits/decided games, with ties excluded.
- 95% Wilson uncertainty described as a range for a historical rate, NOT a next-game betting probability.
- Walk-forward test translated into a human-readable error score (lower is better; 0 is perfect) with number of tested games.
- Clear messages for demo data, no real player selected, small samples and insufficient validation.
- Head-to-head and projection panels receive their own contextual plain-language summaries.
- Analyzer chart, game-log, insights, odds, schedule, and best-odds sections receive short guides; explainer accordion defines technical terms.
- No changes to The Odds API, ESPN adapter, or statistical calculations.

# PogePicks release history

## v1.7.2 — cumulative matchup, projection & best-odds upgrade (October 27, 2026)

| Version | Improvements |
|---|---|
| 1.6.8 | Real player head-to-head vs selected opponent; sample warnings; home/away history |
| 1.6.9 | Recency-weighted stat baseline, 25th–75th percentile historical band, user-controlled ×0.8–×1.2 scenario |
| 1.7.0 | Cross-sportsbook exact-line best-odds table; lowest implied break-even percentages |
| 1.7.1 | Per-side provider rankings, best vs worst spread in percentage points, same-book no-vig average, provider timestamps |
| 1.7.2 | Sort/filter/search ranked quotes, detailed provider comparisons, CSV export, copy summary |

**Important:** Price advantage is only the difference in break-even thresholds, NOT a prediction, a positive expected-value conclusion, or a guaranteed result. Comparisons include ONLY selected providers/markets with returned data. ESPN data is unofficial and provider feeds can be partial. The manual exposure multiplier is an assumption, not a modeled minute projection.

## Previous features

# PogePicks v1.7.2 — Sportsbook Filters & Usability (October 27, 2026)

## What's New — v1.7.2
- Added source presets: **US sportsbooks (original default)**, **US exchanges**, and **All US sources**. All-US uses more API credits because it queries several regions.
- Added custom bookmaker selection (1–10), including **Polymarket**, **Polymarket US**, FanDuel, DraftKings, BetMGM, Caesars, theScore Bet, Kalshi and more. Specific bookmakers are passed to The Odds API; the user is not charged for unseen extra books in the comparison view.
- Added **Polymarket only** and **Popular sportsbooks** quick filters. A selected exchange may not post player props for a given event; empty outcomes are accurately labeled.
- Saved selected bookmaker presets and favorites locally. No account required, no API key saved in the browser.
- Added **player search** and **sort by Over/Under best price** in returned odds. Both happen in the browser, without spending additional API request credits.
- Added **Copy line** for sportsbook names, odds and stat line with a cautionary source note.
- Kept independent schedule checks, auto NBA game logs, previously added analysis, watchlists and CSV fallback unchanged.

**Technical:** `/api/event-odds` now accepts `books=us|us_ex|all_us|custom:<bookmaker_keys>`. Bookmaker IDs are validated against a server-side allowlist. Requests use the upstream `regions` or `bookmakers` parameter; cache is partitioned by selection. The Odds API's coverage varies by provider, region, market and subscription.

---

# PogePicks v1.6.0–v1.6.6 — cumulative release notes

**Final build:** v1.6.6 (October 27, 2026). All features below are contained in the v1.6.6 ZIP; separate installers were not issued for each intermediate milestone.

## v1.6.0 — NBA historical game logs
- Auto-request real NBA player game logs after selecting a real ESPN roster athlete ID, not by fuzzy matching athlete names.
- Server-side ESPN public gamelog adapter. Explicit unofficial provider status and transparent fallbacks.

## v1.6.1 — Freshness and accuracy
- Queries current and previous season, deduplicates game IDs, 20-minute caching with manual refresh.
- Shows provider attribution, last fetched timestamp, game count and partial-season warnings.
- Excludes incomplete/undated/unusable stats; missing values remain missing.

## v1.6.2 — Splits and combo categories
- NBA home/away filters from available provider metadata.
- Same-game rebounds+assists, points+rebounds, points+assists, PRA and blocks+steals.
- CSV continues as offline fallback.

## v1.6.3 — Cautious probability research
- Descriptive sample rate, Wilson interval and minimum sample notices.
- Optional opponent-history scenario shrinks the player's head-to-head history toward their overall average; **unvalidated** and unavailable for sparse histories.
- No unfounded injury/minutes/pace corrections; no claims of accurate future win probability.

## v1.6.4 — Odds comparison
- Multiple bookmaker Over/Under offers compared at exactly the same market, player and line.
- Implied break-even probability from American odds and same-book no-vig market estimate when paired sides exist.
- No misleading comparison across different points lines; no EV/edge number without a calibrated model.

## v1.6.5 — Research watchlist
- Save/remove selected props locally, with no account or betting actions.
- Preserves selected sport, athlete, stat, direction and point target in the watchlist text.

## v1.6.6 — Transparent retrospective testing
- Time-ordered walk-forward baseline using past games only, reporting Brier score and count of tested games.
- Export test observations to CSV; label uncalibrated and insufficient samples.
- Onboarding What's New screen lists milestone history; header and package identify v1.6.6.

## Known limitations
- Automatic player game logs: **NBA only**. Other leagues and team logs still require a CSV or future data integration.
- ESPN public endpoint is unofficial and was **not verified live** from this environment; fixture-backed tests pass but upstream API behavior may differ.
- Smoothed rates, opponent scenarios and walk-forward metrics are not calibrated next-game probability predictions.
- Optional The Odds API key from an older version is preserved only if the user copies their **private** `.env` to the new extracted folder.
