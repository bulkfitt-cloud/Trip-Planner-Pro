import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Loader2, PiggyBank, Receipt } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Dashboard } from "@/components/Dashboard";
import { TabEmptyState } from "@/components/TabEmptyState";
import { useActiveTrip } from "@/lib/useActiveTrip";
import { useEntitlements } from "@/hooks/useEntitlements";
import { computeTripPhase } from "@/components/InTripExpenseTracker";
import type { TripFormData } from "@/lib/schema";

/**
 * SAVE tab — phase-aware savings + spending hub.
 *
 * Before trip: savings tracker + milestones + amount left to save.
 * During / after trip: in-trip expense tracker (manual logging only — no
 * banking language) replaces the savings widgets, since the saving phase
 * is over by then.
 *
 * Important: every tracker on this tab is manual logging only. Never imply
 * real banking, real deposits, or fund transfers.
 */
export default function SaveTab() {
  const [, setLocation] = useLocation();
  const { isLoaded, isSignedIn, isLoading, primary, parsed } = useActiveTrip();
  const { entitlements, loaded: entLoaded } = useEntitlements();
  const [workingData, setWorkingData] = useState<TripFormData | null>(null);

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      setLocation("/sign-in?redirect=/save");
    }
  }, [isLoaded, isSignedIn, setLocation]);

  // Free (non-grandfathered) users don't have access to the savings tracker.
  useEffect(() => {
    if (entLoaded && isSignedIn && !entitlements.hasFullAccess) {
      setLocation("/");
    }
  }, [entLoaded, isSignedIn, entitlements.hasFullAccess, setLocation]);

  useEffect(() => {
    if (parsed) setWorkingData(parsed);
  }, [parsed]);

  const phase = useMemo(
    () => (workingData ? computeTripPhase(workingData) : "before"),
    [workingData],
  );

  if (!isLoaded || isLoading) {
    return (
      <AppShell>
        <div className="flex min-h-[60dvh] items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      </AppShell>
    );
  }

  if (!workingData) {
    return (
      <AppShell>
        <TabEmptyState
          icon={PiggyBank}
          eyebrow="Save"
          title="Nothing to track yet."
          body="Plan a trip first, then come back here to log your savings progress."
        />
      </AppShell>
    );
  }

  // Phase-aware section layout:
  //  before  → keep saving for it (savings tracker + milestones)
  //  during  → trip is live, swap to in-trip expense tracker
  //  after   → trip done, show the spending summary
  const sections =
    phase === "before"
      ? (["savings-tracker", "milestones", "progress"] as const)
      : (["in-trip-tracker", "progress"] as const);

  const header =
    phase === "before"
      ? {
          icon: PiggyBank,
          eyebrow: "Save",
          title: "Track your savings",
          body: "Log how much you've set aside and see if you're on pace.",
        }
      : phase === "during"
        ? {
            icon: Receipt,
            eyebrow: "Trip Mode",
            title: "Track your trip spending",
            body: "Log expenses as you go and see how much budget you have left.",
          }
        : {
            icon: Receipt,
            eyebrow: "Trip Summary",
            title: "Your trip spending",
            body: "Review what you spent and where it went.",
          };

  const HeaderIcon = header.icon;

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto px-2 sm:px-0 py-4 sm:py-6 space-y-4">
        <header className="px-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground mb-1 flex items-center gap-1.5">
            <HeaderIcon className="w-3 h-3" />
            {header.eyebrow}
          </p>
          <h1 className="font-serif font-bold text-2xl sm:text-3xl text-foreground">
            {header.title}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">{header.body}</p>
        </header>

        <Dashboard
          data={workingData}
          onUpdateData={setWorkingData}
          savedTripId={primary?.id ?? null}
          sections={[...sections]}
        />
      </div>
    </AppShell>
  );
}
