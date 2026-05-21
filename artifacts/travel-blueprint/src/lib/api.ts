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
    throw new Error(`API ${options?.method ?? "GET"} ${path} → ${res.status}: ${text}`);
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
