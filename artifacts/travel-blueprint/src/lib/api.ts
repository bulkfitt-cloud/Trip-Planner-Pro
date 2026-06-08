import { TripFormData } from "./schema";

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    const err = new Error(
      `API ${options?.method ?? "GET"} ${path} → ${res.status}: ${text}`,
    ) as Error & { status?: number; body?: string };
    err.status = res.status;
    err.body = text;
    throw err;
  }
  return res.json() as Promise<T>;
}

export async function fetchCurrentTrip(): Promise<Record<string, unknown> | null> {
  const result = await apiFetch<{ trip: Record<string, unknown> | null }>(
    "/api/trips/current",
  );
  return result.trip;
}

export async function saveCurrentTrip(data: TripFormData): Promise<void> {
  await apiFetch("/api/trips/current", {
    method: "PUT",
    body: JSON.stringify({ data }),
  });
}

// --- Saved Trips (My Trips dashboard) ---

export type SavedTripRecord = {
  id: string;
  title: string;
  destination: string;
  start_date: string | null;
  data: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type SavedTripsResponse = {
  trips: SavedTripRecord[];
  isPremium: boolean;
  count: number;
  limit: number | null;
};

export async function listSavedTrips(): Promise<SavedTripsResponse> {
  return apiFetch<SavedTripsResponse>("/api/saved-trips");
}

export async function getSavedTrip(id: string): Promise<SavedTripRecord> {
  const r = await apiFetch<{ trip: SavedTripRecord }>(
    `/api/saved-trips/${encodeURIComponent(id)}`,
  );
  return r.trip;
}

export async function createSavedTrip(
  data: TripFormData,
  title?: string,
): Promise<{ id: string }> {
  return apiFetch<{ id: string; success: true }>("/api/saved-trips", {
    method: "POST",
    body: JSON.stringify({ data, title }),
  });
}

export async function updateSavedTrip(
  id: string,
  data: TripFormData,
  title?: string,
): Promise<void> {
  await apiFetch(`/api/saved-trips/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify({ data, title }),
  });
}

export async function duplicateSavedTrip(id: string): Promise<{ id: string }> {
  return apiFetch<{ id: string; success: true }>(
    `/api/saved-trips/${encodeURIComponent(id)}/duplicate`,
    { method: "POST" },
  );
}

export async function deleteSavedTrip(id: string): Promise<void> {
  await apiFetch(`/api/saved-trips/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// --- Live Savings Tracker (premium) ---

export type SavingsEntry = {
  id: string;
  amount: number;
  note: string | null;
  createdAt: string;
};

export type SavingsState = {
  currentAmount: number;
  monthlyContribution: number;
  targetAmount: number | null;
  startedAt: string | null;
  updatedAt: string | null;
  entries: SavingsEntry[];
};

export async function fetchTripSavings(tripId: string): Promise<SavingsState> {
  return apiFetch<SavingsState>(
    `/api/saved-trips/${encodeURIComponent(tripId)}/savings`,
  );
}

export async function updateTripSavingsPlan(
  tripId: string,
  patch: {
    monthlyContribution?: number;
    targetAmount?: number;
    currentAmount?: number;
  },
): Promise<SavingsState> {
  return apiFetch<SavingsState>(
    `/api/saved-trips/${encodeURIComponent(tripId)}/savings`,
    {
      method: "PUT",
      body: JSON.stringify(patch),
    },
  );
}

// --- Group Expense Splitter (premium) ---

export type SplitTraveler = {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
  createdAt: string;
};

export type SplitExpense = {
  id: string;
  description: string;
  category: string | null;
  amount: number;
  paidBy: string;
  splitMode: "even" | "manual";
  shares: Record<string, number>;
  createdAt: string;
};

export type SplitState = {
  travelers: SplitTraveler[];
  expenses: SplitExpense[];
};

export async function fetchTripSplit(tripId: string): Promise<SplitState> {
  return apiFetch<SplitState>(
    `/api/saved-trips/${encodeURIComponent(tripId)}/split`,
  );
}

export async function addSplitTraveler(
  tripId: string,
  name: string,
): Promise<SplitState> {
  return apiFetch<SplitState>(
    `/api/saved-trips/${encodeURIComponent(tripId)}/split/travelers`,
    { method: "POST", body: JSON.stringify({ name }) },
  );
}

export async function updateSplitTraveler(
  tripId: string,
  travelerId: string,
  patch: { name?: string; color?: string },
): Promise<SplitState> {
  return apiFetch<SplitState>(
    `/api/saved-trips/${encodeURIComponent(tripId)}/split/travelers/${encodeURIComponent(travelerId)}`,
    { method: "PUT", body: JSON.stringify(patch) },
  );
}

export async function deleteSplitTraveler(
  tripId: string,
  travelerId: string,
): Promise<SplitState> {
  return apiFetch<SplitState>(
    `/api/saved-trips/${encodeURIComponent(tripId)}/split/travelers/${encodeURIComponent(travelerId)}`,
    { method: "DELETE" },
  );
}

export type SplitExpenseInput = {
  description: string;
  category?: string | null;
  amount: number;
  paidBy: string;
  splitMode: "even" | "manual";
  splitWith?: string[];
  shares?: Record<string, number>;
};

export async function addSplitExpense(
  tripId: string,
  input: SplitExpenseInput,
): Promise<SplitState> {
  return apiFetch<SplitState>(
    `/api/saved-trips/${encodeURIComponent(tripId)}/split/expenses`,
    { method: "POST", body: JSON.stringify(input) },
  );
}

export async function updateSplitExpense(
  tripId: string,
  expenseId: string,
  input: SplitExpenseInput,
): Promise<SplitState> {
  return apiFetch<SplitState>(
    `/api/saved-trips/${encodeURIComponent(tripId)}/split/expenses/${encodeURIComponent(expenseId)}`,
    { method: "PUT", body: JSON.stringify(input) },
  );
}

export async function deleteSplitExpense(
  tripId: string,
  expenseId: string,
): Promise<SplitState> {
  return apiFetch<SplitState>(
    `/api/saved-trips/${encodeURIComponent(tripId)}/split/expenses/${encodeURIComponent(expenseId)}`,
    { method: "DELETE" },
  );
}

export async function recordSavingsEntry(
  tripId: string,
  amount: number,
  note?: string,
): Promise<SavingsState> {
  return apiFetch<SavingsState>(
    `/api/saved-trips/${encodeURIComponent(tripId)}/savings/entries`,
    {
      method: "POST",
      body: JSON.stringify({ amount, note }),
    },
  );
}

// --- In-Trip Expense Tracker ---

export type TripExpenseCategory =
  | "food"
  | "transportation"
  | "activities"
  | "shopping"
  | "miscellaneous";

export type TripExpense = {
  id: string;
  amount: number;
  category: TripExpenseCategory;
  note: string | null;
  spentOn: string; // YYYY-MM-DD
  createdAt: string;
};

export type TripExpensesState = {
  enabled: boolean;
  expenses: TripExpense[];
};

export async function fetchTripExpenses(
  tripId: string,
): Promise<TripExpensesState> {
  return apiFetch<TripExpensesState>(
    `/api/saved-trips/${encodeURIComponent(tripId)}/expenses`,
  );
}

export async function setTripExpenseTracking(
  tripId: string,
  enabled: boolean,
): Promise<TripExpensesState> {
  return apiFetch<TripExpensesState>(
    `/api/saved-trips/${encodeURIComponent(tripId)}/expenses/settings`,
    { method: "PATCH", body: JSON.stringify({ enabled }) },
  );
}

export async function logTripExpense(
  tripId: string,
  input: {
    amount: number;
    category: TripExpenseCategory;
    note?: string;
    spentOn?: string;
  },
): Promise<TripExpensesState> {
  return apiFetch<TripExpensesState>(
    `/api/saved-trips/${encodeURIComponent(tripId)}/expenses`,
    { method: "POST", body: JSON.stringify(input) },
  );
}

export async function deleteTripExpense(
  tripId: string,
  expenseId: string,
): Promise<TripExpensesState> {
  return apiFetch<TripExpensesState>(
    `/api/saved-trips/${encodeURIComponent(tripId)}/expenses/${encodeURIComponent(expenseId)}`,
    { method: "DELETE" },
  );
}

export type BillingPlan = "monthly" | "lifetime";

export type Entitlements = {
  isPremium: boolean;
  /** Predates the free-tier tightening — keeps legacy free-tier access. */
  isGrandfathered: boolean;
  /** Convenience: isPremium OR isGrandfathered. */
  hasFullAccess: boolean;
  freeExportUsed: boolean;
  freeExportUsedAt: string | null;
  exportsAllowed: boolean;
  /** How many trip calculations a free user has completed so far. */
  freeCalculationsUsed: number;
  /** Free-tier ceiling for completed trip calculations. */
  freeCalculationsLimit: number;
  /** Whether the user may run another trip calculation right now. */
  calculationsAllowed: boolean;
  plan: BillingPlan | null;
  premiumStatus: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  premiumGrantedAt: string | null;
  hasStripeCustomer: boolean;
};

export async function fetchEntitlements(): Promise<Entitlements> {
  return apiFetch<Entitlements>("/api/me/entitlements");
}

export async function recordPdfExport(): Promise<Entitlements> {
  return apiFetch<Entitlements>("/api/me/record-export", { method: "POST" });
}

/**
 * Records a completed trip calculation against the free-tier counter. Premium /
 * grandfathered users are a no-op server-side. Throws (status 403) when the
 * free limit is already exhausted.
 */
export async function recordCalculation(): Promise<Entitlements> {
  return apiFetch<Entitlements>("/api/me/record-calculation", {
    method: "POST",
  });
}

export type CheckoutResult =
  | { url: string }
  | { unavailable: true; reason: string };

export type BillingPortalResult =
  | { url: string }
  | { unavailable: true; reason: string };

export type AdminUser = {
  id: string;
  email: string | null;
  name: string | null;
  isPremium: boolean;
  freeExportUsedAt: string | null;
  stripeCustomerId: string | null;
  premiumGrantedAt: string | null;
  createdAt: string;
  lastSeenAt: string | null;
};

export type AdminUsersResponse = {
  users: AdminUser[];
  totals: { total: number; premium: number; freeExportUsed: number };
  limit: number;
  offset: number;
};

export async function fetchIsAdmin(): Promise<{
  isAdmin: boolean;
  configured: boolean;
}> {
  return apiFetch("/api/me/is-admin");
}

export async function fetchAdminUsers(
  opts: { limit?: number; offset?: number } = {},
): Promise<AdminUsersResponse> {
  const params = new URLSearchParams();
  if (opts.limit != null) params.set("limit", String(opts.limit));
  if (opts.offset != null) params.set("offset", String(opts.offset));
  const qs = params.toString();
  return apiFetch(`/api/admin/users${qs ? `?${qs}` : ""}`);
}

export async function startCheckout(
  plan: BillingPlan = "lifetime",
): Promise<CheckoutResult> {
  try {
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan }),
    });
    if (res.status === 503) {
      const body = (await res.json().catch(() => ({}))) as { reason?: string };
      return { unavailable: true, reason: body.reason ?? "unavailable" };
    }
    if (res.status === 409) {
      const body = (await res.json().catch(() => ({}))) as { reason?: string };
      return {
        unavailable: true,
        reason: body.reason ?? "already_subscribed",
      };
    }
    if (!res.ok) {
      throw new Error(`Checkout failed: ${res.status}`);
    }
    const data = (await res.json()) as { url: string };
    return { url: data.url };
  } catch (err) {
    return { unavailable: true, reason: "network_error" };
  }
}

export async function openBillingPortal(): Promise<BillingPortalResult> {
  try {
    const res = await fetch("/api/billing/portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    if (res.status === 503 || res.status === 404) {
      const body = (await res.json().catch(() => ({}))) as { reason?: string };
      return { unavailable: true, reason: body.reason ?? "unavailable" };
    }
    if (!res.ok) {
      throw new Error(`Billing portal failed: ${res.status}`);
    }
    const data = (await res.json()) as { url: string };
    return { url: data.url };
  } catch (err) {
    return { unavailable: true, reason: "network_error" };
  }
}
