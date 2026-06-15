import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useQueries, useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Calculator,
  CalendarDays,
  Check,
  ChevronDown,
  Crown,
  FileText,
  Lightbulb,
  Loader2,
  Lock,
  MapPin,
  PieChart,
  PiggyBank,
  Sparkles,
  Star,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TabEmptyState } from "@/components/TabEmptyState";
import { Button } from "@/components/ui/button";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useUpgradeModal } from "@/lib/upgradeModal";
import { listSavedTrips, fetchTripSavings, type SavingsState } from "@/lib/api";
import { tripFormSchema, type TripFormData } from "@/lib/schema";
import { saveLocalDraft } from "@/lib/localDraft";
import { computeTripMetrics, type TripMetrics } from "@/lib/tripComparison";
import { computeCanDoBoth, type CanDoBothResult } from "@/lib/canDoBoth";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.max(0, n));

function toTitleCase(str: string): string {
  return str.replace(
    /\S+/g,
    (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(),
  );
}

/** First segment of a destination ("Phuket, Thailand" → "Phuket"). */
function shortPlace(destination: string): string {
  const head = destination.split(",")[0]?.trim();
  return toTitleCase(head && head.length > 0 ? head : destination);
}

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

type LoadedTrip = { id: string; title: string; data: TripFormData };

const MIN_LOADING_MS = 3000;

const screenVariants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
};

function PremiumBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-primary">
      <Crown className="h-3.5 w-3.5" /> Premium
    </span>
  );
}

/* ================================================================== */
/* Premium gate                                                        */
/* ================================================================== */

export default function CanIDoBoth() {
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

  if (!isSignedIn) {
    return (
      <AppShell>
        <TabEmptyState
          icon={Lock}
          eyebrow="Premium"
          title="Sign in to plan both trips"
          body="“Can I Do Both?” is a Premium feature. Sign in to see what it would take to fund both of your trips on time."
          ctaLabel="Sign in"
          onCta={() => setLocation("/sign-in")}
        />
      </AppShell>
    );
  }

  if (!entitlements.hasFullAccess) {
    return (
      <AppShell>
        <TabEmptyState
          icon={Lock}
          eyebrow="Premium feature"
          title="Unlock “Can I Do Both?” with Premium"
          body="Torn between two trips? Premium works out the combined monthly and weekly savings it would take to fund both on time."
          ctaLabel="Upgrade to Premium"
          onCta={() => openUpgrade("save_limit")}
        />
      </AppShell>
    );
  }

  return <CanIDoBothContent />;
}

/* ================================================================== */
/* Flow                                                                */
/* ================================================================== */

