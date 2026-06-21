import { useSyncExternalStore } from "react";

/**
 * Active-trip selection — the single, app-wide source of truth for *which*
 * saved trip the user is currently looking at across Home / Plan / Save.
 *
 * It is reactive (components re-render when it changes, via
 * `useSyncExternalStore`) and persisted to localStorage so the choice survives
 * a page refresh. We store a timestamp alongside the id so `useActiveTrip` can
 * let the most-recent user action win: explicitly picking a trip here vs.
 * running a fresh calculation (which updates the local draft) — whichever
 * happened later is what every tab shows.
 */

const KEY = "mtp:activeTrip:v1";

export type ActiveSelection = { id: string; at: number } | null;

const listeners = new Set<() => void>();

// Cache the parsed snapshot so `getSnapshot` returns a stable reference unless
// the stored value actually changed (required by useSyncExternalStore).
let cachedRaw: string | null = null;
let cachedValue: ActiveSelection = null;

function parse(raw: string | null): ActiveSelection {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    if (v && typeof v.id === "string" && typeof v.at === "number") {
      return { id: v.id, at: v.at };
    }
  } catch {
    // ignore malformed value
  }
  return null;
}

function readRaw(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): ActiveSelection {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedValue = parse(raw);
  }
  return cachedValue;
}

function emit(): void {
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) cb();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(cb);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

/** Read the current selection without subscribing. */
export function getActiveSelection(): ActiveSelection {
  return getSnapshot();
}

/** Convenience: the selected trip id, or null. */
export function getActiveTripId(): string | null {
  return getSnapshot()?.id ?? null;
}

/** Make `id` the app-wide active trip and notify every subscriber. */
export function setActiveTripId(id: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ id, at: Date.now() }));
  } catch {
    // ignore quota / privacy-mode errors
  }
  emit();
}

/** Clear the explicit selection (fall back to draft / most-recent trip). */
export function clearActiveTripId(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
  emit();
}

/** Reactive hook — re-renders the caller whenever the selection changes. */
export function useActiveSelection(): ActiveSelection {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}
