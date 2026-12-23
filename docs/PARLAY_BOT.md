# Parlay bot

A chat-style panel on the Line shopping page. Ask in plain English:

- "Build me a 3 leg parlay", "build a 4 leg threes parlay", "build me a parlay with Jokic in it"
- "What are the best plays tonight?"
- "Is Brunson over 6.5 assists worth a look?"
- Words like **safe** or **longshot** change how legs are chosen.

## What it uses

Only the sportsbook prices you have loaded in this page (every game and market you pressed **Get current odds** for since opening it). It makes no extra odds requests, so it costs no provider credits. It does not call an AI model; it is rule-based and invents nothing.

A line is used only when it is an over/under player prop, its best quote is under 20 minutes old, and at least one book quoted both sides (so a fair, margin-removed price exists).

## What "edge" means here

The edge is how much better the best book's price is than the average no-vig price across the books that quoted that exact line, in percentage points. A "Strong price edge" is 3 points or more. **It is a price comparison, not a forecast.** A parlay's combined chance multiplies the legs' fair chances, which assumes they are independent.

## How legs are chosen

- One leg per player. A requested player is always included, with a warning if his price has no edge.
- Default ("value"): only legs with a positive price edge and a fair chance of at least 35%, best edge first. "Safe": fair chance of at least 60%, most likely first. "Longshot": positive edge with a bigger payout.
- Legs from different games first. A second leg from one game is used only when needed, and flagged as correlated.
- If fewer good legs exist than you asked for, you get fewer legs and the reason. It never pads with bad prices.

Each leg, or the whole parlay, can be sent to the Combo builder.

## Limits

It cannot see games you have not loaded, and it does not check injuries, lineups or minutes. The ladder's hit-rate history is not used in parlay choice.
