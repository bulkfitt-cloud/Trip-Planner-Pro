import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  addDays,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  format,
} from "date-fns";
import {
  CalendarDays,
  Check,
  ChevronDown,
  Loader2,
  Lock,
  Map,
  PartyPopper,
  PiggyBank,
  Plus,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TabEmptyState } from "@/components/TabEmptyState";
import { LogSavingsModal } from "@/components/LogSavingsModal";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useActiveTrip } from "@/lib/useActiveTrip";
import { setActiveTripId, clearActiveTripId } from "@/lib/activeTrip";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useUpgradeModal } from "@/lib/upgradeModal";
import { calculateTripFinances, sharingApplies } from "@/lib/calculations";
import {
  useSavingsGoal,
  savingsGoalAmount,
  goalBasisLabel,
} from "@/lib/savingsGoal";
import { SavingForToggle } from "@/components/SavingForToggle";
import { loadLocalDraft, clearLocalDraft } from "@/lib/localDraft";
import {
  deleteSavedTrip,
  fetchTripSavings,
  listSavedTrips,
  updateTripSavingsPlan,
  type SavedTripRecord,
  type SavingsState,
} from "@/lib/api";
import { tripFormSchema, type TripFormData } from "@/lib/schema";
import { DestinationImage } from "@/components/DestinationImage";

const fmt0 = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.max(0, n));

const fmt2 = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.max(0, n));

function deserialize(raw: Record<string, unknown>): TripFormData | null {
  try {
    return tripFormSchema.parse({
      ...raw,
      startDate: new Date(raw.startDate as string),
      returnDate: raw.returnDate ? new Date(raw.returnDate as string) : undefined,
    });
  } catch {
    return null;
  }
}

/**
 * Premium gate for the Save tab. Savings tracking is premium-only, so we resolve
 * auth + entitlements here and only mount the savings content (and its queries)
 * for premium users. Free / signed-out users — including direct navigation to
 * `/save` — get a locked upgrade (or sign-in) prompt instead of the savings
 * tools, before any Save UI renders.
 */
export default function SaveTab() {
  const [, setLocation] = useLocation();
  const { open: openUpgrade } = useUpgradeModal();
  const {
    entitlements,
    loaded: entLoaded,
    isAuthLoaded,
    isSignedIn,
  } = useEntitlements();

  if (!isAuthLoaded || (isSignedIn && !entLoaded)) {
    return (
      <AppShell>
        <div className="flex min-h-[60dvh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      </AppShell>
    );
  }

  // Signed-out: prompt sign-in rather than exposing the savings tools.
  if (!isSignedIn) {
    return (
      <AppShell>
        <TabEmptyState
          icon={Lock}
          eyebrow="Premium"
          title="Sign in to track your savings"
          body="Savings tracking is a Premium feature. Sign in to set a goal and log your progress toward your trip."
          ctaLabel="Sign in"
          onCta={() => setLocation("/sign-in")}
        />
      </AppShell>
    );
  }

  // Signed-in but free: show a locked upgrade prompt, not the savings tools.
  if (!entitlements.hasFullAccess) {
    return (
      <AppShell>
        <TabEmptyState
          icon={Lock}
          eyebrow="Premium feature"
          title="Unlock savings tracking with Premium"
          body="Set a savings goal for your trip and watch your progress grow. Upgrade to Premium to track every dollar toward your next adventure."
          ctaLabel="Upgrade to Premium"
          onCta={() => openUpgrade("save_limit")}
        />
      </AppShell>
    );
  }

  return <SaveTabContent />;
}

