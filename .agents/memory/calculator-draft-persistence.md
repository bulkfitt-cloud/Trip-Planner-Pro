---
name: Calculator draft persistence (two-tier localStorage)
description: Why MyTravelPal keeps two separate localStorage drafts for the trip calculator and the hydration precedence that ties them together.
---

# Two-tier calculator draft model

The travel-blueprint calculator persists state in **two distinct** localStorage
keys with different lifetimes — do not merge them:

- **`localDraft`** (`mytravelpal:local-draft:v1`, `src/lib/localDraft.ts`):
  the last **committed/calculated** trip plus the `tripId` link. The Plan and
  Save tabs read this. Written on submit and when entering edit mode.
- **`formDraft`** (`mytravelpal:form-draft:v1`, `src/lib/formDraft.ts`):
  **uncommitted, in-progress** calculator inputs, auto-saved on every field
  change (debounced ~500ms via `form.watch`). Cleared on completed submit and
  when deliberately opening a trip to edit.

**Why separate:** if in-progress half-typed inputs were written to `localDraft`,
the Plan/Save tabs would immediately show partial/uncalculated data. Keeping the
live draft isolated means Plan/Save only ever see committed data.

**Restore is lenient on purpose:** `loadFormDraft` merges stored values over
`defaultTripData` and does NOT run `tripFormSchema.parse`. `tripFormSchema` has
required fields (e.g. `destination.min(1)`), so a strict parse would drop a
partially-filled draft — exactly the work we are trying to preserve. The form
already tolerates string-valued numeric inputs while editing; zod coerces on
submit. (Guard `startDate` against Invalid Date → fall back to default.)

**Hydrate-effect precedence (Calculator.tsx, run-once):**
1. `?new=1` → clear BOTH drafts, reset defaults, `forceNewRef`, strip param.
2. restore in-progress `formDraft` if present (covers refresh in any mode).
3. `?edit=1` → load trip-linked `localDraft`.
4. server draft → local draft → defaults.

**Auto-save gating:** the `form.watch` subscription is gated on a `hydrated`
state (set true wherever `hydratedRef.current` is set) so the initial
default/reset values are never written back over a just-restored draft.

**Edit-mode survival across refresh:** `?edit=1` stays in the URL and
`localDraft` keeps the `tripId`, so a restored `formDraft` still updates the
same trip in place (no duplicate). PlanTab "Edit trip" calls `clearFormDraft()`
before navigating so a stale cross-session draft can't override the trip being
opened.
