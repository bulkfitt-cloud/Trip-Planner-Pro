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
- not signed in OR `!entitlements.hasFullAccess` -> `<Redirect to="/" />` (wouter)
- otherwise -> render the real content component (which holds all the data hooks
  and queries).

**Why:** an effect-based redirect lets the gated content (and its react-query
fetches) mount for one render before navigating away — code review flagged this
as a real leak of premium UI/queries to non-premium users.

**How to apply:** keep all heavy hooks/queries inside the inner content
component so they only mount once the gate passes. `useEntitlements()` provides
`isAuthLoaded`, `isSignedIn`, `loaded`, and `entitlements.hasFullAccess`.
