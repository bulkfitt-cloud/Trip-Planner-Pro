---
name: Tier gating pattern
description: How to gate premium/auth-only routes in the travel-blueprint app
---

# Tier / auth gating pattern

Gate premium-only or auth-only routes (e.g. the Save tab) with a **render-path
wrapper component**, not a `useEffect` redirect.

Pattern: the default-exported page component resolves auth + entitlements via
`useEntitlements()` and returns early:
- still resolving (`!isAuthLoaded` or signed-in-but-`!loaded`) -> spinner
- not signed in -> a locked prompt with a "Sign in" CTA (-> `/sign-in`)
- signed in but `!entitlements.hasFullAccess` -> a locked upgrade prompt
  (`TabEmptyState` + `useUpgradeModal().open("save_limit")`)
- otherwise -> render the real content component (which holds all the data hooks
  and queries).

**Why:** two separate reviews pushed on this. (1) An effect-based redirect lets
the gated content + react-query fetches mount for one render before navigating
away — a real leak of premium UI/queries. (2) For this app the spec wants a
*locked/upgrade prompt* on direct nav to a premium route, NOT a hard redirect
away — show the lock branch in the render path instead of `<Redirect>`.

**How to apply:** keep all heavy hooks/queries inside the inner content
component so they only mount once the gate passes. `useEntitlements()` provides
`isAuthLoaded`, `isSignedIn`, `loaded`, and `entitlements.hasFullAccess`.
