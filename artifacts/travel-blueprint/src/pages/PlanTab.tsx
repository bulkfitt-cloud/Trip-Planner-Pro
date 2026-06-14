import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Loader2, Map, Pencil, Scale } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { Dashboard } from "@/components/Dashboard";
import { TabEmptyState } from "@/components/TabEmptyState";
import { ExportPDFButton } from "@/components/ExportPDFButton";
import { SavingForToggle } from "@/components/SavingForToggle";
import { Button } from "@/components/ui/button";
import { useActiveTrip } from "@/lib/useActiveTrip";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useUpgradeModal } from "@/lib/upgradeModal";
import { useSavingsGoal } from "@/lib/savingsGoal";
import { fetchTripSavings, type SavingsState } from "@/lib/api";
import { saveLocalDraft } from "@/lib/localDraft";
import { clearFormDraft } from "@/lib/formDraft";
import type { TripFormData } from "@/lib/schema";
import { sharingApplies } from "@/lib/calculations";

/**
 * PLAN — Trip Overview, Budget, and Cost Breakdown. Available to all users
 * (signed-out included) so the calculator is genuinely useful without an
 * account.
 */
export default function PlanTab() {
  const [, setLocation] = useLocation();
  const { isLoaded, isLoading, primary, parsed, activeTripId, isSignedIn } =
    useActiveTrip();
  const [workingData, setWorkingData] = useState<TripFormData | null>(null);
  const { open: openUpgrade } = useUpgradeModal();
  const { entitlements, loaded: entLoaded } = useEntitlements();
  const { basis } = useSavingsGoal();

  function handleCompare() {
    // Wait for entitlements to resolve so premium users don't get a transient
    // upgrade prompt on a fast click.
    if (!entLoaded) return;
    if (!entitlements.hasFullAccess) {
      openUpgrade("save_limit");
      return;
    }
    setLocation(activeTripId ? `/compare?trip=${activeTripId}` : "/compare");
  }

  // Live savings balance for the active trip — keeps Plan's "saved so far" /
  // "left to save" in lockstep with the Save tab (one source of truth).
  const savingsQuery = useQuery<SavingsState>({
    queryKey: ["trip-savings", activeTripId],
    queryFn: () => fetchTripSavings(activeTripId as string),
    enabled: !!activeTripId,
  });
  // Only surface the live balance once the tracker has real activity (a
  // positive balance or at least one logged entry). A brand-new savings record
  // reads as 0, which would otherwise mask the "already saved" amount the user
  // entered in the calculator — so in that case we leave it undefined and let
  // the dashboard fall back to data.amountSaved.
  const liveSavings = activeTripId ? savingsQuery.data : undefined;
  const savedAmount =
    liveSavings &&
    (liveSavings.currentAmount > 0 || liveSavings.entries.length > 0)
      ? liveSavings.currentAmount
      : undefined;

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
          icon={Map}
          eyebrow="Plan"
          title="No trip yet."
          body="Use the calculator on the Home tab to plan your first trip."
          ctaLabel="Open calculator"
          onCta={() => setLocation("/")}
        />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto px-2 sm:px-0 py-4 sm:py-6 space-y-4">
        <header className="px-1 flex items-start justify-between gap-3 flex-wrap">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground mb-1 flex items-center gap-1.5">
              <Map className="w-3 h-3" />
              Plan
            </p>
            <h1 className="font-serif font-bold text-2xl sm:text-3xl text-foreground">
              Your trip plan
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Overview, budget, and costs — all in one place.
            </p>
            {sharingApplies(workingData) && (
              <div className="mt-3 flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Saving for
                </span>
                <SavingForToggle travelers={workingData.travelers} size="sm" />
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                // Link the local draft to the trip currently being viewed so
                // the calculator opens pre-filled with this exact trip and
                // submitting updates it in place (never creates a duplicate).
                if (workingData) {
                  saveLocalDraft(workingData, activeTripId ?? undefined);
                }
                // Deliberately opening a trip to edit: drop any stale
                // in-progress draft so this trip's data loads cleanly (the
                // calculator restores the in-progress draft ahead of the trip).
                clearFormDraft();
                setLocation("/calculate?edit=1");
              }}
              data-testid="button-edit-trip"
              className="gap-1.5"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit trip
            </Button>
            <ExportPDFButton data={workingData} />
            {isSignedIn && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleCompare}
                data-testid="button-compare-this-trip"
                className="gap-1.5"
              >
                <Scale className="w-3.5 h-3.5" />
                Compare this trip
              </Button>
            )}
          </div>
        </header>

        <Dashboard
          data={workingData}
          onUpdateData={handleUpdateData}
          sections={["hero", "budget", "pace", "cost-breakdown", "pdf-nudge"]}
          savedAmount={savedAmount}
          goalBasis={basis}
        />
      </div>
    </AppShell>
  );
}