function CanIDoBothContent() {
  const [, setLocation] = useLocation();

  const ids = useMemo(() => {
    if (typeof window === "undefined") return { a: null, b: null };
    const params = new URLSearchParams(window.location.search);
    return { a: params.get("a"), b: params.get("b") };
  }, []);

  const selectedIds = useMemo(
    () => [ids.a, ids.b].filter((x): x is string => !!x),
    [ids],
  );

  // Two distinct trip ids are required; a duplicate (e.g. a tampered URL) is
  // treated as invalid input rather than silently comparing a trip to itself.
  const duplicateIds = !!ids.a && ids.a === ids.b;

  const tripsQuery = useQuery({
    queryKey: ["saved-trips"],
    queryFn: listSavedTrips,
  });

  const trips: LoadedTrip[] = useMemo(() => {
    const records = tripsQuery.data?.trips ?? [];
    return selectedIds
      .map((id) => {
        const r = records.find((rec) => rec.id === id);
        if (!r) return null;
        const data = deserialize(r.data);
        if (!data) return null;
        return { id: r.id, title: r.title || data.destination, data };
      })
      .filter((t): t is LoadedTrip => t !== null);
  }, [tripsQuery.data, selectedIds]);

  const savingsResults = useQueries({
    queries: selectedIds.map((id) => ({
      queryKey: ["trip-savings", id],
      queryFn: () => fetchTripSavings(id),
      enabled: selectedIds.length === 2,
    })),
  });

  const savingsSettled =
    selectedIds.length === 2 &&
    savingsResults.length === 2 &&
    savingsResults.every((r) => r.isSuccess || r.isError);

  const savingsSignature = useMemo(
    () =>
      selectedIds
        .map((id, i) => {
          const d = savingsResults[i]?.data as SavingsState | undefined;
          return `${id}:${d?.currentAmount ?? ""}:${savingsResults[i]?.status ?? ""}`;
        })
        .join("|"),
    [selectedIds, savingsResults],
  );

  const metrics: TripMetrics[] | null = useMemo(() => {
    if (duplicateIds) return null;
    if (selectedIds.length !== 2) return null;
    if (!savingsSettled) return null;
    // Map by position so each trip is paired with its own savings result.
    const built = selectedIds.map((id, i) => {
      const t = trips.find((tt) => tt.id === id);
      if (!t) return null;
      return computeTripMetrics({
        id: t.id,
        title: t.title,
        data: t.data,
        savings: (savingsResults[i]?.data as SavingsState | undefined) ?? null,
      });
    });
    if (built.some((m) => m === null)) return null;
    return built as TripMetrics[];
    // savingsResults identity changes each render; recompute on settled state +
    // the resolved-balance signature instead of the unstable array reference.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trips, savingsSettled, savingsSignature, selectedIds, duplicateIds]);

  const result: CanDoBothResult | null = useMemo(() => {
    if (!metrics || metrics.length !== 2) return null;
    return computeCanDoBoth(metrics[0], metrics[1]);
  }, [metrics]);

  // Loading dwell, mirroring the Compare flow so the analysis feels deliberate.
  const [step, setStep] = useState<"loading" | "results">("loading");
  const [minElapsed, setMinElapsed] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setMinElapsed(true), MIN_LOADING_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (step === "loading" && minElapsed && result) setStep("results");
  }, [step, minElapsed, result]);

  const dataMissing =
    tripsQuery.isError ||
    duplicateIds ||
    (!tripsQuery.isLoading && selectedIds.length === 2 && trips.length !== 2) ||
    selectedIds.length !== 2;

  // If the trips can't be resolved after the dwell, don't strand the user.
  const showMissing = dataMissing && (minElapsed || tripsQuery.isError);

  // Pick the more urgent trip (nearest departure that still needs funding) as
  // the one to make "active" when the user heads to Save / Plan.
  function urgentTrip(): LoadedTrip | null {
    if (!metrics || trips.length !== 2) return trips[0] ?? null;
    const unfunded = metrics
      .filter((m) => m.leftToSave > 0)
      .sort((x, y) => x.daysUntil - y.daysUntil);
    const targetId = (unfunded[0] ?? metrics[0]).id;
    return trips.find((t) => t.id === targetId) ?? trips[0] ?? null;
  }

  function goSave() {
    const t = urgentTrip();
    if (t) saveLocalDraft(t.data, t.id);
    setLocation("/save");
  }

  function goPlan() {
    const t = urgentTrip();
    if (t) saveLocalDraft(t.data, t.id);
    setLocation("/plan");
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl px-4 pb-16 pt-5 sm:pt-7">
        <AnimatePresence mode="wait">
          {showMissing ? (
            <motion.div
              key="missing"
              variants={screenVariants}
              initial="initial"
              animate="animate"
              exit="exit"
            >
              <TabEmptyState
                icon={BarChart3}
                eyebrow="Compare"
                title="Pick two trips to analyze"
                body="We couldn't find both trips to analyze. Head back to Trip Comparison and choose two saved trips."
                ctaLabel="Go to Trip Comparison"
                onCta={() => setLocation("/compare")}
              />
            </motion.div>
          ) : step === "loading" || !result ? (
            <LoadingScreen
              key="loading"
              onBack={() => setLocation("/compare")}
            />
          ) : (
            <ResultsScreen
              key="results"
              result={result}
              onBack={() => setLocation("/compare")}
              onStartSaving={goSave}
              onViewBreakdown={goPlan}
            />
          )}
        </AnimatePresence>
      </div>
    </AppShell>
  );
}

/* ================================================================== */
/* Loading screen                                                      */
/* ================================================================== */

const LOADING_STEPS = [
  { label: "Comparing total costs", icon: Calculator },
  { label: "Checking savings timelines", icon: CalendarDays },
  { label: "Calculating affordability", icon: PieChart },
  { label: "Measuring financial pressure", icon: Activity },
  { label: "Reviewing your preferences", icon: Star },
  { label: "Finding the smarter outcome", icon: Sparkles },
];

