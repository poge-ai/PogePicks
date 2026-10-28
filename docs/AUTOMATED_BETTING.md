# Automated betting: feasibility assessment for PogePicks

Status: the six-tool series through v1.10.5 now includes bounded price alerts and a persistent paper-execution lab with partial fills, corrections, duplicate protection and reconciliation. See [Research Tools](RESEARCH_TOOLS.md). There is no real order-placement endpoint, stored sportsbook login or real-money automation. The provider assessment below was prepared with v1.9.1; live execution access has not been verified.

## What the available evidence establishes

- The Odds API's [official Node.js sample](https://github.com/the-odds-api/samples-nodejs/blob/master/sample-v4.js) demonstrates retrieving `h2h`, `spreads` and `totals`, with usage costs depending on markets and regions. This supports our read-only pricing integration; it is not a bet-placement integration.
- Betfair's [official API-NG sample repository](https://github.com/betfair/API-NG-sample-code) explicitly demonstrates retrieving a market, reading prices, placing an example order and handling rejection. It establishes that an authorized exchange API route exists. The sample is for a UK horse-racing market, not proof of an available NBA execution service for this user.
- Whether a particular execution provider is usable depends on account eligibility, jurisdiction, market availability, API approval and provider terms. We have not verified a suitable NBA execution account or live trading access for the user. Do not assume that an odds-provider key authorizes sportsbook account actions.

The official repositories were read during development. No example order code was executed. No sportsbook credentials were requested or collected.

## Suggested progression

1. **Research alerts:** identify an exact event, selection, period and settlement contract, and notify the user about a qualifying, timestamped quote. An alert is not an order.
2. **Paper execution:** simulate the order lifecycle against collected observations. Track requested odds, quote age, delay, hypothetical fill/rejection and later settlement. Do not claim that paper fills establish real liquidity, acceptance or profit.
3. **Human-confirmed provider adapter:** only after an approved execution API and eligible account are identified, show a concrete order preview containing event, selection, line, odds, stake, fees and settlement rules for explicit confirmation.
4. **Consider limited automation separately:** evaluate provider permission, operational controls and actual trading results before any further work. A code implementation is not authorization to place real-money bets.

## Requirements for a future adapter

Keep pricing and execution credentials separate and server-side. Map the provider event and contract identifiers precisely; never infer an order target from a player name alone. Recheck current odds, accepted line, start time, available size and market status immediately before submission. Use explicit maximum stake/exposure, maximum acceptable price movement, duplicate-order prevention, a kill switch, durable order IDs and reconciliation of uncertain responses. A timeout must not cause a blind resubmission.

Implement provider-specific handling for exchange commission, partial fills, voids, pushes, postponements and settlement corrections. Keep an audit trail and test rejection/network interruption cases in a sandbox or paper environment. Do not build browser-login automation, scrape private betting interfaces or work around a provider's account/access restrictions.

## Recommendation

Use the implemented paper lab and bounded alerts to test the research workflow first. Simulated fills do not demonstrate real liquidity or acceptance. The present research estimates and theoretical combo prices do not establish a validated positive betting edge. Licensed API access and an explicitly authorized execution task would be prerequisites for a later real-money integration.
