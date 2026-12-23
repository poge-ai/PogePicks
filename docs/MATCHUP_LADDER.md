# Matchup ladder

Where: **Deeper research** → **Matchup ladder** (NBA player points; needs real game logs, not the fictional example data).

## The idea

A sportsbook offers alternate points lines for a player (15+, 20+, 25+), each with its own price. This tool checks each line against how the player has actually done against weak defenses, then compares that with the price:

1. **Pick the weak defenses.** Choose the teams that rank in the bottom 10 on defense against this player's position (guards, forwards or centers). PogePicks does not supply these rankings, so use a source you trust. The number beside each team is how many recorded games the player has against it.
2. **Read the true probability.** For each rung, the share of those games where he scored at least that many points. 15+ means 15 or more, the same as Over 14.5.
3. **Enter the book's odds** (American, such as −600 or +150). The tool shows the probability that price implies.
4. **Compare.** Edge = true probability − implied probability. Fair odds are the price that would exactly match the true probability; a 90% rate is worth about −900.

## Worked example

Against the picked teams he reached 15+ in 18 of 20 games (90%). A book offering −600 implies 85.7%, so the gap is about 4.3 points. Fair odds at 90% are −900, so any price better than −900 looks favorable on paper.

## How much to trust it

- It is a past hit rate, not a forecast. It ignores injuries, minutes, pace, who guards him and how the team is playing now.
- Games against a handful of opponents make a small sample. 18 of 20 is plausibly anywhere from about 70% to 97%. The **95% range** column shows this.
- The **Read** column is deliberately cautious. "Edge holds even at the low end of the range" appears only when the low end of the 95% range still beats the price **and** there are at least 10 games against the picked teams. Otherwise a positive edge is labelled "on paper only".
- Rates of 0% and 100% have no finite fair odds, so they show "Cannot price".

## Privacy and data

Your team picks and the points ladder are remembered in this browser only. Prices are not saved and nothing is fetched from a sportsbook. Game logs come from the same sources as the rest of Deeper research. This tool does not place bets.
