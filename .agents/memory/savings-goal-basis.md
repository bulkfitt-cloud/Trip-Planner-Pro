---
name: Savings goal one source of truth
description: How the savings goal basis stays consistent across Home/Plan/Save
---

# Savings goal — one source of truth

The savings goal can track either the user's per-person **share** or the full
**group** total. This basis is a single shared piece of state, not duplicated
per surface.

- `useSavingsGoal()` (provider in `src/lib/savingsGoal.tsx`) exposes
  `{ basis: "share" | "group", setBasis }`, persisted in localStorage
  (`mtp.savingsGoalBasis`, default `"share"`).
- Compute the goal amount with `savingsGoalAmount(totalCost, travelers, basis)`
  and label it with `goalBasisLabel(basis)` everywhere — Home dashboard, Plan
  tab, Save tab. Never recompute the goal ad hoc.
- The `SavingForToggle` segmented control is hidden for solo trips
  (`travelers <= 1`) since share == group.
- Live saved balance comes from `useQuery(fetchTripSavings(tripId))`
  (`currentAmount`); `leftToSave = max(0, goal - saved)`; progress caps at 100%
  and shows "Goal reached 🎉".

**Why:** the three surfaces previously risked showing different goal numbers;
keeping basis + amount derivation centralized keeps them in lockstep.

**How to apply:** any new surface showing a savings goal must read basis from
`useSavingsGoal` and amount from `savingsGoalAmount`, not its own constant.

## Two independent toggles — do not conflate
There are TWO separate display toggles on Plan, easy to mix up:
- **savings goal basis** (`useSavingsGoal`, share/group) — drives goal, saved,
  leftToSave, progress %, and the "Stay On Track" pace targets.
- **cost view mode** (`useCostView` + `perTraveler`, individual/group) — drives
  ONLY the Cost Breakdown donut/category amounts.

Savings pace targets (daily/weekly/monthly "save $X") must derive from
`leftToSave` (already in the goal basis) and time-to-departure
(`stats.daysUntil` / `stats.monthsUntil`), NOT from `per()`/costView. Mixing the
two produces numbers that contradict the progress bar above them.

**Why:** the pace section and the progress bar must tell the same story; the
cost breakdown is a different lens (per-person spend) and uses the other toggle.

