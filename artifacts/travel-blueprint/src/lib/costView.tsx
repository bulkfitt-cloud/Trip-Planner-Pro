// Cost view mode — controls whether trip totals are shown as the user's
// individual share (default) or the full group total. Persisted in
// localStorage so the user's preference travels across trips and reloads.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type CostMode = "individual" | "group";

const STORAGE_KEY = "mtp.costMode";

type Ctx = {
  mode: CostMode;
  setMode: (m: CostMode) => void;
};

const CostViewContext = createContext<Ctx | null>(null);

export function CostViewProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<CostMode>("individual");

  // Lazy-read from localStorage after hydration so SSR/initial render stays
  // deterministic.
  useEffect(() => {
    try {
      const v = window.localStorage.getItem(STORAGE_KEY);
      if (v === "group" || v === "individual") setModeState(v);
    } catch {
      // Ignore — storage may be unavailable (private mode, etc.).
    }
  }, []);

  const setMode = useCallback((m: CostMode) => {
    setModeState(m);
    try {
      window.localStorage.setItem(STORAGE_KEY, m);
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo(() => ({ mode, setMode }), [mode, setMode]);
  return (
    <CostViewContext.Provider value={value}>
      {children}
    </CostViewContext.Provider>
  );
}

export function useCostView(): Ctx {
  const ctx = useContext(CostViewContext);
  if (!ctx) {
    throw new Error("useCostView must be used inside <CostViewProvider>");
  }
  return ctx;
}

/**
 * Pure helper — given a group-total `amount` and the trip's traveler count,
 * return the amount that should be *displayed* under the current view mode.
 *
 * - In `individual` mode with >1 traveler, divides evenly.
 * - In `group` mode (or with a single traveler), returns the amount unchanged.
 *
 * Centralising this prevents per-call rounding drift across the UI.
 */
export function perTraveler(
  amount: number,
  travelers: number,
  mode: CostMode,
): number {
  if (mode === "individual" && travelers > 1) return amount / travelers;
  return amount;
}
