import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Loader2, Map } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Dashboard } from "@/components/Dashboard";
import { TabEmptyState } from "@/components/TabEmptyState";
import { useActiveTrip } from "@/lib/useActiveTrip";
import { useEntitlements } from "@/hooks/useEntitlements";
import type { TripFormData } from "@/lib/schema";

/**
 * PLAN tab — the trip plan and the savings deadlines.
 *
 * Per the simplification spec, this tab answers a single question:
 *   "What is my trip plan and what are my savings deadlines?"
 *
 * Sections: Plan Overview (Budget) → Cost Breakdown → Milestone Timeline.
 * No hero (the Home tab already shows the active trip), no giant checklist
 * (small contextual checklists belong under each milestone in the timeline).
 */
export default function PlanTab() {
  const [, setLocation] = useLocation();
  const { isLoaded, isSignedIn, isLoading, parsed } = useActiveTrip();
  const { entitlements, loaded: entLoaded } = useEntitlements();
  const [workingData, setWorkingData] = useState<TripFormData | null>(null);

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      setLocation("/sign-in?redirect=/plan");
    }
  }, [isLoaded, isSignedIn, setLocation]);

  // Free (non-grandfathered) users don't have access to the Plan tab.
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
          icon={Map}
          eyebrow="Plan"
          title="No trip yet."
          body="Once you've calculated a trip, your plan overview, cost breakdown, and savings milestones will live here."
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
            Where the money's going and when each milestone is due.
          </p>
        </header>

        <Dashboard
          data={workingData}
          onUpdateData={setWorkingData}
          sections={["budget", "cost-breakdown", "milestones"]}
        />
      </div>
    </AppShell>
  );
}
