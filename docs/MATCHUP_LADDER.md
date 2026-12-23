# Matchup ladder

Where: **Deeper research** → **Matchup ladder** (NBA player points; needs real game logs, not the fictional example data).

## The idea

A sportsbook offers alternate points lines for a player (15+, 20+, 25+), each with its own price. This tool checks each line against how the player has actually done against weak defenses, then compares that with the price:

1. **Pick the weak defenses.** Choose the player's position (it is filled in from his roster listing) and press **Pick the 10 weakest defenses**, or tick teams yourself. The number beside each team is how many recorded games the player has against it, and the orange `#` is that team's rank against the position (1 = weakest defense).
2. **Read the true probability.** For each rung, the share of those games where he scored at least that many points. 15+ means 15 or more, the same as Over 14.5.
3. **Enter the book's odds** (American, such as −600 or +150). The tool shows the probability that price implies.
4. **Compare.** Edge = true probability − implied probability. Fair odds are the price that would exactly match the true probability; a 90% rate is worth about −900.

## Worked example

Against the picked teams he reached 15+ in 18 of 20 games (90%). A book offering −600 implies 85.7%, so the gap is about 4.3 points. Fair odds at 90% are −900, so any price better than −900 looks favorable on paper.

## Points or 3-pointers

Use the **Stat** menu to switch the ladder between points (15+, 20+, 25+) and 3-pointers made (2+, 3+, 4+). Threes rankings count the 3-pointers each defense allowed to players at a position, read from the same box scores. A game counts toward threes rankings only when every player's 3PT cell was readable. Prices you type are kept separately for each stat.

## Where the defense rankings come from

PogePicks computes them itself from ESPN's public game box scores. For each team it adds up the points scored against it by opposing players, grouped by the position ESPN lists for each player, over the team's last 20 completed regular-season games. Rank 1 allows the most points to that position. Buckets are PG, SG, SF, PF, C, plus G (PG, SG and G) and F (SF, PF and F). A combined label such as G-F counts as its first part.

- The first build downloads one box score per game (a few hundred requests, three at a time) and takes a few minutes. The panel shows progress and the numbers appear when it finishes. Results are saved on the server, so later refreshes only download new games, and rankings are rebuilt at most every 6 hours (never more than once per 10 minutes, even if requested).
- A game counts only if it is final and the players' points add up exactly to the final score. Games that fail this are skipped and noted.
- Teams need at least 8 games to be ranked, and the "bottom 10" is only marked once at least 20 teams are ranked, so nothing is flagged early in the season.
- This describes who scored against a team, by listed position. It does not say who guarded whom. Players with no listed position are left out (the panel warns if that is common).
- API: `GET /api/defense-by-position` (read-only; `refresh=1` is optional and rate-limited).

## How much to trust it

- It is a past hit rate, not a forecast. It ignores injuries, minutes, pace, who guards him and how the team is playing now.
- Games against a handful of opponents make a small sample. 18 of 20 is plausibly anywhere from about 70% to 97%. The **95% range** column shows this.
- The **Read** column is deliberately cautious. "Edge holds even at the low end of the range" appears only when the low end of the 95% range still beats the price **and** there are at least 10 games against the picked teams. Otherwise a positive edge is labelled "on paper only".
- Rates of 0% and 100% have no finite fair odds, so they show "Cannot price".

## Privacy and data

Your team picks and the points ladder are remembered in this browser only. The server saves the computed game tallies (no personal data) under your private configuration folder. Prices are not saved and nothing is fetched from a sportsbook. Game logs come from the same sources as the rest of Deeper research. This tool does not place bets.
