// In-progress calculator draft (auto-saved while typing).
//
// This is intentionally SEPARATE from `localDraft` (which holds the last
// *calculated/saved* trip and the `tripId` link used by the Plan and Save
// tabs). This key only ever holds uncommitted, half-typed calculator inputs so
// the user never loses progress if the page refreshes, the tab is suspended, or
// they step away — without leaking partial data into the Plan/Save tabs.
//
// It is written on every field change (debounced) and cleared the moment the
// user completes the calculation (or otherwise commits the trip).
import { defaultTripData, type TripFormData } from "@/lib/schema";
import { addDays } from "date-fns";

const KEY = "mytravelpal:form-draft:v1";

type Stored = {
  data: Record<string, unknown>;
  savedAt: string; // ISO
};

/** Persist the current (possibly incomplete) form values. */
export function saveFormDraft(data: TripFormData): void {
  if (typeof window === "undefined") return;
  try {
    const startDate =
      data.startDate instanceof Date
        ? data.startDate.toISOString()
        : data.startDate;
    const payload: Stored = {
      data: { ...data, startDate },
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    // ignore quota / privacy-mode errors
  }
}

/**
 * Load the in-progress draft, if any.
 *
 * Restore is deliberately *lenient*: we merge the stored values over the
 * defaults and never run full schema validation, so a partially-filled draft
 * (e.g. an empty destination mid-typing) is still restored rather than dropped.
 * The form already tolerates string-valued numeric inputs while editing; zod
 * coerces them on submit.
 */
export function loadFormDraft(): TripFormData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as Stored;
    if (!stored || typeof stored.data !== "object") return null;
    const rawDate = (stored.data as Record<string, unknown>).startDate;
    let startDate = rawDate ? new Date(rawDate as string) : defaultTripData.startDate;
    if (Number.isNaN(startDate.getTime())) startDate = defaultTripData.startDate;
    const rawReturn = (stored.data as Record<string, unknown>).returnDate;
    let returnDate = rawReturn ? new Date(rawReturn as string) : undefined;
    if (returnDate && Number.isNaN(returnDate.getTime())) returnDate = undefined;
    const merged = {
      ...defaultTripData,
      ...(stored.data as Partial<TripFormData>),
      startDate,
      returnDate,
    } as TripFormData;
    // Derive a return date for older drafts saved before the range picker.
    if (!merged.returnDate) {
      merged.returnDate = addDays(startDate, Number(merged.tripLength) || 1);
    }
    return merged;
  } catch {
    return null;
  }
}

export function clearFormDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
