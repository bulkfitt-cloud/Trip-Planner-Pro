---
name: Payments Made always-render
description: TripForm "Payments Made" must always show all core categories, including $0-estimate ones.
---

The calculator's "Payments Made" section (TripForm.tsx `paymentRows`) renders all six core
categories (Flights, Lodging, Food, Transportation, Activities, Shopping & Misc) unconditionally.

**Rule:** Do NOT reintroduce a `total > 0` filter on `paymentRows`, and keep the payment input
`max` permissive when the estimate is 0 (`max={row.total > 0 ? row.total : undefined}`).

**Why:** A previous `.filter(r => r.total > 0)` hid any category whose estimated cost was $0.
Users with a free/zero lodging estimate (e.g. staying with family) lost the Lodging row entirely
and could not record a lodging payment. The category set is fixed and meaningful, so every row
should always be present.

**How to apply:** When touching the Payments Made list or `getEffectiveCosts`, preserve the
always-render behavior; a $0 estimate is a valid state, not a reason to drop the row.
