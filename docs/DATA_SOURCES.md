# Source selection and verification · October 30, 2026

## NFL

The prior combined NFL release was reachable but its HTTP Last-Modified date was May 7, 2025. A URL returning HTTP 200 does not establish current-season coverage. The update follows [nflreadr's maintained player-stat loader](https://github.com/nflverse/nflreadr/blob/main/R/load_stats.R):

- [2026 weekly player stats](https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_2026.csv): downloaded successfully; Last-Modified October 30, 2026. Approximately 3.3 MB during verification.
- [2025 weekly player stats](https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_2025.csv): downloaded successfully; approximately 8.7 MB.
- [Player ID directory](https://github.com/nflverse/nflverse-data/releases/download/players/players.csv): downloaded successfully. nflreadr [documents ESPN and GSIS identities](https://github.com/nflverse/nflreadr/blob/main/R/load_players.R); the app requires a unique match.
- [Dated game schedules and final scores](https://github.com/nflverse/nfldata/blob/master/data/games.csv): downloaded successfully. Only a unique season/week/team/opponent/game match with final scores and a prior calendar date can supply player records.

The production loader was run against these live endpoints through the cloud's configured proxy. A sample current roster identity returned 21 completed games from 2025–2026, latest dated October 22, with recorded opportunity fields. Legitimate signed yardage, historical team changes, missing stats and ties remain explicit. No API credentials were required or exposed.

Attempts, carries and targets help identify recorded role changes. They do not independently verify current health, active status, starting lineups, snap share or next-game usage. Live Odds API prices and ESPN roster access were not checked here because those hosts are outside this cloud's permitted destinations. Automated end-to-end fixtures exercise their contracts separately.

## Soccer

The app adds two result sources to ESPN history:

- [openfootball/football.json](https://github.com/openfootball/football.json): published fixtures/results with explicit FT and, where present, HT score arrays. The repository identifies its data as [CC0](https://github.com/openfootball/football.json/blob/master/LICENSE.md). Current 2026/27 European and 2026 Brazil files were inspected. Their latest recorded results ended September 20, 2026; the app retains those dates and does not certify them as current.
- [Football-Data.co.uk downloads](https://www.football-data.co.uk/data.php): published CSV result columns including full-time and half-time goals. The five European presets use competition-specific season paths. A [public historical cache and format description](https://github.com/footballcsv/cache.footballdata) was inspected as supporting format evidence; its old data is not substituted for a current feed. This cloud cannot access the website directly, so current endpoint availability is unverified. Requests in the application fail safely and remain attributed.

Record agreement is checked before enriching a missing half-time. Same clubs/date/FT are required; conflicting scores are excluded and qualification is blocked by partial/conflicting data. Cross-provider duplicates count once. Missing periods, source age and unavailable archives stay visible. Model goal rates are not provider xG.

## FotMob

FotMob is useful for manual match, lineup and xG research. It is not connected to the model in this release. Its website is outside this cloud's outbound policy. Additionally, [worldfootballR's project notice](https://github.com/JaseZiv/worldfootballR#news) says its FotMob integration was removed from v0.6.4 following a change in FotMob's terms. That historical notice is supporting evidence, not a claim that current terms were checked live.

No authentication/signature workaround or assumed licensed feed is added. The app provides a normal [FotMob link](https://www.fotmob.com) so the user can inspect additional context manually. A future direct integration requires a permitted, supported data-access method and verified schemas.

## What this establishes

These changes repair stale source selection, improve player identity and score integrity, add observed role evidence, and make missing coverage easier to diagnose. Automated tests and fixture-backed browser workflows verify calculations and integration behavior. They do not demonstrate prospective probability calibration, improved betting returns or guaranteed picks. Those require frozen pregame predictions and held-out outcomes, as described in the roadmap.