function SaveTabContent() {
  const [, setLocation] = useLocation();
  const { isLoaded, isLoading, isSignedIn, primary, parsed, activeTripId } =
    useActiveTrip();

  const tripsQuery = useQuery({
    queryKey: ["saved-trips"],
    queryFn: listSavedTrips,
    enabled: isLoaded && isSignedIn,
  });
  const trips = useMemo(() => tripsQuery.data?.trips ?? [], [tripsQuery.data]);

  // The active trip, its data, and the savings-balance id all come straight
  // from the shared `useActiveTrip` hook, which now honours the global dropdown
  // selection (persisted in localStorage). Selecting a trip here therefore
  // updates Home and Plan too — one source of truth across every tab.
  const activeTrip: SavedTripRecord | null = primary;

  // `parsed` already resolves the freshest trip (an explicit selection, a
  // brand-new local calculation, or the most-recent saved trip — by recency),
  // so it keeps Save in lockstep with the calculator, Home, and Plan.
  const data: TripFormData | null = useMemo(() => {
    return parsed ?? (activeTrip ? deserialize(activeTrip.data) : null);
  }, [activeTrip, parsed]);

  // Which trip the live savings balance is attached to — a stable id, so
  // savings persist across recalculations of the same trip. When the active
  // trip is a brand-new, unsaved calculation, this is null and we track its
  // balance locally instead.
  const tripId = activeTripId;

  // Make a dropdown choice the app-wide active trip (or clear it, e.g. after
  // deleting the active trip so the next one takes over).
  const handleSelectTrip = (id: string | null) => {
    if (id) setActiveTripId(id);
    else clearActiveTripId();
  };

  const savingsQuery = useQuery<SavingsState>({
    queryKey: ["trip-savings", tripId],
    queryFn: () => fetchTripSavings(tripId as string),
    enabled: !!tripId,
  });

  if (!isLoaded || isLoading || tripsQuery.isLoading) {
    return (
      <AppShell>
        <div className="flex min-h-[60dvh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      </AppShell>
    );
  }

  // No saved trips remain (e.g. the user deleted them all) — point them back to
  // the calculator. Savings tracking lives on saved trips, so there is nothing
  // to show here without one.
  if (trips.length === 0) {
    return (
      <AppShell>
        <TabEmptyState
          icon={PiggyBank}
          eyebrow="Save"
          title="No saved trips yet"
          body="Calculate and save a trip to start tracking your savings."
          ctaLabel="Open calculator"
          onCta={() => setLocation("/")}
        />
      </AppShell>
    );
  }

  if (!data) {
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
      <SaveBoard
        data={data}
        tripId={tripId}
        savings={savingsQuery.data ?? null}
        savingsLoading={!!tripId && savingsQuery.isLoading}
        trips={trips}
        activeTrip={activeTrip}
        isSignedIn={isSignedIn}
        onSelectTrip={handleSelectTrip}
        onGoHome={() => setLocation("/")}
        onViewPlan={() => setLocation("/plan")}
      />
    </AppShell>
  );
}

