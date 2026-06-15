---
name: Emergency buffer opt-in
description: Why the trip calculator's emergency buffer is a value-derived opt-in, not a separate boolean flag
---

The emergency buffer in the trip calculator (travel-blueprint) is presented as a
Yes/No radio, but there is NO separate boolean schema field. The on/off state is
**derived reactively from `emergencyBuffer > 0`**:
- "No" sets `emergencyBuffer = 0` (adds nothing; slider hidden).
- "Yes" sets `emergencyBuffer = 10` and reveals the slider (min 1, max 30).
- Default (`defaultTripData`) is `0`.

**Why:** Deriving from the value keeps it backward-compatible — existing saved
trips with a nonzero buffer load as "Yes" + their saved %, with zero migration.
Adding a separate flag would require migrating old records and risk drift between
flag and value.

**How to apply:** When touching the buffer UI, keep state value-derived; don't
introduce a parallel boolean. Buffer is also intentionally removed from
`PRESET_FIELDS` so changing Travel Style never silently re-enables it (explicit
opt-in, preserved across style changes). Any place that prints buffer copy must
gate on `emergencyBuffer > 0` (the PDF "Emergency fund" card and insights.ts
already do).
