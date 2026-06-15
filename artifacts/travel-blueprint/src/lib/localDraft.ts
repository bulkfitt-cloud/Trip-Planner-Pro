// Local draft of the most recently calculated trip.
//
// Used so the Plan and Save tabs work for both signed-in *and* signed-out
// users — after the Home calculator submits, we stash the form data here and
// the other tabs hydrate from it. Signed-in users also get a server-side
// draft via saveCurrentTrip, but this is the source of truth on the same
// device and trumps everything else when fresher.
//
// The draft also remembers which saved trip it is *editing* (`tripId`), if any.
// That stable link is how a recalculation updates the correct saved trip in
// place (instead of guessing by destination) and how the Save tab's live
// savings balance stays attached to the right trip across recalculations.
import { tripFormSchema, type TripFormData } from "@/lib/schema";
import { addDays } from "date-fns";

const KEY = "mytravelpal:local-draft:v1";

type Stored = {
  data: Record<string, unknown>;
  savedAt: string; // ISO
  tripId?: string | null;
};

function readStored(): Stored | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Stored;
  } catch {
    return null;
  }
}

/**
 * Persist the latest trip form data.
 *
 * `tripId` controls the link to a saved trip:
 *   - `undefined` (omitted) — preserve whatever link the draft already had, so
 *     simply recalculating keeps editing the same trip.
 *   - a string — link the draft to that saved trip id.
 *   - `null` — explicitly unlink (treat as a brand-new, unsaved trip).
 */
export function saveLocalDraft(
  data: TripFormData,
  tripId?: string | null,
): void {
  if (typeof window === "undefined") return;
  try {
    const existing = readStored();
    const finalTripId =
      tripId === undefined ? (existing?.tripId ?? null) : tripId;
    const payload: Stored = {
      data: { ...data, startDate: data.startDate.toISOString() },
      savedAt: new Date().toISOString(),
      tripId: finalTripId,
    };
    window.localStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    // ignore quota / privacy mode errors
  }
}

export function loadLocalDraft(): {
  data: TripFormData;
  savedAt: Date;
  tripId: string | null;
} | null {
  const parsed = readStored();
  if (!parsed) return null;
  try {
    const rawReturn = (parsed.data as Record<string, unknown>).returnDate;
    const data = tripFormSchema.parse({
      ...parsed.data,
      startDate: new Date((parsed.data as Record<string, unknown>).startDate as string),
      returnDate: rawReturn ? new Date(rawReturn as string) : undefined,
    });
    // Derive a return date for trips saved before the range picker existed.
    if (!data.returnDate) {
      data.returnDate = addDays(data.startDate, data.tripLength);
    }
    return {
      data,
      savedAt: new Date(parsed.savedAt),
      tripId: parsed.tripId ?? null,
    };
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
