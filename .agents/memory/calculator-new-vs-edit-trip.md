---
name: Calculator new-trip vs edit-trip intent
description: How MyTravelPal distinguishes "create a new saved trip" from "edit the current trip" in the shared /calculate route, and why unlinked drafts must never adopt by destination.
---

The travel-blueprint Calculator at `/calculate` serves both "start a brand-new
trip" and "edit the current trip". They are disambiguated by intent, NOT by
guessing from the trip's destination/dates.

**Rule:**
- Entry points that mean "new trip" navigate to `/calculate?new=1`
  (PremiumDashboard "Calculate New Trip", Home empty-state CTA, Compare
  not-enough-trips CTA). The Calculator reads `?new=1`, clears the local draft
  link, resets the form to defaults, sets a `forceNewRef`, and strips the param.
  On submit, `forceNewRef` forces `createSavedTrip` (a brand-new record) even if
  a same-destination trip already exists.
- "Edit trip" (Plan tab) first writes the viewed trip into the local draft and
  links it (`saveLocalDraft(workingData, activeTripId ?? undefined)`), then
  navigates to `/calculate?edit=1`. The Calculator reads `?edit=1` and, in its
  run-once hydrate effect, loads that local draft and `form.reset`s from it
  BEFORE the server-draft branch — otherwise the global server "current-trip"
  draft (a different, last-worked-on trip) would win and the form would open
  empty/wrong. Edit mode also shows an "Update Trip" submit label (TripForm
  `submitLabel` prop). Submit keeps the draft's `tripId` link, so it updates that
  exact trip in place (no duplicate).

**Precedence contract:** `?new=1` overrides everything (clear link + force
create); `?edit=1` prefers the local linked draft over the server draft; plain
`/calculate` uses the normal server-draft → local-draft → defaults order.

**Why:** The local draft persists a `tripId` link. Originally every calculation
went to plain `/calculate` and reused that link, so calculating a *second* trip
silently overwrote the first (user reported "it did not save both"). Separately,
the persist mutation had a legacy fallback that, for an *unlinked* draft, adopted
an existing same-destination trip via `sameTripIdentity` and updated it — which
could overwrite a prior trip after a capped (403) new-trip attempt left the draft
unlinked. Both are data-loss paths.

**How to apply:** Keep the persist decision tree exactly: (1) `forceNewRef` →
always create; (2) linked `tripId` → update that id (404 → create); (3) unlinked
→ always create (403 cap swallowed, never mutates an existing trip). Never
reintroduce destination-based adoption — an unlinked draft must only ever create,
so a failed/new calculation can never overwrite an existing trip. Any new
"start a new trip" entry point must pass `?new=1`.
