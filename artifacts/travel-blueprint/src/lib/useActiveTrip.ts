import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  listSavedTrips,
  type SavedTripRecord,
} from "@/lib/api";
import { useAuthState } from "@/lib/auth";
import { tripFormSchema, type TripFormData } from "@/lib/schema";
import { loadLocalDraft } from "@/lib/localDraft";

function tryDeserialize(raw: Record<string, unknown>): TripFormData | null {
  try {
    return tripFormSchema.parse({
      ...raw,
      startDate: new Date(raw.startDate as string),
    });
  } catch {
    return null;
  }
}

/**
 * Returns the user's currently active trip for the Plan and Save tabs.
 *
 * Resolution order (newest wins):
 *   1. Local draft (from the Home calculator) if present and newer than the
 *      saved trip — this means a freshly calculated trip shows up
 *      immediately even before it's saved, and works for signed-out users.
 *   2. The user's most-recently-updated saved trip (signed-in only).
 *
 * Keeping this single source of truth means the Plan/Save tabs never go
 * empty after a calculation, and signed-out users still get a useful
 * experience.
 */
export function useActiveTrip() {
  const { isLoaded, isSignedIn } = useAuthState();

  const tripsQuery = useQuery({
    queryKey: ["saved-trips"],
    queryFn: listSavedTrips,
    enabled: isLoaded && !!isSignedIn,
  });

  const trips = tripsQuery.data?.trips ?? [];

  const primary = useMemo<SavedTripRecord | null>(() => {
    if (trips.length === 0) return null;
    return [...trips].sort(
      (a, b) =>
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
    )[0];
  }, [trips]);

  const parsed = useMemo<TripFormData | null>(() => {
    const local = loadLocalDraft();
    const savedParsed = primary ? tryDeserialize(primary.data) : null;
    if (local && primary) {
      // Prefer whichever is newer.
      return local.savedAt.getTime() >=
        new Date(primary.updated_at).getTime()
        ? local.data
        : savedParsed;
    }
    return local?.data ?? savedParsed;
  }, [primary, tripsQuery.dataUpdatedAt]);

  return {
    isLoaded,
    isSignedIn: !!isSignedIn,
    isLoading: !!isSignedIn && tripsQuery.isLoading,
    primary,
    parsed,
    tripsCount: trips.length,
  };
}
