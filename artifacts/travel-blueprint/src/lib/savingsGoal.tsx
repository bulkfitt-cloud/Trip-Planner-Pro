// Savings goal basis — controls whether the *savings goal* (and everything
// derived from it: progress %, left-to-save, required daily/weekly/monthly
// pace) tracks the user's individual share of the trip or the full group
// total. Persisted in localStorage so the choice travels across trips, tabs,
// and reloads — a single source of truth shared by Home, Plan, and Save.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type GoalBasis = "share" | "group";

const STORAGE_KEY = "mtp.savingsGoalBasis";

type Ctx = {
  basis: GoalBasis;
  setBasis: (b: GoalBasis) => void;
};

const SavingsGoalContext = createContext<Ctx | null>(null);

export function SavingsGoalProvider({ children }: { children: ReactNode }) {
  // Default to "share" — most users save toward their own portion of a group
  // trip (matches the dashboard reference).
  const [basis, setBasisState] = useState<GoalBasis>("share");

  useEffect(() => {
    try {
      const v = window.localStorage.getItem(STORAGE_KEY);
      if (v === "share" || v === "group") setBasisState(v);
    } catch {
      // Ignore — storage may be unavailable (private mode, etc.).
    }
  }, []);

  const setBasis = useCallback((b: GoalBasis) => {
    setBasisState(b);
    try {
      window.localStorage.setItem(STORAGE_KEY, b);
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo(() => ({ basis, setBasis }), [basis, setBasis]);
  return (
    <SavingsGoalContext.Provider value={value}>
      {children}
    </SavingsGoalContext.Provider>
  );
}

export function useSavingsGoal(): Ctx {
  const ctx = useContext(SavingsGoalContext);
  if (!ctx) {
    throw new Error("useSavingsGoal must be used inside <SavingsGoalProvider>");
  }
  return ctx;
}

/**
 * The savings goal in dollars for the given trip total and basis.
 *
 * - "group": the full group total.
 * - "share": the user's even split (group total / travelers). Falls back to
 *   the full total for solo trips, where share and group are identical.
 */
export function savingsGoalAmount(
  totalCost: number,
  travelers: number,
  basis: GoalBasis,
  /**
   * Whether the user is splitting costs. When false, "your share" equals the
   * full total, so the goal never divides regardless of the chosen basis.
   */
  split: boolean = true,
): number {
  if (basis === "share" && travelers > 1 && split) return totalCost / travelers;
  return totalCost;
}

/** Human label for the active basis, e.g. "your share" / "full group". */
export function goalBasisLabel(basis: GoalBasis): string {
  return basis === "share" ? "your share" : "full group";
}
