---
name: Premium gates must sync the user row before reading it
description: Why every premium/full-access gate calls syncUserFromClerk before SELECTing the users row
---

Every premium/full-access gate (savedTrips, tripSavings, tripExpenses, tripSplit,
entitlements) must `await syncUserFromClerk(userId)` BEFORE it `SELECT`s the
`users` row for the access check.

**Why:** Access can be granted by email allowlist (PREMIUM_EMAILS env, mirrors
ADMIN_EMAILS), resolved from `users.email`. A brand-new allowlisted user may have
no `users` row (or a row with null email) on their very first request to a gated
endpoint. If the gate reads the row before syncing, it finds nothing, the
allowlist check evaluates false, and the user is wrongly denied / hits free-tier
limits. syncUserFromClerk does INSERT...ON CONFLICT + email backfill.

**How to apply:** When adding a new premium-gated route, sync first, then read.
For transactional gates (e.g. saved-trips cap with `SELECT ... FOR UPDATE`), sync
BEFORE `BEGIN` so the locked row exists. Email match is case-insensitive
(trim().toLowerCase() both sides). The allowlist resolver lives in
lib/premiumAccess.ts (isPremiumFromRow / hasFullAccessFromRow) — gates should use
those helpers, never inline `is_premium || grandfathered`.
