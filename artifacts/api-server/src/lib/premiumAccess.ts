// Single source of truth for premium/full-access decisions across the API.
//
// Access can come from three places:
//   1. is_premium      — a paid Stripe customer (lifetime or active monthly)
//   2. grandfathered   — legacy users who predate the free-tier tightening
//   3. PREMIUM_EMAILS  — a manual, env-driven allowlist (comma-separated) for
//                        comping specific people without a Stripe payment.
//                        Mirrors the ADMIN_EMAILS pattern; takes effect the
//                        moment the user signs in (their email is synced first).
//
// Every premium gate (saved-trip cap, savings tracker, expenses, group split,
// exports, entitlements response) must go through these helpers so allowlisted
// users are treated identically everywhere.

export function premiumEmails(): Set<string> {
  return new Set(
    (process.env.PREMIUM_EMAILS ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAllowlistedEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return premiumEmails().has(email.trim().toLowerCase());
}

export type AccessRow = {
  is_premium?: boolean | null;
  grandfathered?: boolean | null;
  email?: string | null;
};

/** Premium = paid OR allowlisted (does NOT include grandfathered). */
export function isPremiumFromRow(row: AccessRow | undefined | null): boolean {
  return row?.is_premium === true || isAllowlistedEmail(row?.email);
}

/** Full access = premium OR grandfathered. */
export function hasFullAccessFromRow(row: AccessRow | undefined | null): boolean {
  return row?.grandfathered === true || isPremiumFromRow(row);
}
