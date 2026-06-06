---
name: Savings live-balance vs. amountSaved fallback
description: Why Plan/Save "saved so far" must gate the live tracker balance on real activity before trusting it over the calculator's amountSaved.
---

The trip "saved so far" figure has two sources: the calculator's `amountSaved`
(entered in TripForm) and the live savings tracker balance
(`currentAmount` from the `trip-savings` query / `trip_savings` table).

**Rule:** Only trust the live tracker balance when it has real activity —
`currentAmount > 0 || entries.length > 0`. Otherwise fall back to
`data.amountSaved`. Applies in both `PlanTab` (the value passed as
`savedAmount` to `Dashboard`) and `SaveTab` (its `saved` computation).

**Why:** A brand-new `trip_savings` row reads as `currentAmount: 0` (the GET
endpoint returns 0 for a missing row). `Dashboard` used
`savedAmount ?? data.amountSaved`, but `0 ?? 2000 === 0` — nullish coalescing
does NOT fall back on `0` — so an entered "already saved" amount showed as $0 in
the Plan overview until the Save tab's lazy seeding effect ran. The live balance
is only seeded from `amountSaved` on first Save-tab visit, so Plan was stale.

**How to apply:** Never feed a raw `currentAmount` of 0 into a `?? amountSaved`
fallback. Gate on activity first. Keep Plan and Save using identical gating so
the two tabs never disagree.
