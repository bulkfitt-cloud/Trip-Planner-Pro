---
name: Deferred Clerk auth + e2e testing
description: Why the testing harness can't drive authenticated-only UI in the travel-blueprint app, and how auth bootstrapping actually works.
---

The travel-blueprint app uses **deferred Clerk auth** (`src/lib/auth.tsx`): the real
`ClerkProvider` is lazily imported only when `requestClerk()` fires, which happens when
the URL path is `/sign-in`/`/sign-up` OR a `localStorage` session hint (`tb-had-session`)
is set. Until then `useAuthState()` returns a stub with `isSignedIn=false`.

On real sign-in, `ClerkBridgeProvider` calls `markSessionHint(true)` once Clerk reports
`isLoaded && isSignedIn`, so returning users auto-load Clerk on next visit.

**Why testing fails:** the test harness's programmatic Clerk sign-in (testing token) is
NOT picked up by the dynamically-imported ClerkProvider, even after navigating to
`/sign-in`. So any UI gated on `isSignedIn` (Plan tab "Save trip" button, Save tab
logging) appears signed-out to the app and cannot be exercised via `runTest`.

**How to apply:** Don't treat a failed authenticated e2e as a feature bug here. Verify
auth-gated features another way: exercise the signed-OUT path (local draft from the Home
calculator renders the read-only board), trust the pre-existing backend + standard
react-query mutation wiring, and rely on code review for the authed logic. Real users are
unaffected because they sign in through the `/sign-in` UI.
