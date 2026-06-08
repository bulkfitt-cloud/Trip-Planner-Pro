import { useCallback, useEffect, useState } from "react";
import { useAuthState } from "@/lib/auth";
import {
  fetchEntitlements,
  recordPdfExport,
  recordCalculation as recordCalculationApi,
  type Entitlements,
} from "@/lib/api";

const DEFAULT_ENTITLEMENTS: Entitlements = {
  isPremium: false,
  isGrandfathered: false,
  hasFullAccess: false,
  freeExportUsed: false,
  freeExportUsedAt: null,
  exportsAllowed: true,
  freeCalculationsUsed: 0,
  freeCalculationsLimit: 4,
  calculationsAllowed: true,
  plan: null,
  premiumStatus: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  premiumGrantedAt: null,
  hasStripeCustomer: false,
};

export function useEntitlements() {
  const { isSignedIn, isLoaded } = useAuthState();
  const [entitlements, setEntitlements] = useState<Entitlements | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!isLoaded || !isSignedIn) {
      setEntitlements(null);
      return;
    }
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
      if (e.status === 403) {
        await refresh();
      }
      throw err;
    }
  }, [refresh]);

  const recordCalculation = useCallback(async () => {
    try {
      const updated = await recordCalculationApi();
      setEntitlements(updated);
      return updated;
    } catch (err) {
      const e = err as Error & { status?: number };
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
    isSignedIn: !!isSignedIn,
    isAuthLoaded: isLoaded,
    refresh,
    consumeFreeExport,
    recordCalculation,
  };
}
