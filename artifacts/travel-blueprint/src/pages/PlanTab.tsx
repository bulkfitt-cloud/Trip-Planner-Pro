import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Loader2, Map, Bookmark, BookmarkCheck, Scale } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { Dashboard } from "@/components/Dashboard";
import { TabEmptyState } from "@/components/TabEmptyState";
import { ExportPDFButton } from "@/components/ExportPDFButton";
import { SavingForToggle } from "@/components/SavingForToggle";
import { Button } from "@/components/ui/button";
import { useActiveTrip } from "@/lib/useActiveTrip";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useToast } from "@/hooks/use-toast";
import { useUpgradeModal } from "@/lib/upgradeModal";
import { useSavingsGoal } from "@/lib/savingsGoal";
import {
  createSavedTrip,
  updateSavedTrip,
  fetchTripSavings,
  type SavingsState,
} from "@/lib/api";
import { saveLocalDraft } from "@/lib/localDraft";
import type { TripFormData } from "@/lib/schema";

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
  const { toast } = useToast();
  const { open: openUpgrade } = useUpgradeModal();
  const { entitlements, loaded: entLoaded } = useEntitlements();
  const { basis } = useSavingsGoal();
  const queryClient = useQueryClient();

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
  const savedAmount = activeTripId
    ? savingsQuery.data?.currentAmount
    : undefined;

  useEffect(() => {
    if (parsed) setWorkingData(parsed);
  }, [parsed]);

  const saveTripMutation = useMutation({
    mutationFn: async (data: TripFormData) => {
      if (primary?.id) {
        await updateSavedTrip(primary.id, data, primary.title ?? undefined);
        return { id: primary.id, created: false };
      }
      const r = await createSavedTrip(data);
      // Link the draft to the new trip so future recalculations update it in
      // place instead of creating duplicates.
      saveLocalDraft(data, r.id);
      return { id: r.id, created: true };
    },
    onSuccess: (r) => {
      void queryClient.invalidateQueries({ queryKey: ["saved-trips"] });
      toast({
        title: r.created ? "Trip saved" : "Trip updated",
        description: r.created
          ? "Your trip is now saved to your account."
          : "Your changes were saved.",
      });
    },
    onError: (err: Error & { status?: number }) => {
      if (err.status === 403) {
        openUpgrade("save_limit");
        return;
      }
      toast({
        title: "Could not save trip",
        description: err.message,
        variant: "destructive",
      });
    },
  });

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
            {workingData.travelers > 1 && (
              <div className="mt-3 flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Saving for
                </span>
                <SavingForToggle travelers={workingData.travelers} size="sm" />
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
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
            {isSignedIn && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => saveTripMutation.mutate(workingData)}
                disabled={saveTripMutation.isPending}
                className="gap-1.5"
              >
                {saveTripMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : primary?.id ? (
                  <BookmarkCheck className="w-3.5 h-3.5" />
                ) : (
                  <Bookmark className="w-3.5 h-3.5" />
                )}
                {primary?.id ? "Update saved trip" : "Save trip"}
              </Button>
            )}
          </div>
        </header>

        <Dashboard
          data={workingData}
          onUpdateData={handleUpdateData}
          sections={["hero", "budget", "cost-breakdown"]}
          savedAmount={savedAmount}
          goalBasis={basis}
        />
      </div>
    </AppShell>
  );
}

