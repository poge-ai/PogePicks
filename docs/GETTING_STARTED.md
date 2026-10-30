# Get started with PogePicks

Open the app, then choose **Getting started** in the navigation. On a phone, use **More → Getting started**.

## Research a player

1. Open **Player analysis**, choose a league, team and athlete.
2. Choose a stat and enter your target line, such as 24.5 points.
3. Read the game chart, sample size and source. Check that real game records loaded; simulated examples are labeled.

Team mode now loads verified final scoring history directly: points for NBA/NFL, runs for MLB and goals for NHL. Extra team metrics require an imported source. Data failures leave a visible empty/error state; explicit demonstration examples remain available from CSV backup.

Public game-history feeds do not need an Odds API key. Historical hit rates describe past games and do not establish the chance of the next outcome.

## Compare prices at Polymarket or another site

1. Open **Line shopping → Odds API connection & key**. Paste your Odds API key and select **Save & verify**. The key saves privately on this local server across release folders.
2. Choose a day within the next week, then the matchup and market. Games are grouped by their local playing date; games without a posted price-feed event are labeled and cannot be selected for prices yet. In **Price sources**, choose **Polymarket**, **Polymarket US** or another site. Use **Choose several sites** for up to ten named providers.
3. Select **Get current odds**. Read the exact line, offered price, source, fees and update time together.

The selection saves in this browser and syncs with the Generator. Changing a selection does not request prices. Prices come through **The Odds API**, rather than a direct exchange account connection. Polymarket and Polymarket US are separate sources. Your feed access and the site's posted markets determine coverage; NBA player props may be unavailable. If nothing is returned, choose another site or try moneylines/game totals, then request prices again.

If the app says the site is excluded by your Book profile, open **Research tools → Book profiles**, edit the active profile, and check the named site under **Available sites**. Save the profile, then retry. No checked sites means all returned sources are allowed. Advanced IDs preserve other saved providers.

## Run the NBA Generator

1. Open **NBA Generator** and select **Load verified NBA games**, then choose a matchup.
2. Choose your market and price source. Review the active Book profile and saved fee assumptions. Blank fees mean unknown; entering 0 explicitly assumes no winning-profit commission.
3. Select **Find NBA research candidates**. Read the historical results, experimental estimate, uncertainty, reasons and source times. Open **All assessed lines** to filter odds, probability ranges and player teams, or sort the results without requesting more prices. An empty shortlist means no line met all checks.

Provider requests can consume credits. The app runs a scan only when requested. **Manual line research** uses your supplied price with actual player history; it does not verify a posted offer. See [NBA_GENERATOR.md](NBA_GENERATOR.md) for assumptions and calculations.

## Choose players/odds and recover an empty NFL scan

Open **Choose players & odds range**, load the two rosters, select up to eight athletes, and set an optional American-odds range before generating. Leaving these choices blank scans any matched players at any returned price. These scan choices affect the actual shortlist; table filters afterward only change the view.

An empty NFL result from Polymarket does not mean the football model rejected every player: those sources may have no posted player props. Choose **Choose US player-prop sources**, review the visible source/profile choices, then submit. Switching sources itself does not request prices. For statistics without any posted odds, choose **Research a player without feed prices**, select a real roster player, target and side, then evaluate. Unpriced research cannot establish betting value.

Soccer cards distinguish FT and HT coverage for each named club. Use **Show period → Full-time only** and **Data coverage → Estimates with enough data**, or explicitly refresh the selected match's history. Missing first-half scores remain missing and do not prevent full-time analysis.

## Private online access

To use PogePicks on your iPhone while your computer is off, follow [Private hosting](PRIVATE_HOSTING.md). The v1.17.1 update includes a Render blueprint, website password protection and persistent data directories. Deploy it through your own hosting account after reviewing the instance/disk cost. The hosted site has separate API-key storage; enter keys once there. Downloading a ZIP to the phone does not run the Node server.

## On your phone

Use the bottom tabs for **Home / Picks / NFL / Soccer / Prices / More**. **More** opens player analysis, saved research, tools, help and settings even when you have scrolled down. Tap More again or press Escape to close it. Home offers a link back to your last research workspace. Book profiles and saved research use cards on narrow screens. Long game charts scroll sideways so their labels stay readable. **Settings & connections → Text size** saves Comfortable/Large for this browser.

## Keep game data current

