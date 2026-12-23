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
