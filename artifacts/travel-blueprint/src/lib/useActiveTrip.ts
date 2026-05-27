import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  listSavedTrips,
  type SavedTripRecord,
} from "@/lib/api";
import { useAuthState } from "@/lib/auth";
import { tripFormSchema, type TripFormData } from "@/lib/schema";
import { getActiveTripId } from "@/lib/activeTrip";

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
 * Loads the user's primary saved trip (most-recently-updated) and
 * returns the parsed TripFormData ready for use by Dashboard / Checklists.
 *
 * Used by PlanTab and SaveTab so that the same active trip drives both
 * tabs.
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
    // Prefer the user-selected trip from the Trips tab if it still exists.
    const selectedId = getActiveTripId();
    if (selectedId) {
      const match = trips.find((t) => t.id === selectedId);
      if (match) return match;
    }
    // Otherwise fall back to the most-recently-updated trip.
    return [...trips].sort(
      (a, b) =>
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
    )[0];
  }, [trips]);

  const parsed = useMemo(
    () => (primary ? tryDeserialize(primary.data) : null),
    [primary],
  );

  return {
    isLoaded,
    isSignedIn: !!isSignedIn,
    isLoading: tripsQuery.isLoading,
    primary,
    parsed,
    tripsCount: trips.length,
  };
}
