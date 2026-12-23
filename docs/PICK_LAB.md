# Pick lab

A page (`#lab`) with four tools that build on each other. Everything here is a research aid, not a forecast.

## Simulator (`public/simulator.mjs`)
Resamples a player's recent final games (recent games weigh more; half-life 10 games), adds a little noise, and applies an opponent factor for points and 3-pointers from the defense-by-position rankings (half-strength, clamped to 0.85-1.15). Rebounds and assists get no opponent factor. Output: chance to go over/under with a 95% range, fair odds, typical result. Needs at least 10 recorded games. Results are labelled `calibrated: false` until the scorecard has enough graded picks to say otherwise. It does not know injuries, minutes, rest or pace.

## Daily board (`public/pick-board.mjs`)
Takes the priced NBA player props already loaded in Line shopping, and scores each one: half the books' average no-vig chance, half the simulator's chance (books only when fewer than 15 games are available). Strong disagreement (more than 15 points) is flagged. "Analyze top 8" fetches rosters, game logs and the injury report (one request per player, 3 at a time). Players listed Out are hidden; Doubtful / Questionable / Day-To-Day are flagged and ranked lower. The 50/50 split is a modelling choice, not a measured optimum.

## Tracker and grader (`public/tracker.mjs`)
Picks are stored in this browser only (`pogepicks_tracker_v1`, up to 300). Grading reads the player's final game logs for the pick's date (or a game within 2 days after) and never guesses. Profit needs a price and a stake.

## Accuracy scorecard
For graded picks that saved a simulator chance: Brier score (0.25 = always saying 50%), a calibration table, and a comparison with the price's break-even chance on the same picks (which includes the book's margin). Verdicts need at least 30 graded picks. Closing-line value is not measured because closing prices are not stored.

## Not verified live
The ESPN-backed endpoints (rosters, logs, injuries, defense rankings) could not be reached from the build environment; the page was exercised against mocked responses only.

## Alternate lines, closing prices and minutes

- **Alternate lines.** Line shopping can now request `player_{points,rebounds,assists,threes}_alternate`. These use extra Odds API credits per game, so request them only when you need them. The matchup ladder fills each rung's price from the best fresh loaded Over price at that line (3+ = Over 2.5), from either the alternate market or a main market at the same line. Typing a price overrides it. Alternate markets are often Over-only, so they show a price but no no-vig fair chance.
- **Closing prices** (`public/closing-lines.mjs`). Whenever NBA odds load before tip-off, the latest price per line is kept in this browser; the last one before the game starts is the "close". The tracker shows each pick's movement versus the close, and the scorecard summarises closing-line value. Only odds this browser actually loaded count, and a snapshot more than 3 hours before tip-off is labelled "early" and left out of the summary. Verdicts need 30 picks with a close.
- **Minutes.** The simulator reads recorded minutes: it reports recent versus longer-average minutes and flags a change of more than 15% (also flagged on the board). Entering "Expected minutes" scales the whole distribution by expected / recent-weighted minutes (bounded to x0.6 to x1.5), assuming per-minute output stays the same. It does not guess minutes for you, and it cannot predict who absorbs a teammate's missing minutes.

## Load every game at once

Line shopping has a "Load every game at once" panel (`public/bulk-odds.mjs`, `public/bulk-odds-view.mjs`). It requests the ticked markets (NBA default: points, rebounds, assists, 3-pointers) for every priced, unstarted game on the selected day, two requests at a time, and shows the request count before anything runs. Each request can use provider credits, so alternate markets are off by default. A run stops by itself after three failures in a row (for example, no credits left), and can be cancelled. Results land in the shared pool used by the Pick lab, +EV page, parlay bot and matchup ladder, and feed the closing-price snapshots. "Reload automatically" is off by default; choices are when you open the site, or every 10 or 20 minutes while the page is visible. A run is capped at 120 requests.

## One page (Today's picks)

Everything above now lives on one page. **Load today's slate** fetches the day's games and then each game's prices (see "Load every game at once"), and, if "Check the best lines..." under Options is ticked, runs the simulator on the top lines. Tabs: Best lines, Parlay bot, Price edges, Simulator, My results.

Edges need at least two price sources: with one book, its own margin makes every line look negative. Pick "US sportsbooks" in the Prices from box. If 3-pointer lines are missing, the chips above the table show how many lines each market has; if history is missing, use "Check data". Verified here only against mocked responses; live ESPN, NBA Stats and Odds API behavior is unverified.
