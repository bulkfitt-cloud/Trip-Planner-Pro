import { lazy, Suspense, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Loader2, Map } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Dashboard } from "@/components/Dashboard";
import { TabEmptyState } from "@/components/TabEmptyState";
import { useActiveTrip } from "@/lib/useActiveTrip";
import type { TripFormData } from "@/lib/schema";

const Checklists = lazy(() =>
  import("@/components/Checklists").then((m) => ({ default: m.Checklists })),
);

/**
 * PLAN tab — what's the plan and where is the money going?
 * Order: Hero → Budget → Cost Breakdown → Booking Timeline → Checklist.
 */
export default function PlanTab() {
  const [, setLocation] = useLocation();
  const { isLoaded, isSignedIn, isLoading, parsed } = useActiveTrip();
  const [workingData, setWorkingData] = useState<TripFormData | null>(null);

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      setLocation("/sign-in?redirect=/plan");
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
          icon={Map}
          eyebrow="Plan"
          title="No trip yet."
          body="Once you've calculated a trip, your budget, cost breakdown, booking timeline, and checklist will live here."
        />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto px-2 sm:px-0 py-4 sm:py-6 space-y-4">
        <header className="px-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground mb-1">
            Plan
          </p>
          <h1 className="font-serif font-bold text-2xl sm:text-3xl text-foreground">
            Your trip plan
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Where the money's going, when to book, and what to pack.
          </p>
        </header>

        <Dashboard
          data={workingData}
          onUpdateData={setWorkingData}
          sections={["hero", "budget", "cost-breakdown", "timeline"]}
        />

        <Suspense
          fallback={
            <div className="flex justify-center py-8">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
            </div>
          }
        >
          <Checklists key={workingData.tripType} trip={workingData} />
        </Suspense>
      </div>
    </AppShell>
  );
}
