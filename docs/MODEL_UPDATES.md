# Model refinement series · v1.14.2–v1.14.4

## v1.14.2 · NBA/NFL recent-form mixture

The recent and longer windows each supply half of the joint win/loss/push scenario. NBA uses 20/40 records; NFL uses 8/16. Each component retains the Beta(2,2) decided-outcome prior and the existing integer-line push prior. The blended conditional chance is the joint win probability divided by one minus joint push probability. This keeps Over/Under/push totals coherent; pushes are never wins. All-push evidence publishes no decided-outcome forecast.

The displayed component-rate range is the outer envelope of the two component 95% Beta intervals, not a calibrated next-game confidence interval or an exact mixture-posterior interval. Shared observations mean the windows are not independent confirmations. Recent/long disagreement, opportunity changes, insufficient evidence and source/rule/freshness checks still block qualification. Every chronological replay fold uses the identical mixture trained only on earlier calendar dates, with an expanding-history baseline shown separately. Fixed-line replay does not test historical betting profit.

Chance ranking orders qualifying lines by the weaker component's lower joint win scenario, then the blended joint win estimate and net value. Value ranking prioritizes the weaker component's fee-adjusted return. Both modes retain one line per player/event and require the existing qualification checks; neither mode silently assumes unknown fees are zero. Rankings are research priorities, not confirmed outcomes.

## v1.14.3 · Soccer rate uncertainty and proxy checks

Each venue-shrunk attack/defence rate retains its observed goal sum and exposure. A Gamma-rate approximation supplies variance as shape divided by squared exposure. The fixture's total rate combines the two clubs' attack/defence estimates; moment matching yields a Gamma total-rate distribution and a Gamma-Poisson (negative-binomial) predictive goal distribution. Its probabilities sum below, at and above the exact line. This includes parameter uncertainty under the stated Gamma/independence assumptions; it does not cover all opponent, lineup, covariance or future-condition uncertainty.

Recent period coverage requires recorded FT/HT in at least four of each club's last five matches. The existing minimum game/venue, overall coverage, source age and agreement checks still apply. A provider ID assigned to incompatible fixtures cannot create extra evidence.

Chronological team-total proxy checks use each club's earlier period scores and matching venue, holding out up to twelve recent matches per club. Shared fixtures count once, and all training dates precede the held-out day. Brier scores are compared with neutral and fixed-rate Poisson baselines. At least six proxy outcomes are required; poor scores block qualification. This is a team-total diagnostic, not validation of the full opponent-adjusted fixture forecast, historical prices or profitability. Export includes the exact prediction/training cutoffs and predictive parameters.

## v1.14.4 · Ranking and navigation

NBA/NFL **Ranking priority** defaults to **Best supported chance**. **Best net value** prioritizes the conservative return scenario after supplied fees. Switching priorities reorders the loaded assessment locally; it never requests fresh prices or player history. Main estimates and probability filters show joint win probability, with pushes separate. Break-even requirements apply to decided outcomes. The outer component-rate range also describes decided-outcome rates, not a future-game confidence interval.

Soccer **Signals** shows at most one selection per fixture in its top list. Qualified price scenarios take priority when available. Otherwise the list explicitly labels evidence-aligned signals whose prices are not qualified. Value mode cannot turn an unpriced signal into a value offer. **Inspect** opens the matching card's evidence. Started matches and expired offers cannot enter either top list. Export includes the chosen priority and removes expired offers from the eligible shortlist.

Desktop sport shortcuts and phone **Home / NBA / NFL / Soccer / Prices / More** tabs reach the main workflows directly. Home remembers the last research workspace in this browser; returning preserves loaded controls and reports. **More** retains analysis, saved research, tools, help and settings.

Automated verification covers the mixture arithmetic, causal cutoffs, coherent push probabilities, source conflicts, missing half-time evidence, future-data isolation, ranking objectives, quote expiry and saved-data validation. Browser checks cover both player generators, soccer research, local reordering without provider requests, exports and phone/desktop layouts. These checks establish implementation behavior, not prospective calibration, forecast superiority or betting profitability.
