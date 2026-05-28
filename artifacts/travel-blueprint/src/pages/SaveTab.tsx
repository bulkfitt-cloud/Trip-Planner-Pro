import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Loader2, PiggyBank } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Dashboard } from "@/components/Dashboard";
import { TabEmptyState } from "@/components/TabEmptyState";
import { useActiveTrip } from "@/lib/useActiveTrip";
import { saveLocalDraft } from "@/lib/localDraft";
import type { TripFormData } from "@/lib/schema";

/**
 * SAVE — Savings Plan + Live Savings Tracker + Trip Progress.
 *
 * Shows the monthly/weekly/daily savings targets, how much has been logged,
 * and what's still left to save. No premium gates, no phase-aware swaps,
 * no in-trip expense tracker — just one clean savings view.
 */
export default function SaveTab() {
  const [, setLocation] = useLocation();
  const { isLoaded, isLoading, primary, parsed } = useActiveTrip();
  const [workingData, setWorkingData] = useState<TripFormData | null>(null);

  useEffect(() => {
    if (parsed) setWorkingData(parsed);
  }, [parsed]);

  function handleUpdateData(data: TripFormData) {
    setWorkingData(data);
    saveLocalDraft(data);
  }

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
          body="Plan a trip first, then come back here to track your savings."
          ctaLabel="Open calculator"
          onCta={() => setLocation("/")}
        />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto px-2 sm:px-0 py-4 sm:py-6 space-y-4">
        <header className="px-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground mb-1 flex items-center gap-1.5">
            <PiggyBank className="w-3 h-3" />
            Save
          </p>
          <h1 className="font-serif font-bold text-2xl sm:text-3xl text-foreground">
            Track your savings
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            See what you've saved, what's left, and your monthly target.
          </p>
        </header>

        <Dashboard
          data={workingData}
          onUpdateData={handleUpdateData}
          savedTripId={primary?.id ?? null}
          sections={["savings-plan", "savings-tracker", "progress"]}
        />
      </div>
    </AppShell>
  );
}