function LoadingScreen({ onBack }: { onBack: () => void }) {
  const steps = LOADING_STEPS;
  const [done, setDone] = useState(0);

  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const frac = Math.min(1, (now - start) / MIN_LOADING_MS);
      setDone(Math.min(steps.length, Math.floor(frac * steps.length)));
      if (frac < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [steps.length]);

  return (
    <motion.div
      variants={screenVariants}
      initial="initial"
      animate="animate"
      exit="exit"
    >
      {/* Header */}
      <div className="mb-5 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="font-serif text-xl font-bold text-foreground">
          Can I Do Both?
        </h1>
        <PremiumBadge />
      </div>

      <div className="mt-2 text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
          <PiggyBank className="h-8 w-8" />
        </span>
        <h2 className="mt-4 font-serif text-3xl font-bold tracking-tight text-foreground">
          Analyzing both trips...
        </h2>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted-foreground">
          We're crunching the numbers and evaluating what matters most to you.
        </p>
      </div>

      {/* Checklist */}
      <div className="relative mx-auto mt-7 w-full max-w-md">
        <span
          aria-hidden
          className="absolute bottom-7 left-[35px] top-7 border-l-2 border-dashed border-primary/25"
        />
        <ul className="relative space-y-2.5">
          {steps.map((s, i) => {
            const complete = i < done;
            const active = i === done;
            const Icon = s.icon;
            return (
              <li
                key={s.label}
                className="flex items-center gap-3 rounded-2xl border border-border/70 bg-card px-3 py-3 shadow-sm"
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
                    complete
                      ? "bg-primary text-primary-foreground"
                      : active
                        ? "bg-primary/15 text-primary"
                        : "bg-muted text-muted-foreground"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span
                  className={`flex-1 text-sm font-semibold ${
                    complete || active
                      ? "text-foreground"
                      : "text-muted-foreground"
                  }`}
                >
                  {s.label}
                </span>
                <span className="flex h-6 w-6 shrink-0 items-center justify-center">
                  {complete ? (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                  ) : active ? (
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
                  ) : (
                    <span className="h-5 w-5 rounded-full border-2 border-border" />
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <p className="mt-6 flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Lock className="h-3.5 w-3.5" /> Premium feature
      </p>
    </motion.div>
  );
}

/* ================================================================== */
/* Results screen                                                      */
/* ================================================================== */

const DIFFICULTY_COLOR: Record<string, string> = {
  Easy: "text-secondary",
  Moderate: "text-amber-600",
  Aggressive: "text-primary",
};

function ResultsScreen({
  result,
  onBack,
  onStartSaving,
  onViewBreakdown,
}: {
  result: CanDoBothResult;
  onBack: () => void;
  onStartSaving: () => void;
  onViewBreakdown: () => void;
}) {
  const [showGroup, setShowGroup] = useState(false);
  const [t1, t2] = result.trips;

  return (
    <motion.div
      variants={screenVariants}
      initial="initial"
      animate="animate"
      exit="exit"
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="font-serif text-xl font-bold text-foreground">
          Can I Do Both?
        </h1>
        <PremiumBadge />
      </div>

      <p className="mb-4 px-1 text-sm text-muted-foreground">
        {result.allFunded
          ? "You're all set — both trips are already funded."
          : "Yes! Here's what it takes to fund both trips on time."}
      </p>

      {/* Your Savings Target */}
      <section
        className="rounded-3xl border border-border bg-card p-5 shadow-sm"
        data-testid="savings-target-card"
      >
        <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-secondary">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary/15 text-secondary">
            <PiggyBank className="h-4 w-4" />
          </span>
          Your Savings Target
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <p className="font-serif text-3xl font-bold tabular-nums text-secondary">
              {fmt(result.combinedMonthly)}
              <span className="text-base font-semibold text-muted-foreground">
                {" "}
                / month
              </span>
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              To fund both trips
            </p>
          </div>
          <div className="border-l border-border pl-3">
            <p className="font-serif text-3xl font-bold tabular-nums text-secondary">
              {fmt(result.combinedWeekly)}
              <span className="text-base font-semibold text-muted-foreground">
                {" "}
                / week
              </span>
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              To fund both trips
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-3 border-t border-border pt-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
            <BarChart3 className="h-4 w-4" />
          </span>
          <div className="flex-1">
            <p className="text-xs text-muted-foreground">Savings Difficulty</p>
            <p
              className={`font-serif text-base font-bold ${
                DIFFICULTY_COLOR[result.difficulty] ?? "text-foreground"
              }`}
              data-testid="difficulty-label"
            >
              {result.difficulty}
            </p>
          </div>
          <p className="max-w-[55%] text-right text-xs leading-relaxed text-muted-foreground">
            {result.difficultyBlurb}
          </p>
        </div>
      </section>

      {/* Monthly Breakdown (Your Share) */}
      <section className="mt-6">
        <h3 className="mb-2.5 flex items-center gap-1.5 px-1 font-serif text-lg font-bold text-foreground">
          <Sparkles className="h-4 w-4 text-primary" /> Monthly Breakdown
          <span className="text-sm font-medium text-muted-foreground">
            (Your Share)
          </span>
        </h3>
        <div className="grid grid-cols-3 gap-2.5">
          <BreakdownCard
            label={shortPlace(t1.destination)}
            amount={t1.monthlySavings}
          />
          <BreakdownCard
            label={shortPlace(t2.destination)}
            amount={t2.monthlySavings}
          />
          <BreakdownCard
            label="Combined Total"
            amount={result.combinedMonthly}
            highlight
          />
        </div>
      </section>

      {/* Insight */}
      <section className="mt-6 rounded-3xl border border-secondary/30 bg-secondary/5 p-4">
        <div className="flex gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary/15 text-secondary">
            <Lightbulb className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-secondary">Insight</p>
            <p className="mt-0.5 text-sm leading-relaxed text-foreground">
              {result.insight}
            </p>
          </div>
        </div>
      </section>

      {/* Actions */}
      <div className="mt-6 space-y-2.5">
        <Button
          type="button"
          size="lg"
          onClick={onStartSaving}
          data-testid="button-start-saving-both"
          className="w-full gap-2 rounded-2xl"
        >
          <PiggyBank className="h-4 w-4" /> Start Saving for Both Trips
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={onViewBreakdown}
          data-testid="button-view-breakdown-both"
          className="w-full gap-2 rounded-2xl"
        >
          <FileText className="h-4 w-4" /> View Full Breakdown
        </Button>
      </div>

      {/* Group totals (expandable) */}
      <div className="mt-5 text-center">
        <button
          type="button"
          onClick={() => setShowGroup((v) => !v)}
          data-testid="button-toggle-group-totals"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary"
        >
          {showGroup ? "Hide Group Totals" : "Show Group Totals"}
          <ChevronDown
            className={`h-4 w-4 transition-transform ${
              showGroup ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {showGroup && (
          <motion.section
            key="group-totals"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="mt-3 rounded-3xl border border-border bg-card p-4 shadow-sm">
              <p className="text-xs text-muted-foreground">
                Full group cost across both trips (everyone's share combined).
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-muted/40 px-3 py-3 text-center">
                  <p className="font-serif text-2xl font-bold tabular-nums text-foreground">
                    {fmt(result.combinedGroupMonthly)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    per month
                  </p>
                </div>
                <div className="rounded-2xl bg-muted/40 px-3 py-3 text-center">
                  <p className="font-serif text-2xl font-bold tabular-nums text-foreground">
                    {fmt(result.combinedGroupWeekly)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    per week
                  </p>
                </div>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <p className="mt-5 flex items-center justify-center gap-1.5 px-4 text-center text-xs text-muted-foreground">
        <Lock className="h-3.5 w-3.5 shrink-0" />
        All amounts are based on your current trip data and estimated timelines.
      </p>
    </motion.div>
  );
}

function BreakdownCard({
  label,
  amount,
  highlight,
}: {
  label: string;
  amount: number;
  highlight?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center rounded-2xl border p-3 text-center shadow-sm ${
        highlight
          ? "border-secondary/40 bg-secondary/5"
          : "border-border bg-card"
      }`}
    >
      <span
        className={`flex h-8 w-8 items-center justify-center rounded-full ${
          highlight
            ? "bg-secondary/15 text-secondary"
            : "bg-primary/10 text-primary"
        }`}
      >
        <MapPin className="h-4 w-4" />
      </span>
      <p className="mt-2 text-xs font-bold leading-tight text-foreground">
        {label}
      </p>
      <p className="mt-1.5 text-sm font-bold tabular-nums text-secondary">
        {fmt(amount)}
        <span className="text-[11px] font-medium text-muted-foreground">
          {" "}
          /mo
        </span>
      </p>
    </div>
  );
}
