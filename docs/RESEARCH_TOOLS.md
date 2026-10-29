# Research Tools series: v1.10.2–v1.10.5

The six roadmap initiatives share a local Research Tools workspace. Use the sidebar or mobile menu. Every tool starts with empty user data; no sample prices or sportsbook policies are silently treated as real.

## v1.10.2 foundations

- **Book profile:** choose available book IDs and a region preference. The loaded odds comparison hides books excluded by the active profile. Profit commissions are user assumptions; they do not certify eligibility, actual exchange billing or account access. A blank book list shows all returned books.
- **Rules:** choose a loaded quote or manual scenario, record its book/league/market/outcome set, period, overtime, push/void policy and the policy reference you reviewed. Paper previews capture a copy. Policies are user-reviewed, not app-certified.
- **Alerts:** save an exact book/event/selection/line and minimum American price. Check loaded quotes without new requests, or explicitly arm a capped request session and Poll once. Known timestamps must be no older than 20 minutes. The per-UTC-day cap counts alert request attempts conservatively; manual odds requests and provider credit billing are separate. A failure can still use an attempt. No server-side scheduler runs after the page closes or the server restarts.
- **Exposure:** inspect hypothetical open/reserved paper stake, optionally including the current NBA combo. Each ticket is counted once per group; game/team/selection groups overlap. Unmapped teams remain unknown. This is not a correlation estimate or joint win forecast.
- **History:** import CSV snapshots or a provider-supplied backfill file, with source/usage reference and a permission declaration. Required columns are `sport,eventId,market,participant,side,point,price,bookmakerKey,updatedAt,observedAt`. Optional columns include bookmaker, settlement, eventLabel and team. Use ISO timestamps, blank point for moneyline, canonical API market keys and Over/Under side values in lowercase. Quote time must be at/before observation time, and observations cannot be future-dated. Files are limited to 2,000 rows / 1.5 MB and total imported storage to 10,000 rows. Import is atomic; invalid rows reject the file. Identical within-file records are skipped. Sources remain separate from `.cache/market-history` observations. No paid historical API backfill runs automatically.
- **Paper lab:** choose a loaded or explicitly manual quote, enter hypothetical USD stake, delay and minimum acceptable price. Create a preview, queue it, then simulate a full fill using a fresh exact-contract quote. A worse price rejects the request. Settle filled orders as win/loss/push/void. Returns use the captured profit-commission assumption. Paper fills assume liquidity and never place an order or change a sportsbook balance.

## Storage and privacy

Settings, imported datasets and paper receipts persist in `research-tools.json` beside the private per-user credentials file. No credentials are stored in this research file. Atomic mode-0600 writes and filesystem-locked mutations protect ordinary concurrent updates, including two server instances sharing a folder. Prefer running one server per private folder. A malformed file is not silently replaced. Browser-local board cards and NBA combos retain their existing storage scope.

The local API is `GET /api/tools` and JSON `POST /api/tools`. Mutations reject remote origins. Alerts use server-side budgets, interval checks and an in-flight lock; arming never itself fetches paid odds. A server restart always leaves monitoring paused.

## Release progression

| Release | Focus |
| --- | --- |
| v1.10.2 | Working foundations for all six tools |
| v1.10.3 | Scheduling, comparison integration, import preview and partial-fill refinements |
| v1.10.4 | Strict rules, visibility guards, history exploration, corrections and multiple profiles |
| v1.10.5 | Cooldowns, expiry, concentration limits, reconciliation and portable backups |

## v1.10.3 refinements

- Opt into automatic polling while the page stays open. Arming with the checkbox off keeps checks manual. Each scheduled tick uses the same server budget/interval lock. A reload does not resume automatic polling. Rearm a triggered alert explicitly to notify again.
- Price comparisons use recorded rule signatures (period, overtime, push and void policy). Different recorded signatures and unreviewed groups stay separate. A group with unreviewed rules is explicitly price-only; source review remains the user’s responsibility.
- Exposure groups can be selected individually and show each group’s overlapping share of total hypothetical open stake.
- Preview/validate a historical file before importing. Re-imports with the same source reference and origin merge exact duplicate observations instead of inflating the dataset.
- Simulate partial fills with explicit USD fill size. Integer cents enforce remaining-stake limits; repeated fill IDs return the original receipt, and reused IDs with changed values are rejected. Settlement closes any unfilled remainder.
- Profile comparison ranks fee-adjusted decimal payouts within exact contracts. Commissions apply only to single-winning profit; actual exchanges may charge differently across a net market position.

