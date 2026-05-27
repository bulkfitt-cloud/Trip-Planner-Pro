import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Loader2, PiggyBank } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Dashboard } from "@/components/Dashboard";
import { TabEmptyState } from "@/components/TabEmptyState";
import { useActiveTrip } from "@/lib/useActiveTrip";
import type { TripFormData } from "@/lib/schema";

/**
 * SAVE tab — how am I paying for this and am I on track?
 * Order: Hero → Savings Plan → Live Savings Tracker → Trip Progress →
 * Already Paid → Can I Afford This.
 */
export default function SaveTab() {
  const [, setLocation] = useLocation();
  const { isLoaded, isSignedIn, isLoading, primary, parsed } = useActiveTrip();
  const [workingData, setWorkingData] = useState<TripFormData | null>(null);

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      setLocation("/sign-in?redirect=/save");
    }
  }, [isLoaded, isSignedIn, setLocation]);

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
          body="Plan a trip first, then come back here to set up your savings plan, mark payments, and see if you're on pace."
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
            Funding your trip
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Track savings, mark payments, and see if you're on pace.
          </p>
        </header>

        <Dashboard
          data={workingData}
          onUpdateData={setWorkingData}
          savedTripId={primary?.id ?? null}
          sections={[
            "hero",
            "savings-plan",
            "savings-tracker",
            "progress",
            "paid-tracker",
            "afford",
          ]}
        />
      </div>
    </AppShell>
  );
}
