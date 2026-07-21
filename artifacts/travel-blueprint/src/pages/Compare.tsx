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
  CircleDollarSign,
  Clock,
  Crown,
  DollarSign,
  FileText,
  Globe,
  Info,
  Lightbulb,
  Lock,
  Loader2,
  Luggage,
  MapPin,
  PieChart,
  PiggyBank,
  Scale,
  Search,
  Shield,
  Signpost,
  Sparkles,
  Star,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TabEmptyState } from "@/components/TabEmptyState";
import { DestinationImage } from "@/components/DestinationImage";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useUpgradeModal } from "@/lib/upgradeModal";
import { listSavedTrips, fetchTripSavings, type SavingsState } from "@/lib/api";
import { tripFormSchema, type TripFormData } from "@/lib/schema";
import { saveLocalDraft } from "@/lib/localDraft";
import { calculateTripFinances, sharingApplies, type RealityCheck } from "@/lib/calculations";
import {
  computeTripMetrics,
  computeComparison,
  type TripMetrics,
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
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.max(0, n));

function toTitleCase(str: string): string {
  return str.replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

const PRESSURE_LABEL: Record<RealityCheck, string> = {
  funded: "Fully funded",
  affordable: "Low",
  manageable: "Manageable",
  stretch: "Moderate",
  high_pressure: "High",
};

const PRESSURE_RANK: Record<RealityCheck, number> = {
  funded: 0,
  affordable: 1,
  manageable: 2,
  stretch: 3,
  high_pressure: 4,
};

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
          <NotEnoughTrips count={trips.length} onCalculate={() => setLocation("/calculate?new=1")} />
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
                onOpenTrip={(tripId, dest) => {
                  const t = selectedTrips.find((x) => x.id === tripId);
                  if (t) saveLocalDraft(t.data, t.id);
                  setLocation(dest === "save" ? "/save" : "/plan");
                }}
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
          const share = sharingApplies(t.data)
            ? stats.totalCost / t.data.travelers
            : stats.totalCost;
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
              className={`group relative block w-full overflow-hidden rounded-3xl border-2 bg-card text-left shadow-sm transition-all active:scale-[0.99] ${
                selected
                  ? "border-primary ring-2 ring-primary/15"
                  : "border-border hover:border-primary/40"
              }`}
            >
              <div className="relative h-28 w-full overflow-hidden sm:h-32">
                <DestinationImage
                  destination={t.data.destination}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/5" />
                <span
                  className={`absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full border-2 transition-colors ${
                    selected
                      ? "border-white bg-primary text-primary-foreground"
                      : "border-white/80 bg-black/20 text-transparent"
                  }`}
                >
                  <Check className="h-4 w-4" />
                </span>
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
                  <h3 className="font-serif text-xl font-bold text-white drop-shadow-sm">
                    {toTitleCase(t.data.destination)}
                  </h3>
                  <span className="shrink-0 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-foreground">
                    {daysToGo}d to go
                  </span>
                </div>
              </div>
              <div className="p-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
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
  onOpenTrip,
}: {
  result: ComparisonResult;
  onRestart: () => void;
  onOpenTrip: (tripId: string, dest: "save" | "plan") => void;
}) {
  const [, setLocation] = useLocation();
  const { recommended, runnerUp, badge, explanation, ranked } = result;
  const rec = recommended.metrics;
  const run = runnerUp.metrics;
  const recName = toTitleCase(rec.destination);
  const recShort = shortPlace(rec.destination);

  // Reason chips — recommended trip's advantages vs. the runner-up.
  const costDiff = run.totalCost - rec.totalCost;
  const monthlyDiff = run.monthlySavingsNeeded - rec.monthlySavingsNeeded;
  const daysDiff = rec.daysUntil - run.daysUntil;
  const pressureBetter = PRESSURE_RANK[rec.pressure] < PRESSURE_RANK[run.pressure];

  const chips: {
    icon: typeof DollarSign;
    title: string;
    value: string;
    positive: boolean;
  }[] = [
    {
      icon: DollarSign,
      title: costDiff > 0 ? "Lower total cost" : costDiff < 0 ? "Higher total cost" : "Same total cost",
      value: costDiff === 0 ? "Even" : `${fmt(Math.abs(costDiff))} ${costDiff > 0 ? "less" : "more"}`,
      positive: costDiff > 0,
    },
    {
      icon: CalendarDays,
      title: daysDiff > 0 ? "More time to save" : daysDiff < 0 ? "Travels sooner" : "Same timing",
      value:
        daysDiff > 0
          ? `${daysDiff} more days`
          : daysDiff < 0
            ? `${Math.abs(daysDiff)} days sooner`
            : "Same dates",
      positive: daysDiff > 0,
    },
    {
      icon: TrendingUp,
      title:
        monthlyDiff > 0
          ? "Lower monthly savings needed"
          : monthlyDiff < 0
            ? "Higher monthly savings needed"
            : "Same monthly savings",
      value: monthlyDiff === 0 ? "Even" : `${fmt(Math.abs(monthlyDiff))} ${monthlyDiff > 0 ? "less" : "more"}`,
      positive: monthlyDiff > 0,
    },
    {
      icon: Shield,
      title: pressureBetter
        ? "Lower financial pressure"
        : PRESSURE_RANK[rec.pressure] === PRESSURE_RANK[run.pressure]
          ? "Similar financial pressure"
          : "Higher financial pressure",
      value: `${PRESSURE_LABEL[rec.pressure]}${rec.pressureIsEstimate ? " (est.)" : ""}`,
      positive: pressureBetter,
    },
  ];

  // Bottom-line one-liner — recommended trip's top strengths in plain English.
  const advantages: string[] = [];
  if (daysDiff > 0) advantages.push("more time to save");
  if (monthlyDiff > 0) advantages.push("lower monthly savings");
  if (pressureBetter) advantages.push("less financial stress");
  if (costDiff > 0) advantages.push("a lower total cost");
  if (rec.estimatedShare < run.estimatedShare) advantages.push("a smaller share to cover");
  const topAdvantages = advantages.slice(0, 3);
  const bottomLine =
    topAdvantages.length > 0
      ? `${recName} gives you ${
          topAdvantages.length === 1
            ? topAdvantages[0]
            : `${topAdvantages.slice(0, -1).join(", ")} and ${topAdvantages[topAdvantages.length - 1]}`
        } — making it the smarter choice right now.`
      : `${recName} strikes the best balance of cost, savings pace, and timing for your numbers.`;

  // Key Comparison rows — columns follow ranked order (recommended first).
  type RowTone = "good" | "warn" | "plain";
  type RowDef = {
    label: string;
    icon: typeof DollarSign;
    value: (m: TripMetrics) => string;
    raw: (m: TripMetrics) => number;
    lowerBetter: boolean;
    tone: RowTone;
  };
  const rowDefs: RowDef[] = [
    {
      label: "Your estimated share",
      icon: Users,
      value: (m) => fmt(m.estimatedShare),
      raw: (m) => m.estimatedShare,
      lowerBetter: true,
      tone: "good",
    },
    {
      label: "Total trip cost",
      icon: Wallet,
      value: (m) => fmt(m.totalCost),
      raw: (m) => m.totalCost,
      lowerBetter: true,
      tone: "good",
    },
    {
      label: "Left to save",
      icon: PiggyBank,
      value: (m) => fmt(m.leftToSave),
      raw: (m) => m.leftToSave,
      lowerBetter: true,
      tone: "warn",
    },
    {
      label: "Already saved",
      icon: CircleDollarSign,
      value: (m) => fmt(m.saved),
      raw: (m) => m.saved,
      lowerBetter: false,
      tone: "plain",
    },
    {
      label: "Days until trip",
      icon: CalendarDays,
      value: (m) => `${m.daysUntil} days`,
      raw: (m) => m.daysUntil,
      lowerBetter: false,
      tone: "warn",
    },
    {
      label: "Monthly savings needed",
      icon: TrendingUp,
      value: (m) => `${fmt(m.monthlySavingsNeeded)}`,
      raw: (m) => m.monthlySavingsNeeded,
      lowerBetter: true,
      tone: "warn",
    },
    {
      label: "Daily spending budget",
      icon: DollarSign,
      value: (m) => `${fmt(m.dailyBudget)} / day`,
      raw: (m) => m.dailyBudget,
      lowerBetter: true,
      tone: "warn",
    },
  ];

  function bestIndexFor(raw: (m: TripMetrics) => number, lowerBetter: boolean): number | null {
    const vals = ranked.map((r) => raw(r.metrics));
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    if (min === max) return null;
    const target = lowerBetter ? min : max;
    return vals.findIndex((v) => v === target);
  }

  const pressurePill = (p: RealityCheck) => {
    if (PRESSURE_RANK[p] <= 2) return "bg-secondary/15 text-secondary";
    if (PRESSURE_RANK[p] === 3) return "bg-amber-100 text-amber-700";
    return "bg-primary/15 text-primary";
  };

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
          onClick={onRestart}
          aria-label="Back"
          className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="font-serif text-xl font-bold text-foreground">
          Comparison Results
        </h1>
        <PremiumBadge />
      </div>

      <p className="mb-3 flex items-center gap-1.5 px-1 text-sm font-semibold text-primary">
        <Sparkles className="h-4 w-4" /> Here's our recommendation
      </p>

      {/* Recommendation card */}
      <motion.section
        initial={{ scale: 0.97, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 22 }}
        className="overflow-hidden rounded-3xl border border-secondary/30 bg-card shadow-md"
        data-testid="recommendation-card"
      >
        <div className="relative h-40 w-full sm:h-48">
          <DestinationImage
            destination={recommended.metrics.destination}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/10" />
          <div className="absolute inset-x-0 bottom-0 p-4">
            <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-white">
              Recommended Trip
            </span>
            <h2 className="mt-1.5 font-serif text-2xl font-bold leading-tight text-white drop-shadow-sm sm:text-3xl">
              {recName}
            </h2>
          </div>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-secondary">
              <Star className="h-4 w-4 fill-current" /> {badge}
            </p>
            <div className="flex shrink-0 flex-col items-center text-center">
              <ScoreRing score={recommended.fitScore} />
              <span className="mt-1 max-w-[68px] text-[10px] leading-tight text-muted-foreground">
                Financial Fit Score
              </span>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-foreground">
            {explanation}
          </p>

          {/* Reason chips */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {chips.map((chip) => {
            const Icon = chip.icon;
            return (
              <div
                key={chip.title}
                className="flex flex-col items-center rounded-2xl border border-border bg-background/60 px-2 py-3 text-center"
              >
                <Icon
                  className={`h-4 w-4 ${chip.positive ? "text-secondary" : "text-muted-foreground"}`}
                />
                <span className="mt-1.5 text-[11px] font-medium leading-tight text-foreground">
                  {chip.title}
                </span>
                <span
                  className={`mt-0.5 text-[11px] font-bold tabular-nums ${
                    chip.positive ? "text-secondary" : "text-muted-foreground"
                  }`}
                >
                  {chip.value}
                </span>
              </div>
            );
          })}
          </div>
        </div>
      </motion.section>

      {/* Trip Ranking */}
      <section className="mt-6">
        <div className="mb-2.5 flex items-center justify-between px-1">
          <h3 className="flex items-center gap-1.5 font-serif text-lg font-bold text-foreground">
            <BarChart3 className="h-4 w-4 text-primary" /> Trip Ranking
          </h3>
          <span className="text-[11px] text-muted-foreground">
            Ranked by fit score
          </span>
        </div>
        <div
          className="grid gap-3"
          style={{
            gridTemplateColumns: `repeat(${ranked.length}, minmax(0, 1fr))`,
          }}
        >
          {ranked.map((r, i) => {
            const isTop = i === 0;
            const label = isTop
              ? badge
              : r.metrics.pressure === "high_pressure"
                ? "Higher pressure"
                : "Still a great option";
            return (
              <div
                key={r.metrics.id}
                data-testid={`rank-card-${i}`}
                className={`relative flex flex-col overflow-hidden rounded-2xl border bg-card text-center shadow-sm ${
                  isTop ? "border-secondary/40" : "border-border"
                }`}
              >
                <div className="relative h-20 w-full">
                  <DestinationImage
                    destination={r.metrics.destination}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 to-black/5" />
                  <span
                    className={`absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white shadow-sm ${
                      isTop ? "bg-secondary" : "bg-primary"
                    }`}
                  >
                    {i + 1}
                  </span>
                  {isTop && (
                    <Trophy className="absolute right-2 top-2 h-4 w-4 text-white drop-shadow" />
                  )}
                </div>
                <div className="flex flex-1 flex-col items-center p-3">
                  <p className="font-serif text-sm font-bold leading-tight text-foreground">
                    {toTitleCase(r.metrics.destination)}
                  </p>
                  <p className="mt-1.5">
                    <span
                      className={`text-xl font-bold tabular-nums ${isTop ? "text-secondary" : "text-primary"}`}
                    >
                      {r.fitScore}
                    </span>
                    <span className="text-xs text-muted-foreground">/100</span>
                  </p>
                  <span
                    className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold leading-tight ${
                      isTop ? "bg-secondary/15 text-secondary" : "bg-primary/10 text-primary"
                    }`}
                  >
                    {label}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Key Comparison */}
      <section className="mt-6">
        <div className="mb-2.5 flex items-center justify-between px-1">
          <h3 className="flex items-center gap-1.5 font-serif text-lg font-bold text-foreground">
            <Scale className="h-4 w-4 text-primary" /> Key Comparison
          </h3>
          <span className="text-[11px] text-muted-foreground">
            All amounts are your share
          </span>
        </div>
        <div className="overflow-x-auto rounded-3xl border border-border bg-card shadow-sm">
          <table className="w-full min-w-[420px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="px-3 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Metric
                </th>
                {ranked.map((r, i) => (
                  <th
                    key={r.metrics.id}
                    className={`px-3 py-3 text-right font-serif text-xs font-bold ${
                      i === 0 ? "bg-secondary/5 text-secondary" : "text-foreground"
                    }`}
                  >
                    {toTitleCase(r.metrics.destination)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rowDefs.map((def, ri) => {
                const best = bestIndexFor(def.raw, def.lowerBetter);
                const Icon = def.icon;
                return (
                  <tr
                    key={def.label}
                    className={ri % 2 === 1 ? "bg-muted/20" : ""}
                  >
                    <td className="px-3 py-2.5 text-left text-xs text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        {def.label}
                      </span>
                    </td>
                    {ranked.map((r, ci) => {
                      const isBest = best === ci;
                      const color = isBest
                        ? "text-secondary font-bold"
                        : def.tone === "warn"
                          ? "text-primary font-semibold"
                          : "text-foreground font-medium";
                      return (
                        <td
                          key={r.metrics.id}
                          className={`px-3 py-2.5 text-right text-xs tabular-nums ${color} ${
                            ci === 0 ? "bg-secondary/5" : ""
                          }`}
                        >
                          {def.value(r.metrics)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {/* Financial pressure row (pills) */}
              <tr className={rowDefs.length % 2 === 1 ? "bg-muted/20" : ""}>
                <td className="px-3 py-2.5 text-left text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Shield className="h-3.5 w-3.5 shrink-0" />
                    Financial pressure
                  </span>
                </td>
                {ranked.map((r, ci) => (
                  <td
                    key={r.metrics.id}
                    className={`px-3 py-2.5 text-right ${ci === 0 ? "bg-secondary/5" : ""}`}
                  >
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${pressurePill(r.metrics.pressure)}`}
                    >
                      {PRESSURE_LABEL[r.metrics.pressure]}
                      {r.metrics.pressureIsEstimate ? " (est.)" : ""}
                    </span>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Can I Do Both? */}
      <section className="mt-6 rounded-3xl border border-primary/30 bg-primary/5 p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
            <Sparkles className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-serif text-lg font-bold text-foreground">
              Can I Do Both?
            </h3>
            <p className="mt-0.5 text-sm text-muted-foreground">
              See what it would take to fund both trips on time.
            </p>
          </div>
        </div>
        <Button
          type="button"
          size="lg"
          onClick={() =>
            setLocation(
              `/compare/both?a=${encodeURIComponent(result.order[0])}&b=${encodeURIComponent(result.order[1])}`,
            )
          }
          data-testid="button-analyze-both"
          className="mt-4 w-full gap-2 rounded-2xl"
        >
          <Scale className="h-4 w-4" /> Analyze Both Trips
        </Button>
      </section>

      {/* Bottom line */}
      <section className="mt-6 rounded-3xl border border-secondary/30 bg-secondary/5 p-4">
        <div className="flex gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary/15 text-secondary">
            <Lightbulb className="h-5 w-5" />
          </span>
          <p className="text-sm leading-relaxed text-foreground">
            <span className="font-bold">Bottom line:</span> {bottomLine}
          </p>
        </div>
        <div className="mt-4 space-y-2.5">
          <Button
            type="button"
            size="lg"
            onClick={() => onOpenTrip(rec.id, "save")}
            data-testid="button-start-saving"
            className="w-full gap-2 rounded-2xl"
          >
            <PiggyBank className="h-4 w-4" /> Start Saving for {recShort}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => onOpenTrip(rec.id, "plan")}
            data-testid="button-view-breakdown"
            className="w-full gap-2 rounded-2xl"
          >
            <FileText className="h-4 w-4" /> View Full Breakdown
          </Button>
        </div>
      </section>

      <button
        type="button"
        onClick={onRestart}
        data-testid="button-compare-again"
        className="mx-auto mt-4 block text-xs font-semibold text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
      >
        Compare different trips
      </button>
    </motion.div>
  );
}

function ScoreRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, score));
  return (
    <div
      className="relative flex h-[78px] w-[78px] shrink-0 items-center justify-center rounded-full"
      style={{
        background: `conic-gradient(hsl(var(--secondary)) ${clamped * 3.6}deg, hsl(var(--muted)) 0deg)`,
      }}
    >
      <div className="flex h-[62px] w-[62px] flex-col items-center justify-center rounded-full bg-card">
        <span className="font-serif text-2xl font-bold leading-none text-foreground tabular-nums">
          {clamped}
        </span>
        <span className="mt-0.5 text-[10px] leading-none text-muted-foreground">
          /100
        </span>
      </div>
    </div>
  );
}