function SaveBoard({
  data,
  tripId,
  savings,
  savingsLoading,
  trips,
  activeTrip,
  isSignedIn,
  onSelectTrip,
  onGoHome,
  onViewPlan,
}: {
  data: TripFormData;
  tripId: string | null;
  savings: SavingsState | null;
  savingsLoading: boolean;
  trips: SavedTripRecord[];
  activeTrip: SavedTripRecord | null;
  isSignedIn: boolean;
  onSelectTrip: (id: string | null) => void;
  onGoHome: () => void;
  onViewPlan: () => void;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { basis } = useSavingsGoal();
  const [logOpen, setLogOpen] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [runConfetti, setRunConfetti] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<SavedTripRecord | null>(
    null,
  );
  const seededTripIds = useRef(new Set<string>());

  const deleteTripMutation = useMutation({
    mutationFn: (id: string) => deleteSavedTrip(id),
    onSuccess: (_void, deletedId) => {
      // If the trip we removed was the one on screen, fall back to the next
      // remaining trip (or nothing, which surfaces the empty state upstream).
      if (activeTrip?.id === deletedId) {
        const next = trips.find((t) => t.id !== deletedId);
        onSelectTrip(next?.id ?? null);
      }
      // If the Plan/Save tabs' local draft was editing this trip, wipe it so
      // the deleted trip's plan doesn't linger on the Plan tab.
      const draft = loadLocalDraft();
      if (draft?.tripId === deletedId) {
        clearLocalDraft();
      }
      // Also drop the trip's "goal celebrated" flag.
      try {
        localStorage.removeItem(`tb-celebrated-${deletedId}`);
      } catch {
        // ignore storage errors
      }
      // Drop the deleted trip's savings cache (the backend cascade already
      // removed its progress + logs) and refresh the trip list.
      qc.removeQueries({ queryKey: ["trip-savings", deletedId] });
      void qc.invalidateQueries({ queryKey: ["saved-trips"] });
      setPendingDelete(null);
      toast({
        title: "Trip deleted",
        description: "The trip and its savings progress were removed.",
      });
    },
    onError: (err: Error) => {
      setPendingDelete(null);
      toast({
        title: "Could not delete trip",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const stats = calculateTripFinances(data);
  // The savings goal tracks either the user's share or the full group total,
  // per the shared basis selector (one source of truth across Home/Plan/Save).
  const target = savingsGoalAmount(
    stats.totalCost,
    data.travelers,
    basis,
    sharingApplies(data),
  );

  // Open the Log Savings modal automatically when arrived via /save?log=1
  // (the dashboard's "Log Savings" quick action).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("log") !== "1") return;
    if (!tripId) return;
    setLogOpen(true);
    params.delete("log");
    const qs = params.toString();
    window.history.replaceState(
      {},
      "",
      window.location.pathname + (qs ? `?${qs}` : ""),
    );
  }, [tripId]);

  // Seed the live savings balance from the calculator's "already saved"
  // amount the first time each trip is opened, so the Save tab starts in
  // sync with the numbers the user entered on Home. Guarded per-trip so
  // switching between trips still seeds each one. The goal itself always
  // tracks the live trip cost (stats.totalCost), so we deliberately do not
  // persist a target here — that keeps a single source of truth.
  useEffect(() => {
    if (!tripId || !savings) return;
    if (seededTripIds.current.has(tripId)) return;
    if (
      savings.currentAmount === 0 &&
      savings.entries.length === 0 &&
      data.amountSaved > 0
    ) {
      seededTripIds.current.add(tripId);
      void updateTripSavingsPlan(tripId, {
        currentAmount: data.amountSaved,
      })
        .then((s) => qc.setQueryData(["trip-savings", tripId], s))
        .catch(() => {
          seededTripIds.current.delete(tripId);
        });
    }
  }, [tripId, savings, data.amountSaved, qc]);

  // Until the live tracker has real activity (a positive balance or at least
  // one logged entry), fall back to the calculator's "already saved" amount so
  // a freshly entered starting balance shows right away — even before it's been
  // seeded into the tracker on first visit.
  const liveBalance = Math.max(0, savings?.currentAmount ?? 0);
  const hasLiveActivity =
    !!savings && (liveBalance > 0 || savings.entries.length > 0);
  const saved = tripId
    ? hasLiveActivity
      ? liveBalance
      : Math.max(0, data.amountSaved)
    : data.amountSaved;
  const remaining = Math.max(0, target - saved);
  const pctFunded = target > 0 ? Math.min(100, (saved / target) * 100) : 0;

  const today = new Date();
  const daysRemaining = Math.max(
    0,
    differenceInCalendarDays(data.startDate, today),
  );
  const daysForPace = Math.max(1, daysRemaining);
  const monthsForPace = Math.max(
    1,
    differenceInCalendarMonths(data.startDate, today),
  );
  const dailyReq = remaining / daysForPace;
  const weeklyReq = dailyReq * 7;
  const monthlyReq = remaining / monthsForPace;

  const tripEnd = addDays(data.startDate, Math.max(0, data.tripLength - 1));
  const dateRange = `${format(data.startDate, "MMM d")} – ${format(
    tripEnd,
    "MMM d, yyyy",
  )}`;

  // Pace status: compare actual savings against the linear schedule from the
  // day tracking started to departure.
  const startedAt = savings?.startedAt ? new Date(savings.startedAt) : today;
  const totalSpan = Math.max(
    1,
    differenceInCalendarDays(data.startDate, startedAt),
  );
  const elapsed = Math.max(
    0,
    Math.min(totalSpan, differenceInCalendarDays(today, startedAt)),
  );
  const expectedByNow = target * (elapsed / totalSpan);

  type Status = "done" | "ahead" | "on" | "behind";
  const status: Status =
    remaining <= 0
      ? "done"
      : saved >= expectedByNow * 1.05
        ? "ahead"
        : saved >= expectedByNow * 0.95
          ? "on"
          : "behind";

  const isComplete = target > 0 && saved >= target;

  const celebrationKey = `tb-celebrated-${tripId ?? "local"}`;

  // Detect when a trip's goal becomes fully funded and open the celebration.
  // We only *read* the persisted flag here (never write it) so React 18
  // StrictMode's throwaway effect pass can't silently consume the event.
  // If the balance drops back below the goal we clear the flag, so reaching
  // the goal again re-triggers the celebration.
  useEffect(() => {
    if (target <= 0) return;
    if (tripId && savingsLoading) return; // wait for the real balance
    let celebrated = false;
    try {
      celebrated = localStorage.getItem(celebrationKey) === "1";
    } catch {
      // ignore (private mode, etc.)
    }
    if (isComplete) {
      if (!celebrated) {
        setShowCelebration(true);
        setRunConfetti(true);
      }
    } else if (celebrated) {
      try {
        localStorage.removeItem(celebrationKey);
      } catch {
        // ignore
      }
    }
  }, [isComplete, target, savingsLoading, celebrationKey, tripId]);

  // Persist the "already celebrated" flag only once the modal is actually
  // shown — kept separate from detection so it survives StrictMode safely.
  useEffect(() => {
    if (!showCelebration) return;
    try {
      localStorage.setItem(celebrationKey, "1");
    } catch {
      // ignore
    }
  }, [showCelebration, celebrationKey]);

  // Confetti runs for ~4s, then leaves the success banner behind.
  useEffect(() => {
    if (!runConfetti) return;
    const t = setTimeout(() => setRunConfetti(false), 4200);
    return () => clearTimeout(t);
  }, [runConfetti]);

  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-5 sm:pt-7">
      {/* Header */}
      <header className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-bold tracking-tight text-foreground">
            Save
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track your progress and save for your trip
          </p>
        </div>
        <TripSelector
          activeTrip={activeTrip}
          trips={trips}
          destination={data.destination}
          dateRange={dateRange}
          onSelectTrip={onSelectTrip}
          onDeleteTrip={setPendingDelete}
        />
      </header>

      <motion.div
        initial="hidden"
        animate="show"
        variants={{
          hidden: { opacity: 0 },
          show: { opacity: 1, transition: { staggerChildren: 0.07 } },
        }}
        className="space-y-4"
      >
        {/* Trip Goal */}
        <Card>
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Trip Goal
              </p>
              <p className="mt-1 font-serif text-4xl font-bold tracking-tight text-foreground tabular-nums sm:text-5xl">
                {fmt0(target)}
              </p>
              <p className="mt-1 text-xs font-medium text-muted-foreground">
                Goal: {goalBasisLabel(basis)}
              </p>
              <p className="mt-2 text-sm font-medium text-foreground">
                {daysRemaining} days remaining
              </p>
              <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                <CalendarDays className="h-4 w-4" />
                {format(data.startDate, "MMM d, yyyy")}
              </p>
            </div>
            <div className="shrink-0">
              <DestinationImage
                destination={data.destination}
                className="h-24 w-28 rounded-2xl object-cover shadow-sm sm:h-32 sm:w-40"
              />
            </div>
          </div>
          {sharingApplies(data) && (
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Saving for
              </p>
              <SavingForToggle travelers={data.travelers} size="sm" />
            </div>
          )}
        </Card>

        {/* Savings Progress */}
        <Card>
          <h2 className="mb-3 text-base font-semibold text-foreground">
            Savings Progress
          </h2>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Saved So Far</p>
              <p className="mt-0.5 text-2xl font-bold text-secondary tabular-nums">
                {fmt0(saved)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Remaining</p>
              <p className="mt-0.5 text-2xl font-bold text-foreground tabular-nums">
                {fmt0(remaining)}
              </p>
            </div>
          </div>
          <ProgressBar pct={pctFunded} />
          <div className="mt-2 flex items-center justify-between text-xs">
            {isComplete ? (
              <span className="font-semibold text-secondary">
                Goal reached 🎉
              </span>
            ) : (
              <span className="font-medium text-foreground">
                {Math.round(pctFunded)}% funded
              </span>
            )}
            <span className="text-muted-foreground tabular-nums">
              Goal: {fmt0(target)} · {goalBasisLabel(basis)}
            </span>
          </div>
          {isComplete && (
            <div className="mt-3 flex">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-secondary"
                style={{ backgroundColor: "hsl(var(--secondary) / 0.12)" }}
              >
                <Check className="h-3.5 w-3.5" />
                Ready to travel
              </span>
            </div>
          )}
        </Card>

        {/* Required Savings Pace */}
        <Card>
          <h2 className="mb-4 text-base font-semibold text-foreground">
            Required Savings Pace
          </h2>
          <div className="grid grid-cols-3 divide-x divide-border">
            <PaceCell
              label="Daily Goal"
              value={fmt2(dailyReq)}
              unit="per day"
              colorVar="--chart-2"
            />
            <PaceCell
              label="Weekly Goal"
              value={fmt2(weeklyReq)}
              unit="per week"
              colorVar="--chart-1"
            />
            <PaceCell
              label="Monthly Goal"
              value={fmt2(monthlyReq)}
              unit="per month"
              colorVar="--chart-3"
            />
          </div>
        </Card>

        {/* Log Savings */}
        {tripId ? (
          <button
            type="button"
            onClick={() => setLogOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-3xl bg-foreground py-4 text-base font-semibold text-background shadow-sm transition-transform active:scale-[0.99]"
          >
            <Plus className="h-5 w-5" />
            Log Savings
          </button>
        ) : (
          <SaveGate isSignedIn={isSignedIn} onGoHome={onGoHome} />
        )}

        {/* Status / success banner */}
        {isComplete ? (
          <SuccessBanner />
        ) : (
          <StatusCard status={status} dailyReq={dailyReq} />
        )}

        {/* Recent Savings */}
        <RecentSavings
          savings={savings}
          loading={savingsLoading}
          hasTrip={!!tripId}
        />
      </motion.div>

      {tripId && (
        <LogSavingsModal
          open={logOpen}
          onOpenChange={setLogOpen}
          tripId={tripId}
          suggested={weeklyReq}
        />
      )}

      <AlertDialog
        open={!!pendingDelete}
        onOpenChange={(open) => {
          if (!open && !deleteTripMutation.isPending) setPendingDelete(null);
        }}
      >
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this saved trip?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove the trip from your saved trips and savings
              tracker.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteTripMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteTripMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (pendingDelete) deleteTripMutation.mutate(pendingDelete.id);
              }}
            >
              {deleteTripMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Delete Trip"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AnimatePresence>
        {runConfetti && <Confetti key="confetti" />}
      </AnimatePresence>

      <AnimatePresence>
        {showCelebration && (
          <CelebrationModal
            key="celebration"
            destination={data.destination}
            onViewPlan={() => {
              setShowCelebration(false);
              onViewPlan();
            }}
            onKeepSaving={() => setShowCelebration(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 16 },
        show: { opacity: 1, y: 0 },
      }}
      className="rounded-3xl border border-border bg-card p-5 shadow-sm"
    >
      {children}
    </motion.div>
  );
}

function ProgressBar({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className="mt-4 h-6 w-full overflow-hidden rounded-full bg-muted">
      <div
        className="flex h-full items-center justify-end rounded-full bg-secondary px-2.5 transition-all duration-700"
        style={{ width: `${Math.max(clamped, 12)}%` }}
      >
        <span className="text-[11px] font-bold text-secondary-foreground tabular-nums">
          {Math.round(clamped)}%
        </span>
      </div>
    </div>
  );
}

function PaceCell({
  label,
  value,
  unit,
  colorVar,
}: {
  label: string;
  value: string;
  unit: string;
  colorVar: string;
}) {
  const color = `hsl(var(${colorVar}))`;
  return (
    <div className="flex flex-col items-center px-1 text-center">
      <span
        className="mb-2 flex h-9 w-9 items-center justify-center rounded-full"
        style={{ backgroundColor: `hsl(var(${colorVar}) / 0.12)` }}
      >
        <CalendarDays className="h-4 w-4" style={{ color }} />
      </span>
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <p
        className="mt-0.5 text-lg font-bold tabular-nums sm:text-xl"
        style={{ color }}
      >
        {value}
      </p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">{unit}</p>
    </div>
  );
}

const STATUS_COPY: Record<
  "done" | "ahead" | "on" | "behind",
  { title: string; body: (daily: string) => string }
> = {
  done: {
    title: "Goal reached!",
    body: () => "You've saved enough for this trip. Time to start packing.",
  },
  ahead: {
    title: "You're ahead!",
    body: () => "You're saving faster than planned. You'll reach your goal early.",
  },
  on: {
    title: "You're on track!",
    body: () => "Keep saving at this rate and you'll reach your goal on time.",
  },
  behind: {
    title: "A little behind",
    body: (daily) => `Save about ${daily} a day to catch back up to your goal.`,
  },
};

function StatusCard({
  status,
  dailyReq,
}: {
  status: "done" | "ahead" | "on" | "behind";
  dailyReq: number;
}) {
  const positive = status === "done" || status === "ahead" || status === "on";
  const accentVar = positive ? "--secondary" : "--primary";
  const accent = `hsl(var(${accentVar}))`;
  const copy = STATUS_COPY[status];

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 16 },
        show: { opacity: 1, y: 0 },
      }}
      className="flex items-center gap-4 overflow-hidden rounded-3xl border p-5 shadow-sm"
      style={{
        backgroundColor: `hsl(var(${accentVar}) / 0.08)`,
        borderColor: `hsl(var(${accentVar}) / 0.2)`,
      }}
    >
      <span
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white"
        style={{ backgroundColor: accent }}
      >
        {positive ? (
          <Check className="h-6 w-6" />
        ) : (
          <TrendingUp className="h-6 w-6" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold" style={{ color: accent }}>
          {copy.title}
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {copy.body(fmt2(dailyReq))}
        </p>
      </div>
      <TrendGlyph color={accent} />
    </motion.div>
  );
}

function TrendGlyph({ color }: { color: string }) {
  return (
    <svg
      width="64"
      height="44"
      viewBox="0 0 64 44"
      fill="none"
      className="hidden shrink-0 sm:block"
      aria-hidden
    >
      <path
        d="M2 42 L60 6"
        stroke={color}
        strokeWidth="2"
        strokeDasharray="4 4"
        strokeLinecap="round"
      />
      <path
        d="M2 42 L60 6 L60 42 Z"
        fill={color}
        fillOpacity="0.12"
      />
      <path
        d="M58 2 l1.2 2.6 2.8 .3 -2.1 1.9 .6 2.8 -2.5 -1.4 -2.5 1.4 .6 -2.8 -2.1 -1.9 2.8 -.3 z"
        fill={color}
      />
    </svg>
  );
}

function SuccessBanner() {
  const accent = "hsl(var(--secondary))";
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 16 },
        show: { opacity: 1, y: 0 },
      }}
      className="flex items-center gap-4 overflow-hidden rounded-3xl border p-5 shadow-sm"
      style={{
        backgroundColor: "hsl(var(--secondary) / 0.08)",
        borderColor: "hsl(var(--secondary) / 0.2)",
      }}
    >
      <span
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white"
        style={{ backgroundColor: accent }}
      >
        <Check className="h-6 w-6" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold" style={{ color: accent }}>
          You're fully funded!
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Amazing! You've reached your goal.
        </p>
      </div>
      <TrendGlyph color={accent} />
    </motion.div>
  );
}

