---
name: Trip draft↔saved-trip identity link
description: How the calculator's local draft stays linked to the correct saved trip across recalculations (travel-blueprint).
---

# Trip draft ↔ saved-trip identity

The local draft (`localDraft.ts`) carries an optional `tripId` linking it to the
saved trip it is editing. This is the single source of truth for "which saved
trip the user is working on" across calculator / Plan / Save / dashboard.

**Rule: when a draft has a `tripId`, that id is AUTHORITATIVE.**
- Updates go to that id directly (no "is it in the cached trips list?" precheck).
  Only a genuine 404 means the link is dead → create a fresh trip.
- `useActiveTrip` resolves `primary` by exact id only; if the id isn't in the
  list yet (loading) or was deleted, `primary` is `null` (unresolved) — it must
  NOT fall back to "most recent" or to a destination match.

**Destination matching (`sameTripIdentity`) is a fallback ONLY for unlinked
drafts (`tripId == null`)** — e.g. legacy drafts from before links existed.

**Why:** an earlier version resolved the active/target trip by destination match
or "most recent saved trip". With multiple same-destination trips that
overwrote the wrong record (data loss) and attached the Save-tab savings balance
to the wrong trip. Destination is not a stable identity.

**How to apply:**
- `saveLocalDraft(data, tripId?)`: omit `tripId` to PRESERVE the existing link
  (plain recalculation keeps editing the same trip); pass a string to set it;
  pass `null` to unlink.
- Write the new id back into the draft INSIDE the mutationFn
  (`saveLocalDraft(data, created.id)`), not in `onSuccess` — the Home page
  unmounts on navigation to /plan, so observer callbacks may not fire.
- Opening a saved trip (dashboard card, PlanTab create) must link the draft to
  that id so subsequent recalcs update in place.
- Residual accepted: a truly unlinked draft double-submitted faster than the
  first create resolves can duplicate for premium users; mitigated by an
  `isPending` guard + navigation unmount + free-tier 403 cap. Not a blocker.
