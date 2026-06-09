---
name: Currency decimals in the trip calculator
description: How decimal currency entry/display works and the RHF string-coercion gotcha
---

# Currency decimals (calculator)

All currency fields accept up to 2 decimal places and display in standard
$1,299.99 format (Intl.NumberFormat with minimumFractionDigits:2,
maximumFractionDigits:2 — no Math.round, which would discard cents).

**Why:** users enter costs exactly as they appear on booking confirmations.

**How to apply:**
- New currency inputs in the calculator should reuse the shared `CurrencyInput`
  (controlled text + inputMode="decimal" + regex `^\d*\.?\d{0,2}$`). Count
  fields (trip length, travelers) and the buffer slider are NOT currency.
- The withdrawal input in `LogSavingsModal` uses the same guard but also allows
  a leading `-` (negative = withdrawal).

## Gotcha: react-hook-form watch returns raw strings
RHF stores whatever the input's onChange yields. Currency/count inputs store
**strings** while editing (the zod `z.coerce.number()` resolver only coerces on
submit). So any code doing arithmetic on a live `form.watch()` value (not the
submitted/parsed data) must coerce first — e.g. `Number(v) || 0`. Otherwise
`0 + "400"` string-concatenates. `getEffectiveCosts()` coerces defensively for
this reason; it runs in both the live (string) and submitted (number) paths.