function Confetti() {
  const pieces = useMemo(() => {
    const colors = [
      "hsl(var(--primary))",
      "hsl(var(--secondary))",
      "hsl(var(--chart-3))",
      "hsl(var(--chart-2))",
      "hsl(var(--chart-1))",
    ];
    return Array.from({ length: 90 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * 0.7,
      duration: 2.6 + Math.random() * 1.8,
      size: 6 + Math.random() * 8,
      rotate: Math.random() * 360,
      drift: (Math.random() - 0.5) * 140,
      color: colors[i % colors.length],
      round: Math.random() > 0.5,
    }));
  }, []);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
      className="pointer-events-none fixed inset-0 z-[110] overflow-hidden"
      aria-hidden
    >
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          initial={{ y: "-12vh", x: 0, opacity: 1, rotate: p.rotate }}
          animate={{ y: "112vh", x: p.drift, rotate: p.rotate + 540 }}
          transition={{ duration: p.duration, delay: p.delay, ease: "easeIn" }}
          style={{
            position: "absolute",
            left: `${p.left}%`,
            width: p.size,
            height: p.round ? p.size : p.size * 0.42,
            backgroundColor: p.color,
            borderRadius: p.round ? "9999px" : "2px",
          }}
        />
      ))}
    </motion.div>
  );
}

