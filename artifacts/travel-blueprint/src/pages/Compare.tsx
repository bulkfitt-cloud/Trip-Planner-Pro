import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useQueries, useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  addDays,
  differenceInCalendarDays,
  format,
} from "date-fns";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Calculator,
  CalendarDays,
  Check,
  Clock,
  Crown,
  Globe,
  Info,
  Lock,
  Loader2,
  Luggage,
  MapPin,
  PieChart,
  Scale,
  Search,
  Signpost,
  Sparkles,
  Star,
  Trophy,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TabEmptyState } from "@/components/TabEmptyState";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useUpgradeModal } from "@/lib/upgradeModal";
import { listSavedTrips, fetchTripSavings, type SavingsState } from "@/lib/api";
import { tripFormSchema, type TripFormData } from "@/lib/schema";
import { calculateTripFinances } from "@/lib/calculations";
import {
  computeTripMetrics,
  computeComparison,
  DEFAULT_COMPARE_ANSWERS,
  type CompareAnswers,
  type ComparePriority,
  type CompareAggressiveness,
  type CompareTiming,
  type CompareLeftover,
  type ComparisonResult,
} from "@/lib/tripComparison";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(n)));

function toTitleCase(str: string): string {
  return str.replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

function deserialize(raw: Record<string, unknown>): TripFormData | null {
  try {
    return tripFormSchema.parse({
      ...raw,
      startDate: new Date(raw.startDate as string),
    });
  } catch {
    return null;
  }
}

type CompareTrip = {
  id: string;
  title: string;
  data: TripFormData;
};

/* ================================================================== */
/* Premium gate                                                        */
/* ================================================================== */

/**
 * COMPARE — premium-only Trip Comparison. Resolves auth + entitlements before
 * mounting any comparison content, so free / signed-out users (including direct
 * navigation to `/compare`) get a lock prompt instead of the tool.
 */
export default function Compare() {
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
          title="Sign in to compare your trips"
          body="Trip Comparison is a Premium feature. Sign in to see which of your saved trips is the smarter financial choice."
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
          title="Unlock Trip Comparison with Premium"
          body="Stuck between two trips? Premium compares your saved trips on cost, savings pace, and timing — then recommends the smarter financial pick."
          ctaLabel="Upgrade to Premium"
          onCta={() => openUpgrade("save_limit")}
        />
      </AppShell>
    );
  }

  return <CompareContent />;
}

/* ================================================================== */
/* Flow                                                                */
/* ================================================================== */

type Step = "select" | "survey" | "loading" | "results";

const MIN_LOADING_MS = 3000;

