---
name: Savings seeding model (Save tab)
description: How the Save tab's starting balance, goal, and history work together; pitfalls around seeding and synthetic entries.
---

The Save tab (`src/pages/SaveTab.tsx`) tracks savings against a trip.

- **Goal / target** = live `calculateTripFinances(data).totalCost`. It is the single
  source of truth and is intentionally NOT persisted to the backend `target_amount`.
  Persisting it too creates split-brain: trip edits would diverge the stored target from
  the displayed goal. Keep deriving from live planner data.
- **Saved So Far** = `savings.currentAmount`, seeded once per trip from the calculator's
  "amount already saved" the first time a trip is opened.
- **Seed guard must be per-trip.** Use a `useRef(new Set<string>())` keyed by `tripId`,
  not a single boolean — a single boolean only ever seeds the first trip and silently
  skips every other unseeded trip in that component lifecycle.

**Backend quirk:** the savings PUT handler, when given a `currentAmount` override, writes
a synthetic history row with amount `0` and note `"Balance adjusted to ..."`. So seeding
the starting balance creates a 0-amount entry. **Filter `e.amount !== 0` out of the
Recent Savings list** so the starting balance stays invisible (design model:
Saved So Far = invisible starting balance + visible logged deposits). Running-total math
stays correct because startBalance = currentAmount − sum(non-zero entries).