function CelebrationModal({
  destination,
  onViewPlan,
  onKeepSaving,
}: {
  destination: string;
  onViewPlan: () => void;
  onKeepSaving: () => void;
}) {
  const primaryRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onKeepSaving);
  closeRef.current = onKeepSaving;

  useEffect(() => {
    primaryRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
        className="absolute inset-0 bg-foreground/40 backdrop-blur-sm"
        onClick={onKeepSaving}
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Trip fully funded"
        initial={{ opacity: 0, scale: 0.9, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 8 }}
        transition={{ type: "spring", stiffness: 280, damping: 24 }}
        className="relative w-full max-w-sm rounded-[2rem] bg-card p-7 text-center shadow-2xl"
      >
        <div
          className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full"
          style={{
            background:
              "radial-gradient(circle at 50% 40%, hsl(var(--secondary) / 0.18), hsl(var(--chart-3) / 0.16))",
          }}
        >
          <PartyPopper className="h-9 w-9 text-primary" />
        </div>
        <h2 className="font-serif text-2xl font-bold tracking-tight text-foreground">
          Trip Fully Funded 🎉
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          You reached your savings goal for{" "}
          <span className="font-semibold text-foreground">{destination}</span>!
        </p>
        <button
          ref={primaryRef}
          type="button"
          onClick={onViewPlan}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-secondary py-3.5 text-base font-semibold text-secondary-foreground shadow-sm transition-transform active:scale-[0.99]"
        >
          <Map className="h-5 w-5" />
          View Trip Plan
        </button>
        <button
          type="button"
          onClick={onKeepSaving}
          className="mt-3 w-full rounded-2xl border py-3.5 text-base font-semibold text-secondary transition-colors active:scale-[0.99]"
          style={{ borderColor: "hsl(var(--secondary) / 0.4)" }}
        >
          Keep Saving / Add Buffer
        </button>
      </motion.div>
    </div>
  );
}

