import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  listSavedTrips,
  type SavedTripRecord,
} from "@/lib/api";
import { useAuthState } from "@/lib/auth";
import { tripFormSchema, type TripFormData } from "@/lib/schema";
import { loadLocalDraft, clearLocalDraft } from "@/lib/localDraft";
import { useActiveSelection } from "@/lib/activeTrip";

/**
 * Whether a trip form and a saved-trip record refer to the *same* trip.
 *
 * Used to decide when a recalculation should update an existing saved trip
 * in place (vs. create a new one) and which trip the live savings balance
 * should attach to. We match on destination (case-insensitive, trimmed) — the
 * calculator has no separate trip identifier, so the destination is the stable
 * identity a user reasons about.
 */
export function sameTripIdentity(
  data: { destination?: unknown } | null | undefined,
  trip: { destination?: unknown } | null | undefined,
): boolean {
  if (!data || !trip) return false;
  const a =
    typeof data.destination === "string" ? data.destination.trim().toLowerCase() : "";
  const b =
    typeof trip.destination === "string" ? trip.destination.trim().toLowerCase() : "";
  return a.length > 0 && a === b;
}

function tryDeserialize(raw: Record<string, unknown>): TripFormData | null {
  try {
    return tripFormSchema.parse({
      ...raw,
      startDate: new Date(raw.startDate as string),
      returnDate: raw.returnDate ? new Date(raw.returnDate as string) : undefined,
    });
  } catch {
    return null;
  }
}

/**
 * Returns the user's currently active trip for the Plan and Save tabs.
 *
 * There is one source of truth for "the trip the user is working on":
 *
 *   - `primary` — the saved-trip record the active trip corresponds to (or
 *     null when the active trip is a brand-new, never-saved calculation). It is
 *     resolved by the *stable* link the local draft carries (`tripId`), with a
 *     destination match as a fallback for legacy/unlinked drafts. We do NOT
 *     fall back to "most recent saved trip" here — that previously caused the
 *     Save tab to show / attach savings to the wrong trip.
 *   - `parsed` — the freshest trip data to display. The local draft (a fresh
 *     calculation) wins over its matching saved record when newer, so a
 *     recalculation shows up immediately; signed-out users always get their
 *     draft. When there is no draft we show the most-recent saved trip so the
 *     tabs never go empty for a returning user.
 *   - `activeTripId` — convenience accessor for `primary?.id`.
 */
export function useActiveTrip() {
  const { isLoaded, isSignedIn } = useAuthState();
  const selection = useActiveSelection();

  const tripsQuery = useQuery({
    queryKey: ["saved-trips"],
    queryFn: listSavedTrips,
    enabled: isLoaded && !!isSignedIn,
  });

  const tripsData = tripsQuery.data?.trips;
  const updatedAt = tripsQuery.dataUpdatedAt;
  const tripsLoaded = tripsQuery.isSuccess;

  const resolved = useMemo(() => {
    const trips = tripsData ?? [];
    const sorted = [...trips].sort(
      (a, b) =>
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
    );
    const mostRecent = sorted[0] ?? null;
    const draft = loadLocalDraft();
    const draftAt = draft ? draft.savedAt.getTime() : 0;

    // An explicit dropdown selection (set on the Save tab) becomes the active
    // trip app-wide — but only when it still resolves to a real saved trip AND
    // it is at least as recent as the local draft. That lets a fresh
    // calculation (which updates the draft) take over afterwards, so "the most
    // recent user action wins" and a stale selection never masks a new trip.
    const selected = selection
      ? sorted.find((t) => t.id === selection.id) ?? null
      : null;
    if (selected && selection && selection.at >= draftAt) {
      return {
        primary: selected,
        parsed: tryDeserialize(selected.data),
        tripsCount: trips.length,
        staleDraft: false,
      };
    }

    let primary: SavedTripRecord | null;
    let parsed: TripFormData | null;
    let staleDraft = false;

    if (draft) {
      if (draft.tripId) {
        // The draft is linked to a specific saved trip. That id is
        // authoritative: only the exact record counts. If the list has loaded
        // and the id is gone, the trip was deleted — the draft is stale and
        // must NOT keep showing on the Plan/Save tabs. While the list is
        // still loading we just leave the link unresolved (primary = null).
        primary = sorted.find((t) => t.id === draft.tripId) ?? null;
        if (!primary && tripsLoaded) {
          staleDraft = true;
        }
      } else {
        // Truly unlinked draft (e.g. a legacy draft from before links
        // existed): a destination match may adopt an existing trip.
        primary = sorted.find((t) => sameTripIdentity(draft.data, t)) ?? null;
      }
      if (staleDraft) {
        // Deleted trip's draft — behave as if no draft existed.
        primary = mostRecent;
        parsed = mostRecent ? tryDeserialize(mostRecent.data) : null;
      } else {
        const savedParsed = primary ? tryDeserialize(primary.data) : null;
        parsed =
          primary &&
          new Date(primary.updated_at).getTime() > draft.savedAt.getTime()
            ? (savedParsed ?? draft.data)
            : draft.data;
      }
    } else {
      // No draft on this device — show the most-recent saved trip.
      primary = mostRecent;
      parsed = mostRecent ? tryDeserialize(mostRecent.data) : null;
    }

    return { primary, parsed, tripsCount: trips.length, staleDraft };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripsData, updatedAt, tripsLoaded, selection]);

  // Purge a draft that points at a deleted trip so it can't resurface (e.g.
  // trips deleted on another device or before this cleanup existed).
  useEffect(() => {
    if (resolved.staleDraft) {
      clearLocalDraft();
    }
  }, [resolved.staleDraft]);

  return {
    isLoaded,
    isSignedIn: !!isSignedIn,
    isLoading: !!isSignedIn && tripsQuery.isLoading,
    primary: resolved.primary,
    parsed: resolved.parsed,
    activeTripId: resolved.primary?.id ?? null,
    tripsCount: resolved.tripsCount,
  };
}
