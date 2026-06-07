---
name: Can I Do Both? group-saved proxy
description: Why the "Can I Do Both?" group totals use the user's own saved amount as the group's progress, and which trip the action buttons activate.
---

The "Can I Do Both?" feature (route `/compare/both?a=&b=`, premium-only) projects
savings to fund two compared trips. Per-trip user-share math comes from
`computeTripMetrics` in `tripComparison.ts`; the combined/difficulty/insight calc
lives in `lib/canDoBoth.ts`.

**Decision:** for the optional "Show Group Totals" section, `groupLeftToSave =
max(totalCost - saved, 0)` uses the *user's* logged savings as the group's
already-saved figure.
**Why:** the app tracks only the signed-in user's savings balance per trip — there
is no per-traveler / group-saved data anywhere in the data model. The user-share
view is the honest primary; group totals are an estimate, covered by the on-screen
"based on your current trip data and estimated timelines" disclaimer.
**How to apply:** if real group/member savings tracking is ever added, replace this
proxy. Don't assume `saved` represents the whole group.

**Buttons:** "Start Saving for Both" and "View Full Breakdown" both set the
*nearest-departure still-unfunded* trip as the active draft (`saveLocalDraft`) then
navigate to `/save` or `/plan`. There is no multi-trip save/plan view; this is the
pragmatic single-trip handoff, not a combined screen.

**Duplicate ids:** `a === b` in the URL is treated as invalid input (shows the
"pick two trips" empty state); savings are mapped to trips by query position, not
by `indexOf`, so duplicate ids never alias to one savings result.