function CompareContent() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const tripsQuery = useQuery({
    queryKey: ["saved-trips"],
    queryFn: listSavedTrips,
  });

  const trips: CompareTrip[] = useMemo(() => {
    const records = tripsQuery.data?.trips ?? [];
    return records
      .map((r) => {
        const data = deserialize(r.data);
        if (!data) return null;
        return {
          id: r.id,
          title: r.title || data.destination,
          data,
        } as CompareTrip;
      })
      .filter((t): t is CompareTrip => t !== null);
  }, [tripsQuery.data]);

  const [step, setStep] = useState<Step>("select");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [answers, setAnswers] = useState<CompareAnswers>(DEFAULT_COMPARE_ANSWERS);
  const [minElapsed, setMinElapsed] = useState(false);

  // Pre-select a trip when arriving from the Plan tab (`/compare?trip=<id>`).
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (trips.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const preId = params.get("trip");
    if (preId && trips.some((t) => t.id === preId)) {
      setSelectedIds((prev) => (prev.length === 0 ? [preId] : prev));
    }
    // Run only after trips first resolve.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trips.length]);

  const selectedTrips = useMemo(
    () =>
      selectedIds
        .map((id) => trips.find((t) => t.id === id))
        .filter((t): t is CompareTrip => !!t),
    [selectedIds, trips],
  );

  // Savings balances for the two chosen trips (fetched once two are selected).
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

  // Stable signature of the resolved savings balances so the recommendation
  // recomputes when balances update (e.g. cached data refetches after the
  // comparison first settles) — `savingsResults` identity changes every render
  // and can't be a memo dep directly.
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

  const result: ComparisonResult | null = useMemo(() => {
    if (selectedTrips.length !== 2) return null;
    if (!savingsSettled) return null;
    const metrics = selectedTrips.map((t, i) =>
      computeTripMetrics({
        id: t.id,
        title: t.title,
        data: t.data,
        savings: (savingsResults[i]?.data as SavingsState | undefined) ?? null,
      }),
    );
    return computeComparison(metrics, answers);
    // savingsResults identity changes each render; recompute on settled state +
    // the resolved-balance signature instead of the unstable array reference.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTrips, answers, savingsSettled, savingsSignature]);

  // Loading screen: guarantee a minimum branded dwell time, then advance once
  // the savings data has settled and the recommendation is computed.
  useEffect(() => {
    if (step !== "loading") return;
    setMinElapsed(false);
    const t = setTimeout(() => setMinElapsed(true), MIN_LOADING_MS);
    return () => clearTimeout(t);
  }, [step]);

  useEffect(() => {
    if (step === "loading" && minElapsed && result) {
      setStep("results");
    }
  }, [step, minElapsed, result]);

  // Safety net: if the minimum dwell has elapsed but we can't produce a result
  // because a selected trip is no longer available (e.g. the saved-trip list
  // changed mid-flow), don't strand the user on the spinner — send them back to
  // selection with a note instead of deadlocking.
  useEffect(() => {
    if (
      step === "loading" &&
      minElapsed &&
      !result &&
      selectedTrips.length !== 2
    ) {
      setStep("select");
      setSelectedIds((prev) => prev.filter((id) => trips.some((t) => t.id === id)));
      toast({
        title: "Pick two trips to compare",
        description: "One of the trips you chose is no longer available.",
      });
    }
  }, [step, minElapsed, result, selectedTrips.length, trips, toast]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id]; // keep most-recent two
      return [...prev, id];
    });
  }

  function restart() {
    setStep("select");
    setSelectedIds([]);
    setAnswers(DEFAULT_COMPARE_ANSWERS);
  }

  const loading = tripsQuery.isLoading;

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl px-4 pb-16 pt-5 sm:pt-7">
        {loading ? (
          <div className="flex min-h-[60dvh] items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : trips.length < 2 ? (
          <NotEnoughTrips count={trips.length} onCalculate={() => setLocation("/calculate")} />
        ) : (
          <AnimatePresence mode="wait">
            {step === "select" && (
              <SelectScreen
                key="select"
                trips={trips}
                selectedIds={selectedIds}
                onToggle={toggleSelect}
                onNext={() => setStep("survey")}
              />
            )}
            {step === "survey" && (
              <SurveyScreen
                key="survey"
                answers={answers}
                onChange={setAnswers}
                onBack={() => setStep("select")}
                onAnalyze={() => setStep("loading")}
              />
            )}
            {step === "loading" && (
              <LoadingScreen key="loading" onBack={() => setStep("survey")} />
            )}
            {step === "results" && result && (
              <ResultsScreen
                key="results"
                result={result}
                onRestart={restart}
                onHome={() => setLocation("/")}
              />
            )}
          </AnimatePresence>
        )}
      </div>
    </AppShell>
  );
}

/* ================================================================== */
/* Empty state                                                         */
/* ================================================================== */

function NotEnoughTrips({
  count,
  onCalculate,
}: {
  count: number;
  onCalculate: () => void;
}) {
  return (
    <TabEmptyState
      icon={Scale}
      eyebrow="Trip Comparison"
      title="Save two trips to compare"
      body={
        count === 0
          ? "You haven't saved any trips yet. Plan and save at least two trips, then come back to compare them side by side."
          : "You've saved one trip so far. Save one more to unlock a head-to-head comparison."
      }
      ctaLabel="Plan a trip"
      onCta={onCalculate}
    />
  );
}

/* ================================================================== */
/* Screen 1 — Select trips                                             */
/* ================================================================== */

