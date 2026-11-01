# Sports data and generators · v1.18.0

This update adds today's soccer results, recovered shooting/usage fields, whole-source partial-history recovery and bounded team-scoring context. See [DAILY_RESULTS_DATA.md](DAILY_RESULTS_DATA.md) for exact fields, guards, source comparisons and limits.


Player scans now support explicit roster IDs, offered-odds ranges, per-scan profile-site overrides and unpriced target research. Soccer adds exact alias/gap joins and bounded verified summary backfills with declared recent coverage. See [NBA_GENERATOR.md](NBA_GENERATOR.md), [FOOTBALL_API.md](FOOTBALL_API.md) and [SOCCER.md](SOCCER.md).

Open **Player picks** and choose NBA, MLB or NHL in the sport picker. NFL retains its own workspace; Soccer retains Goals, Winner, Team shots and Players. Phone navigation remains six tabs: Home, Picks, NFL, Soccer, Prices, More. Each player generator keeps separate inputs/results and uses the same accessible layout, local filters, ranking controls and exports.

## Data added and preserved

| Section | Recorded data retained when supplied | Local API |
| --- | --- | --- |
| NBA | Minutes, field-goal/three-point/free-throw attempts, existing counting stats | `/api/v1/nba` |
| NFL | Attempts, completions, carries, targets, target/air-yard shares, passing/receiving air yards and receiving yards after catch | `/api/v1/football` |
| MLB | Batter hits/bases/RBIs, plate appearances, at-bats, walks, home runs; pitcher strikeouts, exact outs, pitch counts, batters faced and recorded starts | `/api/v1/mlb` |
| NHL | Skater shots/goals/assists/points, goalie saves, recorded ice time, shots faced, shifts and supplied power-play points/starts | `/api/v1/nhl` |
| Soccer | Recorded shots/target counts, optional corners/fouls/cards, verified player game logs and summary fallback, actual minutes | `/api/v1/soccer` |

Fields are optional observations. Exact total-base reconstruction requires a complete recorded hit breakdown and is marked `derivedFrom`; missing inputs are never inferred as zero. Their availability varies by source/athlete. A source may supply counting stats without opportunity fields. The export keeps those gaps visible. No injury, future lineup, pitcher/goalie start, plate-appearance or ice-time forecast is invented. Provider goals are not converted to shots or provider xG.

MLB opponents can arrive as native team IDs without abbreviations. Those IDs now map to canonical franchises. Baseball innings use base-three outs: `6.1` means 19 outs, not 6.1 mathematical innings. Batting and pitching appearances are separate modeling scopes for two-way players. NHL skater and goalie scopes also remain separate; a role's missing ice time is not borrowed from another role.

All four franchise APIs include `data.context` on player-game responses. It describes recorded opportunity means, stat coverage in the latest five appearances, historical location splits and the latest appearance before the scan-day cutoff. Generator evidence uses the same context for its selected statistic. Same-day games remain excluded from model fitting to avoid ambiguous within-day chronology.

## Generator profiles

| Model | Recent / longer records | Longer-window minimum decided outcomes | Minimum chronological tests |
| --- | --- | --- | --- |
| NBA | 20 / 40 | 30 | 10 |
| NFL | 8 / 16 | 12 | 6 |
| MLB batting | 10 / 20 | 15 | 5 |
| MLB pitching | 8 / 16 | 12 | 6 |
| NHL | 20 / 40 | 30 | 10 |

MLB supports hits, total bases, RBIs, pitcher strikeouts and pitcher outs. NHL supports shots, goals, assists, points and goalie saves. Models use the prior-only adaptive joint win/loss/push mixture (25–75% recent weight, learned from earlier outcome log loss), Beta(2,2) decided-outcome components, exact-contract fee assumptions, overlapping-window checks and strictly earlier-date fixed-line replay. Different minimums are engineering choices; they have not been selected through an external accuracy study. All models return `calibrated: false`.

At least four of the latest five recorded role-appropriate appearances need the selected stat. Older complete history cannot mask recent missingness. Unknown fees, stale/partial sources, quote age, conflicting records and settlement checks still apply. Real zero is retained; absent stats are not zero. A shared audit now excludes every stat from a conflicting game and flags partial coverage instead of keeping the first conflicting value.

**Qualified shortlist** retains all price/data checks. If none qualify but sound statistical evidence exists, **Strongest statistical research · price checks not passed** ranks those lines by supported chance. These leaders retain their failed price reasons and are not promoted to eligible offers. Expired quotes cannot enter either current list; explicit stale-line research remains available separately. An empty list is valid.

Selecting **All markets** is explicit. It requests four NBA or five NFL/MLB/NHL markets in one provider HTTP call, with an eight-player/eighty-contract assessment bound across the requested markets. Credit cost depends on markets, regions/sites and the plan, not just HTTP-call count. Reading context, filtering, reranking and sport navigation do not request prices. Background game checks never run scans.

## Soccer improvements

Player research checks up to twenty independently verified team finals. It first tries two season-specific ESPN player logs, requiring the exact athlete ID, historical team/opponent identity, actual minutes and an exact game-ID join to completed regulation fixtures. Missing/unsupported log records fall back to bounded shared box-score downloads. Complete logs avoid redundant summaries. Extra-time/shootout fixtures cannot contribute full-match player statistics to a regulation-only model.

Team-shot research combines the selected club's production with its opponent's conceded shot counts, each contributing half of the joint win/push scenario when both have sufficient records. If the opponent's counts are unavailable, the displayed own-team rate stays explicitly labeled and cannot pass the combined evidence screen. This is an experimental matchup baseline, not a verified tactical/lineup model. Its own-team replay is a proxy and does not validate the combined opponent forecast or betting profit. New soccer-market reports remain `eligible: false`.

See [the soccer market guide](SOCCER_MARKETS.md) for contracts, manual prices and source limits.

## API contract and sources

MLB/NHL expose teams, roster, player games/form, team games, schedule, head-to-head, status and OpenAPI routes using the existing data/meta envelope. Player IDs are ESPN-namespaced identities selected from verified rosters; native MLB/NHL IDs remain separately attributed when supplied. Required team and supported-stat validation happens before provider work. History/roster snapshots have original times and bounded offline fallback; schedules are never certified offline.

Native source references: [NBA Stats](https://www.nba.com/stats), [nflverse data](https://github.com/nflverse/nflverse-data), [MLB Stats API](https://statsapi.mlb.com/api/v1/), [NHL Web API reference](https://github.com/Zmalski/NHL-API-Reference), [Football-Data field notes](https://www.football-data.co.uk/notes.txt). ESPN access remains unofficial. These links describe source provenance, not a claim of live validation in this release.

The cloud policy restricts live sports-provider access, and no personal odds credentials were supplied here. Verification uses provider-shaped fixtures, causal/arithmetic checks, server endpoints, browser workflows, exports and phone layouts. Current live coverage, calibrated future accuracy and profitability remain unverified. This release does not place bets.
