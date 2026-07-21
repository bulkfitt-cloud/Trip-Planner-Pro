---
name: Pressure classification single source
description: Shared classifier for affordability/pace/pressure; income bands and no-income estimate rules.
---

Rule: All surfaces that rate financial pressure, affordability, or savings pace (dashboard pace card, trip comparison, PDF insights/readiness) must call the shared `classifyPressure()` in the calculations lib — never re-derive income-ratio or dollar thresholds locally.

**Why:** Duplicated local thresholds previously drifted (old 25%/$750 cliffs vs new ≤10/≤20/≤30% bands), producing contradictory labels across the app and PDF.

**How to apply:** When adding a new surface that judges "can the user afford this pace," import and map the shared classifier's level. No-income results are estimates (`isEstimate: true`) and must be visibly flagged as such (e.g. "(est.)" or an add-your-income note). Readiness labels are progress-framed (On Track → Just Getting Started) and must never reuse pressure wording like "High Pressure."
