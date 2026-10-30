# Model refinement series · v1.14.2–v1.14.4

## v1.14.2 · NBA/NFL recent-form mixture

The recent and longer windows each supply half of the joint win/loss/push scenario. NBA uses 20/40 records; NFL uses 8/16. Each component retains the Beta(2,2) decided-outcome prior and the existing integer-line push prior. The blended conditional chance is the joint win probability divided by one minus joint push probability. This keeps Over/Under/push totals coherent; pushes are never wins. All-push evidence publishes no decided-outcome forecast.

The displayed component-rate range is the outer envelope of the two component 95% Beta intervals, not a calibrated next-game confidence interval or an exact mixture-posterior interval. Shared observations mean the windows are not independent confirmations. Recent/long disagreement, opportunity changes, insufficient evidence and source/rule/freshness checks still block qualification. Every chronological replay fold uses the identical mixture trained only on earlier calendar dates, with an expanding-history baseline shown separately. Fixed-line replay does not test historical betting profit.

Chance ranking orders qualifying lines by the weaker component's lower joint win scenario, then the blended joint win estimate and net value. Value ranking prioritizes the weaker component's fee-adjusted return. Both modes retain one line per player/event and require the existing qualification checks; neither mode silently assumes unknown fees are zero. Rankings are research priorities, not confirmed outcomes.