const screenVariants = {
  initial: { opacity: 0, y: 14 },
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

function SelectScreen({
  trips,
  selectedIds,
  onToggle,
  onNext,
}: {
  trips: CompareTrip[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  onNext: () => void;
}) {
  const ready = selectedIds.length === 2;
  return (
    <motion.div
      variants={screenVariants}
      initial="initial"
      animate="animate"
      exit="exit"
    >
      <header className="mb-4">
        <div className="mb-2 flex items-center gap-2">
          <Scale className="h-4 w-4 text-primary" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Trip Comparison
          </p>
          <PremiumBadge />
        </div>
        <h1 className="font-serif text-3xl font-bold tracking-tight text-foreground">
          Pick two trips to compare
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Select exactly two saved trips and we'll find the smarter financial choice for you.
        </p>
      </header>

      <div className="mb-4 flex items-start gap-3 rounded-2xl border border-secondary/30 bg-secondary/5 p-4">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary/15 text-secondary">
          <Info className="h-4 w-4" />
        </span>
        <div>
          <p className="text-sm font-semibold text-foreground">How it works</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            We blend each trip's real numbers — cost, your share, savings pace, and timing —
            with a quick preference survey. The result is a personalized recommendation, not
            just whichever is cheapest.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {trips.map((t) => {
          const selected = selectedIds.includes(t.id);
          const stats = calculateTripFinances(t.data);
          const share =
            t.data.travelers > 1 ? stats.totalCost / t.data.travelers : stats.totalCost;
          const tripEnd = addDays(t.data.startDate, Math.max(0, t.data.tripLength - 1));
          const dateRange = `${format(t.data.startDate, "MMM d")} – ${format(tripEnd, "MMM d, yyyy")}`;
          const daysToGo = Math.max(
            0,
            differenceInCalendarDays(t.data.startDate, new Date()),
          );
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onToggle(t.id)}
              data-testid={`button-select-trip-${t.id}`}
              aria-pressed={selected}
              className={`group relative block w-full rounded-3xl border-2 bg-card p-4 text-left shadow-sm transition-all active:scale-[0.99] ${
                selected
                  ? "border-primary ring-2 ring-primary/15"
                  : "border-border hover:border-primary/40"
              }`}
            >
              <span
                className={`absolute right-4 top-4 flex h-7 w-7 items-center justify-center rounded-full border-2 transition-colors ${
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-transparent text-transparent"
                }`}
              >
                <Check className="h-4 w-4" />
              </span>
              <h3 className="pr-10 font-serif text-xl font-bold text-foreground">
                {toTitleCase(t.data.destination)}
              </h3>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5" /> {dateRange}
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" /> {t.data.tripLength} days
                </span>
                <span className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" /> {t.data.travelers} traveler
                  {t.data.travelers > 1 ? "s" : ""}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <MiniStat label="Total cost" value={fmt(stats.totalCost)} />
                <MiniStat label="Your share" value={fmt(share)} accent />
                <MiniStat label="To go" value={`${daysToGo}d`} />
              </div>
            </button>
          );
        })}
      </div>

      <div className="sticky bottom-4 mt-5">
        <Button
          type="button"
          size="lg"
          disabled={!ready}
          onClick={onNext}
          data-testid="button-compare-trips"
          className="w-full gap-2 rounded-2xl text-base shadow-lg"
        >
          {ready
            ? "Compare These Trips"
            : `Select ${2 - selectedIds.length} more trip${2 - selectedIds.length === 1 ? "" : "s"}`}
          {ready && <ArrowRight className="h-4 w-4" />}
        </Button>
      </div>
    </motion.div>
  );
}

function MiniStat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-xl bg-muted/60 px-2.5 py-2">
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p
        className={`mt-0.5 text-sm font-bold tabular-nums ${accent ? "text-secondary" : "text-foreground"}`}
      >
        {value}
      </p>
    </div>
  );
}

/* ================================================================== */
/* Screen 2 — Preference survey                                        */
/* ================================================================== */

type QuestionDef<T extends string> = {
  key: keyof CompareAnswers;
  title: string;
  options: { value: T; label: string; desc: string }[];
};

const PRIORITY_Q: QuestionDef<ComparePriority> = {
  key: "priority",
  title: "What matters most when choosing between these trips?",
  options: [
    { value: "lowest_cost", label: "Lowest overall cost", desc: "Spend the least money, total." },
    { value: "easiest_to_save", label: "Easiest to save for", desc: "Gentle monthly savings pace." },
    { value: "best_value", label: "Best overall value", desc: "A balance of cost, time, and comfort." },
    { value: "lowest_stress", label: "Lowest financial stress", desc: "Most comfortable on my budget." },
  ],
};

