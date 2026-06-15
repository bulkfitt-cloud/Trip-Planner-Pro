---
name: Trip date range & returnDate hydration
description: Why tripLength stays the source of truth and where returnDate must be ISO->Date converted
---

The calculator uses a single "Departure / Return Date" range picker, but
`tripLength` (number) remains the **persisted source of truth** consumed by all
downstream code (calculations, PDF, comparison, Can I Do Both, dashboards).
`returnDate` is an *optional* schema field that only drives the picker UI; it is
derived as `differenceInDays(to, from)` -> tripLength on selection.

**Why:** Keeping tripLength as the source of truth meant zero changes to every
consumer and zero migration. returnDate is optional so trips/drafts saved before
the range picker still `tripFormSchema.parse()` (they have no returnDate).

**How to apply:** Trip data is stored as a JSONB blob, so a saved `returnDate`
comes back as an ISO **string** which fails `z.date()`. EVERY place that
deserializes trip data must convert it: `returnDate: raw.returnDate ? new
Date(...) : undefined`, and derive `returnDate = addDays(startDate, tripLength)`
when missing. Current parse sites: Calculator.deserializeTripData, localDraft,
formDraft, and the deserialize helpers in SaveTab, Compare, CanIDoBoth,
useActiveTrip. If you add a new trip-loading path, replicate this or every
newly-saved trip will silently fail to load there. The range-middle calendar
tint (bg-primary/15) lives in ui/calendar.tsx and only affects range mode.
