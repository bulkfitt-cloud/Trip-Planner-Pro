---
name: Split-cost sharing (your share vs full cost)
description: How the calculator decides whether to divide group totals into a per-person "your share", and the backward-compat rules behind it.
---

# Split-cost sharing

The calculator can show either the full group total or the user's personal
share. The single gate for whether the per-person division (`groupTotal /
travelers`) happens is `sharingApplies(data)` in `calculations.ts`:
`data.splitCosts !== false && Number(data.travelers) > 1`.

**Rule:** Any new UI/PDF surface that shows a per-traveler-divided value
(share, daily budget per person, per-person columns) MUST gate on
`sharingApplies(data)` — never on a bare `travelers > 1`. Several daily-budget
and share sites were missed on the first pass precisely because they used the
older `travelers > 1` check.

**Why:** `splitCosts` was added so single-payer trips (one person paying the
whole bill for a group) show their true full cost instead of an artificial
even split.

**Backward compat:**
- `splitCosts` schema default is `true`, so legacy multi-traveler trips (saved
  before the field existed) keep dividing — matching their old behavior.
- For solo trips (`travelers === 1`) `splitCosts` is inert: `sharingApplies`
  is always false, so the stored value never affects math. The split-costs
  radio therefore displays "No" for solo via a read-only reactive
  `travelers > 1 && splitCosts !== false` check, without rewriting the field.
- `getEffectiveCosts` was deliberately left UNCHANGED. Legacy trips with
  per-person/per-night category toggles still compute identical group totals;
  the toggles for Flights/Lodging/Transportation/Activities were removed from
  the *form UI* only (Food & Dining keeps its toggle).

**Auto-default without clobbering edits:** `splitCosts` auto-derives from the
traveler count (>1 → Yes, =1 → No) by hooking the Travelers `<input>` onChange
in `TripForm`, NOT a `useWatch` effect. A watch effect would fire on the async
`form.reset` used by Edit Trip and overwrite the saved choice. A
`userPickedSplitRef` stops auto-derivation once the user picks explicitly.
