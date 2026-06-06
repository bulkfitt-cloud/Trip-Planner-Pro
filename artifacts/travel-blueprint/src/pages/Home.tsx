import { useLocation } from "wouter";
import { Loader2, Plus, Map } from "lucide-react";
import { Calculator } from "@/components/Calculator";
import { PremiumDashboard } from "@/components/PremiumDashboard";
import { AppShell } from "@/components/AppShell";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useActiveTrip } from "@/lib/useActiveTrip";

/**
 * HOME — the landing surface, which depends on the user's tier:
 *
 *   - Free / signed-out users see the trip calculator (the "Calculate" tab).
 *   - Premium users see their dashboard: their most-recent saved trip,
 *     savings progress, and quick actions. With no saved trip yet they get an
 *     empty state pointing to the calculator.
 */
export default function Home() {
  const [, setLocation] = useLocation();
  const { entitlements, loaded, isSignedIn, isAuthLoaded } = useEntitlements();
  const { isLoading, primary, parsed } = useActiveTrip();

  // Signed-in users: wait for entitlements before choosing a surface, so a
  // premium user never briefly flashes the calculator before the dashboard.
  if (isSignedIn && (!isAuthLoaded || !loaded)) {
    return (
      <AppShell>
        <div className="flex min-h-[60dvh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      </AppShell>
    );
  }

  // Free / signed-out → calculator.
  if (!entitlements.hasFullAccess) {
    return <Calculator />;
  }

  // Premium: wait for saved trips to resolve.
  if (isLoading) {
    return (
      <AppShell>
        <div className="flex min-h-[60dvh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      </AppShell>
    );
  }

  // Premium with no trip yet → empty state.
  if (!primary || !parsed) {
    return (
      <AppShell>
        <div className="max-w-md mx-auto mt-10 px-2">
          <div className="bg-card border border-border rounded-3xl p-6 sm:p-8 text-center shadow-sm">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary/10 text-primary mb-4">
              <Map className="w-6 h-6" />
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground mb-2">
              Home
            </p>
            <h2 className="font-serif font-bold text-xl sm:text-2xl text-foreground mb-2">
              No saved trip yet
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed mb-5">
              Plan your first trip and it'll show up here with your savings
              progress and quick actions.
            </p>
            <button
              type="button"
              onClick={() => setLocation("/calculate?new=1")}
              className="inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-semibold px-4 py-2.5 rounded-xl hover:bg-primary/90 active:scale-95 transition-all text-sm"
            >
              <Plus className="w-4 h-4" /> Calculate your first trip
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PremiumDashboard data={parsed} tripId={primary.id} />
    </AppShell>
  );
}
