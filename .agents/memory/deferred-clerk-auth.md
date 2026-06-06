---
name: Deferred Clerk auth + e2e testing
description: Why travel-blueprint lazy-loads Clerk and why testClerkAuth e2e sign-in appears signed-out
---

travel-blueprint defers Clerk for performance: the Clerk provider/bridge mounts
ONLY when the path is `/sign-in` or `/sign-up`, or when a localStorage "session
hint" exists. Until the bridge mounts, `useAuthState()` returns a signed-out stub.
After a successful real sign-in the bridge sets the session hint, so on later
loads the bridge auto-mounts and auth state is live everywhere.

**Why:** Avoid loading the Clerk SDK for anonymous visitors.

**How to apply:**
- Any UI that shows signed-in vs signed-out state must read `useAuthState()`
  (same hook the Calculator hero and AccountMenu use). Do not assume Clerk is
  always mounted.
- e2e testing gotcha: the testing skill's `testClerkAuth` programmatic sign-in
  does NOT survive a hard `page.goto` reload, and the harness navigates via hard
  reloads. So after programmatic sign-in, navigating to another route shows the
  signed-OUT control even though the feature is correct. The real app uses wouter
  client-side navigation (no reload), so the bridge stays mounted and signed-in
  UI renders. Don't chase this as a product bug — verify signed-in UI by reusing
  the established `useAuthState()` pattern, and rely on signed-out screenshots for
  visual confirmation.
