import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Loader2, PiggyBank } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Dashboard } from "@/components/Dashboard";
import { TabEmptyState } from "@/components/TabEmptyState";
import { useActiveTrip } from "@/lib/useActiveTrip";
import { useEntitlements } from "@/hooks/useEntitlements";
import type { TripFormData } from "@/lib/schema";

/**
 * SAVE tab — manual savings tracking only.
 *
 * Per the simplification spec, this tab is ONLY about savings progress
 * (monthly/weekly/daily targets + amount saved so far). It deliberately
 * excludes the "Already Paid" expense tracker and the "Can I Afford This"
 * widget — those belong elsewhere (or nowhere) per the overhaul brief.
 *
 * Important: this tracker is manual logging only. Never imply real banking,
 * real deposits, or fund transfers.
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

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto px-2 sm:px-0 py-4 sm:py-6 space-y-4">
        <header className="px-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground mb-1">
            Save
          </p>
          <h1 className="font-serif font-bold text-2xl sm:text-3xl text-foreground">
            Track your savings
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Log how much you've set aside and see if you're on pace.
          </p>
        </header>

        <Dashboard
          data={workingData}
          onUpdateData={setWorkingData}
          savedTripId={primary?.id ?? null}
          sections={["savings-tracker", "progress"]}
        />
      </div>
    </AppShell>
  );
}