The top status bar offers **Pause updates / Resume updates** and **Check now**. While the relevant page is visible, schedules/posted game lists check every minute and team scores every five minutes. This control does not fetch sportsbook prices or run the Generator. Player history updates when selected/refreshed or used in a requested scan; optional provider charges still apply. A fetch time and the latest completed-game date describe different things—check both.

## Read the new projections table

After generating a report, scan controls fold away and the projection table opens. **Best supported chance** ranks qualifying lines by the weaker recent/long window's lower win scenario. **Best net value** prioritizes the conservative return after supplied fees. Changing the priority reorders loaded research without fetching prices. NBA uses 20/40-game windows; NFL uses 8/16. **Chance** stays experimental and treats pushes separately; L5/L10/L20/H2H cells describe actual past games. Use **+** or **Inspect** for reasons and replay checks. A small sample, changed recent form or unsuitable price can leave a line unranked. Use **Change game / sources** for another scan.

The update applies the charcoal/violet design once. Settings retains all palettes and offers **Restore previous colors**. Subsequent custom choices survive reloads.

## NFL Football and Soccer Over/Under

Use the **NFL** or **Soccer** phone tab, desktop sport shortcut or sidebar link.

For NFL, choose **Scan NFL market → Load verified NFL games**, select a passing/rushing/receiving/receptions/TD market and price source, supply fee assumptions and request a scan. **Manual line research** works with supplied prices and roster history. Read [the football guide](FOOTBALL_API.md) for the 8/16-game model and API.

For soccer, choose a competition, then **Analyze match**. The **Signals** view separates FT (90 minutes plus stoppage) and HT (first half), with recorded-score coverage and current-season/recent rates. Its top list keeps one selection per match and distinguishes qualified prices from unpriced research signals. Select **Inspect** for the forecast assumptions and chronological proxy checks. Open the model settings to select an exact goal line, enter a manual price or explicitly request matched full-time prices. **Saved** keeps dated local cards; **Teams** displays recorded scores and club averages. Read [the soccer guide](SOCCER.md). Missing HT scores remain missing, and all forecasts remain experimental.

### When the NFL scan has no picks

Read **Why no qualified picks?** before changing your inputs. A blank fee means unknown, not zero; supply your actual fee or an explicit scenario. Check source coverage if no lines were returned, and inspect **All assessed lines** for history, role-change, uncertainty or settlement reasons. The update repairs current NFL statistics and alignment without guaranteeing that every scan will qualify a pick. [Data sources and verification](DATA_SOURCES.md) explains the new NFL and soccer records and the FotMob research link.

## NFL zero-lines result

If a report says no players were assessed, read the coverage heading. **Quotes need a current update** means source timestamps failed the price-age check, not that the algorithm rejected every player. Use **All 5 NFL player markets**, refresh explicitly, or choose **Assess returned lines for research** to inspect statistics while keeping expired prices out of the shortlist. Provider credits may apply to explicit market requests. See [the NFL guide](FOOTBALL_API.md).

## More soccer markets

In Soccer → Signals, choose **Winner**, **Team shots** or **Players**. Winner keeps Draw alongside both teams. Team/player targets need recorded statistics; missing data stays unavailable. For a player, load the selected team's verified roster before running the scan. **Over 0.5** means one or more. These new reports export separately and remain experimental research, with no verified posted offer. See [the market guide](SOCCER_MARKETS.md).

## MLB and NHL player picks

Open **Player picks** (phone: **Picks**), then select **MLB** or **NHL**. Each sport keeps its own scan settings/results. Load games, choose a market/source, supply your fee assumptions and request one scan. Manual research uses a verified roster with your supplied price. MLB supports batter hits/bases/RBIs and pitcher strikeouts/outs; NHL supports shots/goals/assists/points and goalie saves. A future starting role is not verified.

Open **Recorded opportunity & stat coverage** in a result for actual volume, recent missingness and appearance context. If no price qualifies, statistical leaders can still be inspected, clearly labeled with failed price checks. Read [SPORTS_DATA.md](SPORTS_DATA.md) for exact modeling scopes and limits.

## Review today's finished soccer games

Open Soccer → Matches and choose **Match status → Finished**. Completed games stay visible through your device's local day. Expand **Recorded match results** for available FT/HT scores and source statistics. Use **All statuses** to return to upcoming fixtures. New scans are only available before kickoff. Earlier loaded/saved pregame goal research can show a historical target result once the matching final score is recorded; it is not a new forecast or verified sportsbook settlement.

Generator evidence now includes recorded team/opponent scoring context and additional shooting/usage data when supplied. These records describe history and role changes; they do not verify future lineups or guarantee a successful pick.