const AGGRO_Q: QuestionDef<CompareAggressiveness> = {
  key: "aggressiveness",
  title: "How comfortable are you saving aggressively each month?",
  options: [
    { value: "not", label: "Not comfortable", desc: "Keep monthly savings light." },
    { value: "somewhat", label: "Somewhat", desc: "A moderate pace is fine." },
    { value: "very", label: "Very comfortable", desc: "I can set aside a lot each month." },
  ],
};

const TIMING_Q: QuestionDef<CompareTiming> = {
  key: "timing",
  title: "Would you rather travel sooner or have more time to save?",
  options: [
    { value: "sooner", label: "Travel sooner", desc: "I want to go as soon as I can." },
    { value: "more_time", label: "More time to save", desc: "A longer runway feels safer." },
    { value: "no_preference", label: "No preference", desc: "Timing isn't a big factor." },
  ],
};

const LEFTOVER_Q: QuestionDef<CompareLeftover> = {
  key: "leftover",
  title: "How important is having money left over after the trip is funded?",
  options: [
    { value: "very", label: "Very important", desc: "I want a comfortable cushion." },
    { value: "somewhat", label: "Somewhat", desc: "Nice to have, not essential." },
    { value: "not", label: "Not important", desc: "I'm focused on the trip itself." },
  ],
};

function SurveyScreen({
  answers,
  onChange,
  onBack,
  onAnalyze,
}: {
  answers: CompareAnswers;
  onChange: (a: CompareAnswers) => void;
  onBack: () => void;
  onAnalyze: () => void;
}) {
  return (
    <motion.div
      variants={screenVariants}
      initial="initial"
      animate="animate"
      exit="exit"
    >
      <header className="mb-5">
        <button
          type="button"
          onClick={onBack}
          className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to trips
        </button>
        <div className="mb-2 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Step 2 of 3 · Preferences
          </p>
        </div>
        <h1 className="font-serif text-3xl font-bold tracking-tight text-foreground">
          A few quick preferences
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your answers shape the recommendation so it fits how you actually like to travel and save.
        </p>
      </header>

      <div className="space-y-6">
        <SurveyQuestion
          q={PRIORITY_Q}
          value={answers.priority}
          onSelect={(v) => onChange({ ...answers, priority: v })}
        />
        <SurveyQuestion
          q={AGGRO_Q}
          value={answers.aggressiveness}
          onSelect={(v) => onChange({ ...answers, aggressiveness: v })}
        />
        <SurveyQuestion
          q={TIMING_Q}
          value={answers.timing}
          onSelect={(v) => onChange({ ...answers, timing: v })}
        />
        <SurveyQuestion
          q={LEFTOVER_Q}
          value={answers.leftover}
          onSelect={(v) => onChange({ ...answers, leftover: v })}
        />
      </div>

      <div className="sticky bottom-4 mt-6">
        <Button
          type="button"
          size="lg"
          onClick={onAnalyze}
          data-testid="button-analyze-trips"
          className="w-full gap-2 rounded-2xl text-base shadow-lg"
        >
          Analyze My Trips <Sparkles className="h-4 w-4" />
        </Button>
      </div>
    </motion.div>
  );
}

