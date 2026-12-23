# 3-pointer data: sources and the data check

## Sources, in order
1. **NBA Stats** `playergamelog` (column `FG3M`). Preferred for NBA logs.
2. **ESPN athlete game log** (`site.web.api.espn.com/.../athletes/{id}/gamelog`). ESPN sends made and attempted threes as one column ("3PT" / `threePointFieldGoalsMade-threePointFieldGoalsAttempted`, values like `3-8`); the site keeps the made number.
3. **balldontlie** (optional, `lib/balldontlie-logs.mjs`). Used only if `BALLDONTLIE_API_KEY` is set in the environment. Its game-player-stats endpoint needs a paid balldontlie tier. It is tried when both free sources fail, or when the free history has no 3-pointer values at all; the history is replaced whole, never stitched row by row, and the source is shown on the data.

Nothing is estimated: a game with no readable 3-pointer cell has no 3-pointer row.

## Data check
Pick lab > Simulator > choose a team and player > "Check this player's data sources". It asks ESPN and NBA Stats separately and shows the columns ESPN sent, the first raw 3-pointer cells, how many games each source gave, and the exact error when one fails (`/api/diagnose-threes`). If a player's threes are missing, this shows which source is failing and why.

## Not verified live
The build environment could not reach ESPN, NBA Stats or balldontlie. The parsers follow each provider's documented layout and were tested against fixtures with those layouts only.
