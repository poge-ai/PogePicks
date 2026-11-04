/** Keep the newest release first. UI always selects current + immediately previous. Full history: CHANGELOG.md. */
export const VERSION='1.22.0';
export const RELEASES=[
 {version:'1.22.0',changes:[
  'Choose up to six games for a scan in NBA, NFL, MLB, NHL and soccer goal research. Each game keeps its own history and quote times; a failed game does not discard successful player reports.',
  'Add selections across games and sports to My picks, including soccer Winner, Team shots and Players. Keep original lines, prices and timestamps, review expired or historical research, remove selections and export the list.',
  'Reject blank/nondecimal soccer scores, conflicting club IDs and explicitly wrong competition directories; refresh older cached score snapshots. Rankings preserve unconditional win chance and push-adjusted bounds, prefer stronger evidence when estimates tie and avoid crowding a slate shortlist with one game. No data, combo probability or accuracy improvement is invented.'
 ]},
 {version:'1.21.0',changes:[
  'Soccer can explicitly include verified games in progress for Goals, Winner, Team shots and Players research. New scans use history from before kickoff and retain the actual game time; finished games stay unavailable.',
  'Refresh posted soccer lines during play, or opt into one refresh per minute while viewing visible goal Signals. Requests bypass the price cache, preserve provider quote timestamps and never rewrite prior reports. Provider coverage and price credits still apply.',
  'Player-pick workspaces add Refresh posted lines for NBA/NFL/MLB/NHL, including started games. Refresh failures retain the previous report. During-play estimates remain full-game historical research, without current-score or remaining-time adjustments or live-pick qualification.'
 ]},
 {version:'1.20.1',changes:[
  'Sparse Champions League goal histories can use verified domestic club form. Exact ESPN club IDs identify each domestic competition; completed regulation records keep their real competition and source.',
  'UCL + domestic form is the default for new UCL goal scans, with a Champions League only option. Cards, exports and saved snapshots show each competition’s contribution and note that league/opponent strength differs.',
  'The existing sample, venue, chronological replay and price checks remain. Missing half-time scores, unverified affiliations and source outages stay unavailable; no scores or prices are invented.'
 ]},
 {version:'1.20.0',changes:[
  'UEFA Champions League joins Soccer Over/Under with its own verified fixtures, competition-only history, FT/HT goals research and explicit full-time price requests. Knockout totals exclude extra time and shootouts; sparse history remains unavailable.',
  'Player research adds local L5/L10/L20, venue, opponent and minutes filters, outcome charts and recorded matchup context. Saved manual scenarios retain different targets, opponents and prices. Player selection shows the count and prevents scans above eight players.',
  'Soccer keeps loaded research when a schedule refresh fails and removes unverified fixtures from current shortlists. Status filters clear mismatched prices, split player-log categories retain recorded statistics, and private hosting supports lightweight HEAD health checks. These refinements do not establish live provider coverage or forecast accuracy.'
 ]},
 {version:'1.19.0',changes:[
  'Player research stays available during games. Verified in-progress matchups support full-game historical line research; unpriced games open player-target research. No live score or remaining-time probability adjustment is implied.',
  'Saved player picks on this device reopen scans after kickoff and reload. Background game checks preserve loaded reports; expired and started-game prices stay outside the current-price shortlist.',
  'Recent and longer histories learn bounded blend weights from earlier-game forecast log losses. Replay includes win/push/loss scores, preserves date boundaries and excludes active-game records. Synthetic validation does not certify live accuracy.'
 ]},
 {version:"1.18.0",changes:["Soccer keeps today’s finished and observed in-progress matches in your local day, with recorded scores and status filters. Pregame reports remain reviewable after kickoff; new scans and prices require an upcoming fixture.", "Player feeds recover NBA three-point composites and shooting volume, NFL carries/targets/completions, MLB total bases from complete recorded hit breakdowns, and NHL workload/special-team time. Missing fields remain unknown.", "Partial native player history can use a complete comparable ESPN history as one source, with exported coverage comparisons. Per-category NFL usage is retained without overwriting conflicting observations.", "NBA/NFL/MLB/NHL generators add bounded team-scoring context and recorded workload-change review. Soccer adds recorded possession/passing context. Descriptive context does not manufacture probability adjustments or certify predictive accuracy."]},

 {version:"1.17.1",changes:["Optional private hosting adds a website username/password while preserving local desktop mode. Pages, assets and APIs require sign-in; writes use the configured HTTPS origin.", "A Render blueprint configures Node startup, a persistent private data disk and a minimal health check. A step-by-step iPhone hosting guide covers setup, passwords, saved keys and updates.", "Hosted mode refuses incomplete access settings. Bounded failed-login attempts, private cache headers and password rotation are checked alongside existing research workflows. No hosted service has been deployed or billed by this update."]},

 {version:"1.17.0",changes:["Choose up to eight roster players and an American-odds range before a player scan. The service applies those choices to both assessed lines and shortlisted research, with no broader player or price substitution.", "NFL empty-source results keep setup visible and offer explicit US player-prop source recovery. An optional per-scan profile-site override retains saved fees and settlement checks; no price request runs until you submit.", "Unpriced line research evaluates an actual roster player's chosen threshold without an odds connection or invented betting price. It cannot qualify as a priced pick.", "Soccer corrects club-name joins, fills archive schedule gaps and backfills recent recorded half-time/team statistics from verified summaries. Period/coverage filters, named-club counts and history refresh clarify which estimates have sufficient evidence."]},

 {version:"1.16.0",changes:["Player picks now includes separate NBA, MLB and NHL generators under one sport picker. NFL and soccer retain their workspaces, with explicit source and quote-age recovery.", "APIs retain recorded opportunity data and expose recent coverage/context. MLB/NHL add audited versioned services; native MLB team IDs and exact pitcher outs are normalized.", "Generators use role-appropriate samples, recent missing-stat checks and clearly labeled statistical leaders when no price qualifies. Conflicting game records are excluded.", "Soccer player history expands to twenty verified appearances with game-log and box-score fallback. Team-shot research adds opponent conceded counts, without inventing missing data or claiming calibrated accuracy."]},

 {version:"1.15.0",changes:["NFL scans now distinguish absent markets, old/unknown quote times, identity failures and assessed lines. Explicit all-five-market requests and fresh-price retries retain exact sources and original quote times.", "Old returned lines can be assessed only through an explicit research action; expired prices remain excluded from the shortlist. Empty scans hide irrelevant table filters.", "Soccer adds compact Goals, Winner, Team shots and Players controls. Three-way match results retain Draw; recorded shots, player appearances and minutes power separate experimental target estimates.", "Soccer source coverage remains explicit. No missing shot/minute is inferred from goals, and new market estimates are research rather than verified executable picks."]},

 {version:"1.14.4",changes:["Choose Best supported chance or Best net value in player research. Ranking loaded results is local and does not request prices. Win, push, loss and fee-adjusted value remain distinct.", "NBA, NFL and Soccer are directly reachable through sport research shortcuts and phone navigation. Home offers a short research path and a remembered last-workspace link.", "Soccer offers ranked one-per-fixture signals, filters, priced-pick separation and exported ranking choices. No weak-data or expired quote is promoted simply to fill a shortlist."]},

 {version:"1.14.3",changes:["Soccer goal estimates integrate Gamma rate uncertainty through a moment-matched Gamma-Poisson distribution instead of treating fitted rates as exact. FT/HT stay separate.", "Added prior-only team-total proxy replay, recent period-score coverage checks and provider-ID conflict detection. The proxy does not validate the full opponent-adjusted fixture forecast.", "Soccer reports expose predictive parameters, replay evidence and separate qualified-price shortlists from unpriced historical signals; one selection per fixture."]},

 {version:"1.14.2",changes:["NBA/NFL threshold forecasts now blend recent and longer joint win/loss/push scenarios. Prior-only replay uses the identical forecasting formula; component intervals and evidence remain exported.", "Chance and net-value ordering are separate. Chance prioritizes the weaker component’s supported win rate after allowing for pushes; only fully qualified lines can enter a shortlist.", "Added coherent all-push handling and duplicate opponent/venue conflict checks. These remain experimental models, without prospective accuracy or profitability claims."]},

 {version:'1.14.1',changes:[
  'NFL controls, labels, tables and phone cards now share the NBA layout styles. No-pick reports explain missing fees, history, pricing and validation checks while keeping assessed lines available to inspect.',
  'Replaced the legacy NFL stats file with current season nflverse weekly files, verified ESPN-to-GSIS IDs and final schedules. Prior-team games remain attached to the same player; recorded attempts/carries/targets expose role changes.',
  'Soccer adds openfootball and Football-Data result checks and recorded half-time backfill. Exact clubs/date/FT must agree; conflicts are excluded, shared games are counted once and older source coverage stays visible. FotMob is linked for manual research; its data is not connected.'
 ]},
 {version:'1.14.0',changes:[
  'NFL Football adds a shared data API for 32 teams, audited player history, final scores and matchups, plus a dedicated passing/rushing/receiving/receptions/TD Generator with 8/16-game evidence windows and exact-price checks.',
  'Soccer Over/Under adds seven competition presets, upcoming matches, FT and recorded HT goals models, evidence-aligned signals, saved browser snapshots and team archives in an amber/teal mobile workspace inspired by the supplied reference.',
  'Explicit full-time price requests match both clubs and kickoff, honor named sites and profiles, and recheck exact contracts, fees and quote age. Missing scores remain unavailable; forecasts are experimental and live provider coverage remains unverified.'
 ]},
 {version:'1.13.0',changes:[
  'Real team scoring history now loads directly in the analyzer. Visible-page game checks have pause/manual controls, near-date schedule caches refresh each minute, history caches last five minutes and roster caches last 30 minutes. Missing/offline sources stay labeled.',
  'NBA model v2 compares recent 20-game and 40-game evidence, checks recent chronological replay against a prior-only expanding baseline and ranks qualifying lines by the weaker lower-bound return after supplied fees. Reasons, parameters and evidence are exported; forecasts remain experimental.',
  'A charcoal/violet research desk inspired by the supplied reference: compact filters, projection rows, real L5/L10/L20/H2H counts, expandable evidence and readable phone cards. Scan controls fold after a result; previous colors can be restored in Settings.'
 ]},
 {version:'1.12.2',changes:[
  'Filter All assessed lines by American odds, experimental probability range, player team, name/site and evidence status. Sort by payout or model estimate and inspect each line. Filtering uses the loaded report and never requests prices.',
  'Plan the next seven days with games grouped by local playing date. Day selectors in Line shopping and the Generator distinguish verified fixtures from posted price-feed events; all verified games remain visible beyond the old 32-game cutoff.',
  'Fixed stale game-refresh failures, preserved valid matchup selections and aligned expired-price status across cards, tables and inspectors. Added six proposed roadmap ideas for saved views, weekly planning, coverage, prospective calibration, availability changes and executable-price review.'
 ]},
 {version:'1.12.1',changes:[
  'Choose an individual price source, including separate Polymarket and Polymarket US choices, in Line shopping and the NBA Generator. Choices stay in sync and save in this browser. Coverage depends on the connected Odds API feed.',
  'A Getting started workspace explains player history, current prices and Generator research in short steps. Empty source results offer a clear next action without automatically requesting more prices.',
  'Phone navigation stays within reach, Book profiles use named-site checkboxes, and research tables become readable cards. Named-source/profile conflicts and settings changes during pending scans now have explicit handling.'
 ]},
 {version:'1.12.0',changes:[
  'Larger readable type, saved Comfortable/Large text settings, clearer chart axes, value labels and line markers, plus keyboard/tap details. Small screens scroll long game histories instead of shrinking chart text.',
  'A separate NBA Pick Generator compares points, rebounds, assists and threes with real roster history, current exact-contract prices, supplied fees and settlement rules. Manual scenarios work without requesting sportsbook prices.',
  'Experimental model estimates remain separate from historical rates. Chronological replay, uncertainty, source times, explicit abstentions and evidence exports explain every result. Model probabilities and strategy profitability are not validated claims.'
 ]},
 {version:'1.11.0',changes:[
  'PogePicks NBA API: consistent team/player identities, audited player and team games, recent-form summaries, head-to-head results and verified upcoming fixtures. Existing NBA dashboard requests now share this service.',
  'Three improvement rounds added source-identity/DNP/conflict checks, private snapshots with outage recovery and correction tracking, bounded requests, API documentation and a responsive status/history panel in Settings & connections.',
  'NBA source attribution, original retrieval times, missing coverage and offline snapshots stay visible. Public stats feeds need no new key; sportsbook odds retain their existing provider. All v1.10.5 Research Tools are included.'
 ]},
 {version:"1.10.5",changes:["Completed the six-tool refinement series: alert cooldown/crossing controls, reviewed-rule expiry, exposure concentration limits, portable history provenance, paper-ledger reconciliation and research-tools backups.", "Added regression fixes for concurrent requests, duplicate fills, exact-contract matching, reload persistence, dataset limits and narrow-screen layouts. Dashboard release notes show only this version and v1.10.4."]},

 {version:"1.10.4",changes:["Added alert visibility/event-start protections, strict reviewed-rule comparisons, reserved-versus-filled exposure, imported-history filters/charts, paper remainder cancellation and settlement corrections, and multiple book profiles.", "Improved all six tools with explicit unknown-data handling, account-fee assumptions and source-aware historical views."]},

 {version:"1.10.3",changes:["Added browser-active scheduled alert polling and rearming, rule-aware comparison groups, exposure grouping controls, import previews and merge protection, partial paper fills and fee-adjusted book comparison.", "All six tools retain their first-release workflows, with private per-user persistence across release folders and additional regression coverage."]},

 {version:"1.10.2",changes:["Six working Research Tools foundations: sportsbook preferences and assumed commissions, source-referenced settlement rules, exact-price alerts, hypothetical exposure mapping, historical CSV imports and a paper-order ledger.", "Alert provider checks require an explicit request budget and interval; local checks use already-loaded quotes. Historical imports retain declared rights and timestamps separately from observed quotes.", "Paper previews, explicit queues, exact-contract repricing, full simulated fills and user-entered settlement use persistent private records. No real-money orders are sent."]},

 {version:'1.10.1',changes:[
  'Larger, clearer text and aligned desktop research rows inspired by the supplied reference. Switch between rows and cards; phones keep a readable card layout.',
  'Grouped navigation, a working mobile menu and visible What’s New access. Player controls appear before the chart on smaller screens.',
  'Fixed roster refresh resetting custom lines and line increments, imported CSV logs being replaced by automatic sync, and missing opponent choices for imported records.',
  'Fixed cleared or removed combo plays returning after a blank/invalid stake, and changing write-up angles erasing edited text.'
 ]},
 {version:'1.10.0',changes:[
  'A refreshed charcoal workspace with violet navigation, compact stat tiles, clearer spacing and responsive line-shopping cards.',
  'Research board: save actual loaded lines, search and filter your cards, compare L5 / L10 / L20 / H2H counts and inspect recent-result strips. Cards are dated snapshots, not generated picks.',
  'A six-step research checklist and editable write-ups with counted historical angles, copied text and downloadable research images.',
  'API keys now save in a private computer-account folder shared across releases. Existing keys in this release’s .env migrate automatically; saved keys never go to browser storage.',
  'Dashboard and What’s New show only this release and the immediately previous release. Full release history remains in CHANGELOG.md.'
 ]},
 {version:'1.9.1',changes:[
  'Team moneylines, game totals and spreads alongside player props, with exact-contract best-price comparison and stale-quote filtering.',
  'Synchronized same-book no-vig prices, locally observed line/price history, CSV exports and sportsbook market coverage mapping.',
  'Optional deeper team score history, six roadmap initiatives and an assessment of authorized API and paper-execution approaches.'
 ]}
];
export function recentReleases(releases,current=VERSION){const index=releases.findIndex(r=>r.version===current);return index<0?[]:releases.slice(index,index+2);}
export const CHANGES=recentReleases(RELEASES).flatMap(r=>r.changes.map(change=>`v${r.version} · ${change}`));