## v1.10.4 controls

- Automatic checks pause when this page is hidden or closed and require explicit arming to resume. Event starts stop the server session. Shared persisted intervals survive rearming; stale pause tokens cannot stop a replacement session. Alert polling sends one odds request per reserved attempt; manual requests and provider billing remain separate.
- Optional strict mode isolates every unreviewed/incomplete book from comparable rule groups. Strict paper previews/queues/fills require matching captured and current reviewed terms. User-entered policies are still not provider-certified.
- Exposure separates simulated filled positions, pending reserved stake and an unsubmitted combo scenario. Saved research lines without stakes are shown as unassigned, not zero-risk bets. Settled orders leave open exposure.
- Historical filters select provenance, event, book and market. Source-specific charts keep actual dots and gaps over 30 minutes unconnected, and do not mix imports with local observations. Conflicting same-source book/contract/timestamp prices reject the import.
- Cancel the unfilled remainder of a partial paper order without deleting its fills. Corrections require a reason and retain prior settlements; displayed returns derive from the current settlement, without adding payouts twice.
- Save up to five profiles and activate them independently. Apply an active profile to request controls explicitly; it changes the selected region/books without fetching prices. Requests support up to ten known custom book IDs; broader/unknown lists retain regional requests plus display filtering. Paper previews retain the fee assumptions captured at creation.

## v1.10.5 reliability and recovery

- Alerts support **Once until rearmed** and **Fresh threshold crossings**. After the first match, another crossing needs a later timestamped nonmatching quote followed by a matching quote, and obeys a configurable 0–86,400-second cooldown. Repeated provider timestamps and missing/old observations do not create new crossings. Monitoring remains opt-in, pregame and subject to the persisted shared interval/budget.
- Choose a review lifetime of 1–365 days for settlement policies. Expired, incomplete and future-dated reviews do not qualify in strict mode. Mark a policy reviewed only after checking its cited source. Fee assumptions remain separate from settlement terms: a missing commission is **unknown**, not a ranked zero-fee offer. Enter `book_id=0` explicitly when a zero-fee scenario is intended.
- Set an advisory hypothetical open-stake limit and a maximum known-group share in the exposure panel. Warnings describe overlapping concentration; they do not block orders, invent a stake for research cards or calculate correlation. Unknown team mappings are not claimed as known concentration groups.
- CSV exports retain source reference, origin kind and import identity, with original provenance preserved when reimported under a new declared source. Only the ten basic columns listed above are required for an import. Backfill means importing an authorized historical file; no paid historical API adapter runs automatically.
- The paper lab accepts whole cents only. Fills retain quote timestamps/source type, reject stale/mismatched/worse prices and reject live pregame quotes after the recorded event start. An unchanged retry after a lost preview/fill response reuses its operation ID. Changing the simulated size or quote creates a new operation. Reconciliation checks fill totals, status and current settlement math; correcting a result replaces derived returns without counting old payouts again. Exported ledger CSV uses one monetary summary per order.
- Paper fees are hypothetical supplied commissions on single-winning profit. Missing fees are displayed as an unspecified scenario. Manual/imported quotes do not establish real liquidity or acceptance, and reconciliation is an internal consistency check rather than provider confirmation.

## Back up and restore

1. Open **Research-tools backup & recovery** below the six tool panels and select **Download research backup**. The JSON includes all six tools and their audit records, not credentials, local observed-price cache, browser-local board cards or NBA combos.
2. To restore, choose that JSON file, select **Preview backup**, review the counts and explicitly check the replacement confirmation. Every new preview clears the previous confirmation. Validation alone changes no stored research.
3. Select **Replace research data from backup**. This replaces the six-tool workspace, pauses monitoring, preserves the current request counter/interval and writes a recovery copy of the previous workspace. Server-side validation rejects malformed/tampered receipt arithmetic before replacement.

The five newest recovery files stay beside `research-tools.json` under names like `research-tools-recovery-…json`. They use the same importable backup format. **Backup & clear closed paper records** downloads a backup and also creates a server-side recovery copy before removing settled or closed-unfilled records; unresolved filled positions remain. Preserve the download in a private location.

The research file and backups are limited to 20 MB. Additional limits include five profiles, ten historical datasets/10,000 observations total, 2,000 rows/1.5 MB per CSV, 200 paper orders and 200 fills per order. Export and remove old records when needed. A damaged research file is preserved; close the server and copy that file aside before recovering. Never put private storage under `public/` or commit it to GitHub.
