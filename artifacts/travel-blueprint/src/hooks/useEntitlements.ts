import { useCallback, useEffect, useState } from "react";
import { useUser } from "@clerk/react";
import {
  fetchEntitlements,
  recordPdfExport,
  type Entitlements,
} from "@/lib/api";

const DEFAULT_ENTITLEMENTS: Entitlements = {
  isPremium: false,
  freeExportUsed: false,
  freeExportUsedAt: null,
  exportsAllowed: true,
};

export function useEntitlements() {
  const { isSignedIn, isLoaded } = useUser();
  const [entitlements, setEntitlements] = useState<Entitlements | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!isLoaded || !isSignedIn) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchEntitlements();
      setEntitlements(data);
    } catch (err) {
      setError((err as Error).message);
      setEntitlements(DEFAULT_ENTITLEMENTS);
    } finally {
      setLoading(false);
    }
  }, [isLoaded, isSignedIn]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const consumeFreeExport = useCallback(async () => {
    try {
      const updated = await recordPdfExport();
      setEntitlements(updated);
      return updated;
    } catch (err) {
      const e = err as Error & { status?: number };
      // 403 = already used; refresh from server so UI matches reality.
      if (e.status === 403) {
        await refresh();
      }
      throw err;
    }
  }, [refresh]);

  return {
    entitlements: entitlements ?? DEFAULT_ENTITLEMENTS,
    loaded: entitlements !== null,
    loading,
    error,
    refresh,
    consumeFreeExport,
  };
}
