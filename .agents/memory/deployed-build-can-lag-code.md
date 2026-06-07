---
name: Deployed build can lag the codebase
description: When a user reports UI seen on a .replit.app screenshot, verify against current code first — it may already be fixed.
---

When a user reports a UI problem and the evidence is a screenshot of the **deployed**
app (a `*.replit.app` URL in the address bar), do not assume the current codebase still
contains that UI.

**Rule:** Before editing, grep the current code for the exact strings/components shown in
the screenshot. If they no longer exist, the issue is a stale deployment, not a code bug —
the fix is to **republish**, not to re-remove already-removed code.

**Why:** A request to "remove the premium-preview / coming-soon / locked / checklist
sections after calculating" turned out to be entirely about an older deployed build. The
current code already rendered only hero/budget/cost-breakdown on the Plan page, had no
checklist tab, and none of the reported strings ("Premium Preview", "Plan more, save more",
"Unlock Premium", "Live Savings Tracker", "Group Expense Splitter") existed. Only two dead,
unimported files remained (PremiumTeaser.tsx, Checklists.tsx).

**How to apply:** Confirm with `rg` for the literal strings + component names. If absent,
tell the user the live link needs a fresh publish; only delete leftover dead files for tidiness.
