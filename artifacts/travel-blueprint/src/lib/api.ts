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

export type Entitlements = {
  isPremium: boolean;
  freeExportUsed: boolean;
  freeExportUsedAt: string | null;
  exportsAllowed: boolean;
};

export async function fetchEntitlements(): Promise<Entitlements> {
  return apiFetch<Entitlements>("/api/me/entitlements");
}

export async function recordPdfExport(): Promise<Entitlements> {
  return apiFetch<Entitlements>("/api/me/record-export", { method: "POST" });
}

export type CheckoutResult =
  | { url: string }
  | { unavailable: true; reason: string };

export async function startCheckout(): Promise<CheckoutResult> {
  try {
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    if (res.status === 503) {
      const body = (await res.json().catch(() => ({}))) as { reason?: string };
      return { unavailable: true, reason: body.reason ?? "unavailable" };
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
