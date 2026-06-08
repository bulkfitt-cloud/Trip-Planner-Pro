---
name: Free-tier usage limits
description: How MyTravelPal enforces per-user free usage caps (e.g. trip calculations) without leaking enforcement during the client load window.
---

# Free-tier usage limits

The backend (`artifacts/api-server/src/routes/entitlements.ts`) is the single
source of truth for free-tier usage caps. The counter lives on `users`
(e.g. `free_calculations_used`, added via idempotent ALTER in `initDb.ts`) and
is consumed by a `POST /me/record-*` route that:
- no-ops for `hasFullAccess` (premium/grandfathered/allowlisted) users,
- claims a slot with an atomic `UPDATE ... SET col = col + 1 WHERE col < limit`
  (so concurrent requests can't over-increment),
- returns 403 when no slot was claimed — but first re-reads entitlements and
  returns 200 if the user gained full access mid-request.

**Why:** A first cut gated the client submit on `isFreeLimited =
isSignedIn && entLoaded && !hasFullAccess`. While `entLoaded` was false (the
brief window before the entitlements query resolves) both the pre-block and the
record call were skipped, so a signed-in free user could slip calculations
past the cap. Architect flagged this as a blocking enforcement gap.

**How to apply:** When enforcing any usage cap, do NOT skip enforcement just
because client entitlements haven't loaded. For any signed-in user whose full
access you haven't *already confirmed*, always `await` the server record call
and act on its result (success → maybe warn by returned count; 403 → block).
Only short-circuit to an instant client-side paywall when you already know
(loaded) the user is exhausted, and skip the call entirely only when you
already know they have full access. Fail open on non-403 network errors so a
hiccup doesn't strand a paying-intent user.
