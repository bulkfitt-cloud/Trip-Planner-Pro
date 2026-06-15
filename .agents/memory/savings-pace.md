---
name: Savings pace (Stay On Track) formula
description: Why daily/weekly/monthly savings are all day-derived from calendar days
---

The three "Stay On Track" savings paces must all be derived from one runway
expressed in **calendar days**, then converted: weekly = ÷(days/7),
monthly = ÷(days/30.44). Daily = balance/days.

**Why:** Computing monthly from `differenceInMonths` truncates — a sub-month
runway collapses to 1 month and shows the whole balance as due "this month"
(the classic $800-left → $800/month bug). Deriving weekly from a wrong monthly
compounds it. Calendar days (not elapsed 24h blocks) are required so the count
doesn't drift by ±1 day with the current time of day.

**How to apply:** Use `differenceInCalendarDays(startDate, today)` (floor at 1),
never `differenceInDays` or `differenceInMonths`, for the savings runway. Keep
all three paces from that same day count so they stay internally consistent.
Downstream consumers (income-percent, reality-check thresholds) read the monthly
value, so changing this formula shifts those too — intended.
