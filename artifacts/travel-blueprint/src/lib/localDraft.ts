// Local draft of the most recently calculated trip.
//
// Used so the Plan and Save tabs work for both signed-in *and* signed-out
// users — after the Home calculator submits, we stash the form data here and
// the other tabs hydrate from it. Signed-in users also get a server-side
// draft via saveCurrentTrip, but this is the source of truth on the same
// device and trumps everything else when fresher.
import { tripFormSchema, type TripFormData } from "@/lib/schema";

const KEY = "mytravelpal:local-draft:v1";

type Stored = {
  data: Record<string, unknown>;
  savedAt: string; // ISO
};

export function saveLocalDraft(data: TripFormData): void {
  if (typeof window === "undefined") return;
  try {
    const payload: Stored = {
      data: { ...data, startDate: data.startDate.toISOString() },
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    // ignore quota / privacy mode errors
  }
}

export function loadLocalDraft(): {
  data: TripFormData;
  savedAt: Date;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Stored;
    const data = tripFormSchema.parse({
      ...parsed.data,
      startDate: new Date((parsed.data as Record<string, unknown>).startDate as string),
    });
    return { data, savedAt: new Date(parsed.savedAt) };
  } catch {
    return null;
  }
}

export function clearLocalDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
