---
name: destination image system
description: How destination photos resolve and how country detection avoids false positives in the Smart Destination System.
---

# Destination image system (travel-blueprint)

Destination photos are bundled by Vite via `import.meta.glob("../assets/destinations/*")` in `src/lib/destinations.ts`, keyed by filename. They live in **`src/assets/destinations/`**, NOT `attached_assets`.

**Why:** the `@assets` alias points at `attached_assets`, which is not served/bundled. Anything that must ship to the browser as a hashed asset has to live under `src/assets` and be referenced through `import.meta.glob` or a static import.

**How to apply:** add new city/country photos as `<slug>.jpg` under `src/assets/destinations/`; the glob picks them up automatically. Image fallback chain is exact `<imageKey>` → `country-<x>` → caller gradient.

Country detection (`detectCountry`) for free-text fallback uses **word-boundary** matching, not raw `includes`.

**Why:** substring matching made short aliases like `usa`/`america` match inside unrelated words, returning wrong country images for legacy/non-canonical destination strings.

**How to apply:** keep the word-boundary regex when adding country `match` aliases. The soft `countryOnlyHint` deliberately uses exact match only (never substring) so it never nags on real cities.