function SurveyQuestion<T extends string>({
  q,
  value,
  onSelect,
}: {
  q: QuestionDef<T>;
  value: T;
  onSelect: (v: T) => void;
}) {
  return (
    <div>
      <h3 className="mb-2.5 px-1 text-base font-semibold text-foreground">{q.title}</h3>
      <div className="space-y-2">
        {q.options.map((opt) => {
          const selected = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSelect(opt.value)}
              data-testid={`option-${String(q.key)}-${opt.value}`}
              aria-pressed={selected}
              className={`flex w-full items-center gap-3 rounded-2xl border-2 bg-card p-3.5 text-left transition-all active:scale-[0.99] ${
                selected
                  ? "border-primary ring-2 ring-primary/15"
                  : "border-border hover:border-primary/40"
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border text-transparent"
                }`}
              >
                <Check className="h-3 w-3" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">
                  {opt.label}
                </span>
                <span className="block text-xs text-muted-foreground">{opt.desc}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ================================================================== */
/* Screen 3 — Loading                                                  */
/* ================================================================== */

const LOADING_STEPS: { label: string; icon: typeof Calculator }[] = [
  { label: "Comparing total costs", icon: Calculator },
  { label: "Checking savings timelines", icon: CalendarDays },
  { label: "Calculating affordability", icon: PieChart },
  { label: "Measuring financial pressure", icon: Activity },
  { label: "Reviewing your preferences", icon: Star },
  { label: "Finding the smarter trip", icon: Trophy },
];

function LoadingIllustration() {
  return (
    <div className="relative mx-auto mb-5 h-28 w-full max-w-[280px]" aria-hidden>
      {/* soft cloud backdrop */}
      <div className="absolute left-1/2 top-1/2 h-24 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/5 blur-xl" />

      {/* location pin + sparkle accents */}
      <MapPin className="absolute right-9 top-0 h-6 w-6 fill-primary/20 text-primary" />
      <Sparkles className="absolute right-1 top-9 h-4 w-4 text-secondary" />

      {/* signpost (left) */}
      <span className="absolute left-1 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-2xl bg-card shadow-sm">
        <Signpost className="h-6 w-6 text-muted-foreground" />
      </span>

      {/* globe under a magnifier (center) */}
      <span className="absolute left-1/2 top-1/2 flex h-[88px] w-[88px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-secondary/10 ring-4 ring-secondary/15">
        <Globe className="h-11 w-11 text-secondary" />
        <motion.span
          className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full bg-card shadow-md"
          animate={{ rotate: [0, -8, 0, 8, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
        >
          <Search className="h-4 w-4 text-primary" />
        </motion.span>
      </span>

      {/* luggage + chart (right) */}
      <span className="absolute bottom-1 right-1 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 shadow-sm">
        <Luggage className="h-6 w-6 text-primary" />
      </span>
      <span className="absolute bottom-0 right-9 flex h-8 w-8 items-center justify-center rounded-full bg-card shadow-md">
        <BarChart3 className="h-4 w-4 text-primary" />
      </span>
    </div>
  );
}

function LoadingScreen({ onBack }: { onBack: () => void }) {
  const steps = LOADING_STEPS;
  const [done, setDone] = useState(0);
  const [progress, setProgress] = useState(0);

  // Drive the checklist + progress bar from a single elapsed-time clock so they
  // stay in lockstep and finish right as the screen auto-advances.
  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const frac = Math.min(1, (now - start) / MIN_LOADING_MS);
      setProgress(Math.round(frac * 100));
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
        <h1 className="font-serif text-xl font-bold text-foreground">Compare Trips</h1>
        <PremiumBadge />
      </div>

      <LoadingIllustration />

      <div className="text-center">
        <h2 className="font-serif text-3xl font-bold tracking-tight text-foreground">
          Analyzing your trips...
        </h2>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted-foreground">
          We're crunching the numbers and evaluating what matters most to you.
        </p>
      </div>

      {/* Checklist */}
      <div className="relative mx-auto mt-7 w-full max-w-md">
        {/* dotted connector running behind the icon badges */}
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
                    complete || active ? "text-foreground" : "text-muted-foreground"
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

      {/* Progress bar */}
      <div className="mx-auto mt-6 flex w-full max-w-md items-center gap-3">
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-150 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
        <span className="w-10 text-right text-sm font-bold tabular-nums text-primary">
          {progress}%
        </span>
      </div>

      <p className="mt-5 flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Lock className="h-3.5 w-3.5" /> Premium feature
      </p>
    </motion.div>
  );
}

/* ================================================================== */
/* Screen 4 — Results                                                  */
/* ================================================================== */

function ResultsScreen({
  result,
  onRestart,
  onHome,
}: {
  result: ComparisonResult;
  onRestart: () => void;
  onHome: () => void;
}) {
  const { recommended, runnerUp, badge, explanation, rows, ranked } = result;
  const labels = ranked.map((r) => toTitleCase(r.metrics.destination));

  return (
    <motion.div
      variants={screenVariants}
      initial="initial"
      animate="animate"
      exit="exit"
    >
      <header className="mb-4 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Your recommendation
        </p>
      </header>

      {/* Winner card */}
      <motion.section
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 22 }}
        className="overflow-hidden rounded-3xl border border-primary/30 bg-card shadow-md"
      >
        <div className="bg-gradient-to-br from-primary to-primary/80 p-5 text-primary-foreground">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em]">
              <Trophy className="h-3.5 w-3.5" /> {badge}
            </span>
            <ScoreRing score={recommended.fitScore} />
          </div>
          <h2 className="mt-3 font-serif text-3xl font-bold leading-tight">
            {toTitleCase(recommended.metrics.destination)}
          </h2>
          <p className="mt-1 text-sm text-primary-foreground/90">
            Recommended trip · Financial Fit Score {recommended.fitScore}/100
          </p>
        </div>
        <div className="p-5">
          <p className="text-sm leading-relaxed text-foreground">{explanation}</p>
        </div>
      </motion.section>

      {/* Ranking */}
      <section className="mt-5">
        <h3 className="mb-2 px-1 text-base font-semibold text-foreground">
          How they ranked
        </h3>
        <div className="space-y-2.5">
          {ranked.map((r, i) => (
            <div
              key={r.metrics.id}
              data-testid={`rank-card-${i}`}
              className={`flex items-center gap-3 rounded-2xl border bg-card p-3.5 shadow-sm ${
                i === 0 ? "border-primary/40" : "border-border"
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  i === 0
                    ? "bg-primary/15 text-primary"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">
                  {toTitleCase(r.metrics.destination)}
                </p>
                <p className="text-xs text-muted-foreground">
                  Your share {fmt(r.metrics.estimatedShare)} ·{" "}
                  {fmt(r.metrics.monthlySavingsNeeded)}/mo to save
                </p>
              </div>
              <div className="text-right">
                <p
                  className={`text-lg font-bold tabular-nums ${i === 0 ? "text-primary" : "text-foreground"}`}
                >
                  {r.fitScore}
                </p>
                <p className="text-[10px] text-muted-foreground">/ 100</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Side-by-side comparison */}
      <section className="mt-5">
        <h3 className="mb-2 px-1 text-base font-semibold text-foreground">
          Side-by-side comparison
        </h3>
        <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
          <div className="grid grid-cols-[1.2fr_1fr_1fr] gap-2 border-b border-border bg-muted/50 px-3 py-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Metric
            </span>
            {labels.map((name, i) => (
              <span
                key={i}
                className={`truncate text-right text-[11px] font-bold ${i === 0 ? "text-primary" : "text-foreground"}`}
              >
                {name}
              </span>
            ))}
          </div>
          {rows.map((row, ri) => (
            <div
              key={row.label}
              className={`grid grid-cols-[1.2fr_1fr_1fr] items-center gap-2 px-3 py-2.5 ${
                ri % 2 === 1 ? "bg-muted/20" : ""
              }`}
            >
              <span className="text-xs text-muted-foreground">{row.label}</span>
              {ranked.map((r, ci) => {
                const mIdx = result.order.indexOf(r.metrics.id);
                const isBest = row.bestIndex === mIdx;
                return (
                  <span
                    key={ci}
                    className={`text-right text-xs tabular-nums ${
                      isBest ? "font-bold text-secondary" : "font-medium text-foreground"
                    }`}
                  >
                    {row.values[mIdx]}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
        <p className="mt-2 px-1 text-[11px] text-muted-foreground">
          <span className="font-semibold text-secondary">Teal</span> marks the stronger
          value in each row.
        </p>
      </section>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={onRestart}
          data-testid="button-compare-again"
          className="gap-2 rounded-2xl"
        >
          <Scale className="h-4 w-4" /> Compare again
        </Button>
        <Button
          type="button"
          size="lg"
          onClick={onHome}
          className="gap-2 rounded-2xl"
        >
          Done <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </motion.div>
  );
}

function ScoreRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, score));
  return (
    <div
      className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full"
      style={{
        background: `conic-gradient(rgba(255,255,255,0.95) ${clamped * 3.6}deg, rgba(255,255,255,0.25) 0deg)`,
      }}
    >
      <div className="flex h-[52px] w-[52px] flex-col items-center justify-center rounded-full bg-primary text-center">
        <span className="text-lg font-bold leading-none text-primary-foreground tabular-nums">
          {clamped}
        </span>
        <span className="text-[9px] text-primary-foreground/80">/ 100</span>
      </div>
    </div>
  );
}