function TripSelector({
  activeTrip,
  trips,
  destination,
  dateRange,
  onSelectTrip,
  onDeleteTrip,
}: {
  activeTrip: SavedTripRecord | null;
  trips: SavedTripRecord[];
  destination: string;
  dateRange: string;
  onSelectTrip: (id: string | null) => void;
  onDeleteTrip: (trip: SavedTripRecord) => void;
}) {
  // Show the menu whenever there is at least one trip — even a single trip can
  // be deleted from here, so the dropdown affordance always applies.
  const hasMenu = trips.length > 0 && !!activeTrip;

  const chip = (
    <div className="flex items-center gap-2 rounded-2xl border border-border bg-card px-3 py-2 text-left shadow-sm">
      <DestinationImage
        destination={destination}
        alt=""
        className="h-9 w-9 rounded-xl object-cover"
      />
      <div className="min-w-0 max-w-[8.5rem]">
        <p className="truncate text-sm font-semibold text-foreground">
          {destination}
        </p>
        <p className="truncate text-[11px] text-muted-foreground">
          {dateRange}
        </p>
      </div>
      {hasMenu && (
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      )}
    </div>
  );

  if (!hasMenu) return chip;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="outline-none">
        {chip}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 rounded-2xl">
        {trips.map((t) => {
          const parsed = deserialize(t.data);
          const dest =
            parsed?.destination ?? t.title ?? "Trip";
          return (
            <DropdownMenuItem
              key={t.id}
              onClick={() => onSelectTrip(t.id)}
              className="cursor-pointer rounded-xl"
            >
              <span className="truncate">{dest}</span>
              {t.id === activeTrip?.id && (
                <Check className="ml-2 h-4 w-4 shrink-0 text-secondary" />
              )}
              <button
                type="button"
                aria-label={`Delete ${dest}`}
                onClick={(e) => {
                  // Keep this from selecting the trip or just closing the menu —
                  // it should open the confirm modal instead.
                  e.preventDefault();
                  e.stopPropagation();
                  onDeleteTrip(t);
                }}
                className="ml-auto rounded-lg p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SaveGate({
  isSignedIn,
  onGoHome,
}: {
  isSignedIn: boolean;
  onGoHome: () => void;
}) {
  return (
    <div className="rounded-3xl border border-dashed border-border bg-muted/30 p-5 text-center">
      <p className="text-sm font-semibold text-foreground">
        {isSignedIn
          ? "Save this trip to start logging"
          : "Sign in to log your savings"}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {isSignedIn
          ? "Calculate a trip and it's saved automatically — then your progress is tracked here."
          : "Logged savings are stored to your account so they sync across devices."}
      </p>
      <button
        type="button"
        onClick={onGoHome}
        className="mt-3 inline-flex items-center justify-center rounded-2xl bg-foreground px-5 py-2.5 text-sm font-semibold text-background"
      >
        Go to calculator
      </button>
    </div>
  );
}

function RecentSavings({
  savings,
  loading,
  hasTrip,
}: {
  savings: SavingsState | null;
  loading: boolean;
  hasTrip: boolean;
}) {
  const [showAll, setShowAll] = useState(false);

  const rows = useMemo(() => {
    // Drop synthetic 0-amount "Balance adjusted" rows the backend writes when
    // the starting balance is seeded — the starting balance stays invisible,
    // matching the design (Saved So Far = starting balance + logged deposits).
    const entries = (savings?.entries ?? []).filter((e) => e.amount !== 0);
    if (entries.length === 0) return [];
    // Entries arrive newest-first. Compute the running balance after each
    // entry, accounting for the (invisible) seeded starting balance.
    const totalDelta = entries.reduce((a, e) => a + e.amount, 0);
    const startBalance = (savings?.currentAmount ?? 0) - totalDelta;
    const ascending = [...entries].reverse();
    let running = startBalance;
    const withRunning = ascending.map((e) => {
      running += e.amount;
      return { ...e, running };
    });
    return withRunning.reverse();
  }, [savings]);

  const visible = showAll ? rows : rows.slice(0, 3);

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 16 },
        show: { opacity: 1, y: 0 },
      }}
    >
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-base font-semibold text-foreground">
          Recent Savings
        </h2>
        {rows.length > 3 && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="text-sm font-semibold text-primary"
          >
            {showAll ? "Show less" : "View All"}
          </button>
        )}
      </div>

      <div className="rounded-3xl border border-border bg-card p-2 shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading…
          </div>
        ) : !hasTrip ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">
            Save your trip to start a savings history.
          </p>
        ) : rows.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">
            No savings logged yet. Tap "Log Savings" to add your first deposit.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((e) => {
              const positive = e.amount >= 0;
              return (
                <li
                  key={e.id}
                  className="flex items-center gap-3 px-3 py-3"
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-secondary"
                    style={{ backgroundColor: "hsl(var(--secondary) / 0.12)" }}
                  >
                    $
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {format(new Date(e.createdAt), "MMM d, yyyy")}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {e.note || "Manual entry"} · Total {fmt0(e.running)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-sm font-bold tabular-nums ${
                      positive ? "text-secondary" : "text-primary"
                    }`}
                  >
                    {positive ? "+" : "−"}
                    {fmt2(Math.abs(e.amount))}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </motion.div>
  );
}
