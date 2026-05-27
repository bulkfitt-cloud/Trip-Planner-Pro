/**
 * Active trip selection — shared across Home / Plan / Save / More tabs.
 *
 * When the user taps "Open" on a trip in the Trips tab, we remember which
 * trip they chose in localStorage. Every tab then reads from
 * `getActiveTripId()` and falls back to the most-recently-updated trip if
 * the stored id no longer exists.
 */

const KEY = "mtp:activeTripId";

export function getActiveTripId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setActiveTripId(id: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    // ignore — non-critical
  }
}

export function clearActiveTripId(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
