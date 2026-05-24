import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  TrendingUp,
  TrendingDown,
  Target,
  Wallet,
  Plus,
  Minus,
  Sparkles,
  Loader2,
  CheckCircle2,
  CalendarClock,
  Settings2,
  Lock,
  Save,
  History,
  PiggyBank,
  Flame,
  Check,
  Trophy,
} from "lucide-react";
import { Section } from "./Section";
import { ConfettiBurst } from "./ConfettiBurst";
import {
  MILESTONES,
  buildAchievements,
  computeWeeklyStreak,
  type Achievement,
  type MilestoneId,
} from "@/lib/savingsAchievements";
import {
  differenceInCalendarDays,
  differenceInCalendarMonths,
  format,
  formatDistanceToNow,
} from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  fetchTripSavings,
  updateTripSavingsPlan,
  recordSavingsEntry,
  type SavingsState,
} from "@/lib/api";
import { useUpgradeModal } from "@/lib/upgradeModal";
import { useCostView, perTraveler } from "@/lib/costView";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(n)));

const fmtPrecise = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(n);

type Pace = "ahead" | "on" | "behind" | "no_pace";

type Insight = {
  tone: "positive" | "neutral" | "warning";
  text: string;
};

type Props = {
  tripId: string | null;
  isPremium: boolean;
  totalCost: number;
  /** Number of travelers on the trip; powers the "Your share" view. */
  travelers: number;
  startDate: Date;
  largestCategoryName: string | null;
};

export function SavingsTracker({
  tripId,
  isPremium,
  totalCost,
  travelers,
  startDate,
  largestCategoryName,
}: Props) {
  const { open: openUpgrade } = useUpgradeModal();

  // 1) Not premium → upsell card
  if (!isPremium) {
    return <UpsellCard onUpgrade={() => openUpgrade("generic")} />;
  }
  // 2) Premium but no saved trip → "save to enable"
  if (!tripId) {
    return <SaveFirstCard />;
  }
  // 3) Premium + saved trip → live tracker
  return (
    <TrackerInner
      tripId={tripId}
      totalCost={totalCost}
      travelers={travelers}
      startDate={startDate}
      largestCategoryName={largestCategoryName}
    />
  );
}

function TrackerInner({
  tripId,
  totalCost,
  travelers,
  startDate,
  largestCategoryName,
}: {
  tripId: string;
  totalCost: number;
  travelers: number;
  startDate: Date;
  largestCategoryName: string | null;
}) {
  const qc = useQueryClient();
  const queryKey = ["trip-savings", tripId];

  const { data, isLoading, error } = useQuery<SavingsState>({
    queryKey,
    queryFn: () => fetchTripSavings(tripId),
    retry: 1,
  });

  // First-mount: snapshot the target so the user's plan is stable even if
  // they later tweak the trip costs.
  useEffect(() => {
    if (!data) return;
    if (data.targetAmount == null && totalCost > 0) {
      void updateTripSavingsPlan(tripId, { targetAmount: totalCost }).then(
        (s) => qc.setQueryData(queryKey, s),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.targetAmount]);

  if (isLoading) {
    return (
      <SectionShell>
        <div className="flex items-center justify-center py-8 text-muted-foreground gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading savings…
        </div>
      </SectionShell>
    );
  }
  if (error || !data) {
    return (
      <SectionShell>
        <p className="text-sm text-destructive">
          Couldn't load your savings tracker. Refresh to try again.
        </p>
      </SectionShell>
    );
  }

  return (
    <TrackerBody
      data={data}
      tripId={tripId}
      totalCost={totalCost}
      travelers={travelers}
      startDate={startDate}
      largestCategoryName={largestCategoryName}
    />
  );
}

function TrackerBody({
  data,
  tripId,
  totalCost,
  travelers,
  startDate,
  largestCategoryName,
}: {
  data: SavingsState;
  tripId: string;
  totalCost: number;
  travelers: number;
  startDate: Date;
  largestCategoryName: string | null;
}) {
  const { mode: costMode } = useCostView();
  const showShare = costMode === "individual" && travelers > 1;
  const per = (n: number) => perTraveler(n, travelers, costMode);
  const qc = useQueryClient();
  const { toast } = useToast();
  const queryKey = ["trip-savings", tripId];

  const updateMut = useMutation({
    mutationFn: (patch: Parameters<typeof updateTripSavingsPlan>[1]) =>
      updateTripSavingsPlan(tripId, patch),
    onSuccess: (s) => qc.setQueryData(queryKey, s),
    onError: (e: Error) =>
      toast({
        title: "Couldn't save",
        description: e.message,
        variant: "destructive",
      }),
  });

  const entryMut = useMutation({
    mutationFn: (vars: { amount: number; note?: string }) =>
      recordSavingsEntry(tripId, vars.amount, vars.note),
    onSuccess: (s) => qc.setQueryData(queryKey, s),
    onError: (e: Error) =>
      toast({
        title: "Couldn't update balance",
        description: e.message,
        variant: "destructive",
      }),
  });

  // Note: totalCost is intentionally unused here — `data.targetAmount` is the
  // locked plan target and falls back to totalCost only at first snapshot
  // (handled in the parent TrackerInner).
  void totalCost;

  // Use locked target if present (so changing trip cost doesn't shift the
  // user's plan retroactively); otherwise fall back to current totalCost.
  const target =
    data.targetAmount != null && data.targetAmount > 0
      ? data.targetAmount
      : totalCost;
  const saved = Math.min(data.currentAmount, target);
  const pctFunded = target > 0 ? (saved / target) * 100 : 0;
  const remaining = Math.max(0, target - saved);

  // Pacing math: linear schedule from started_at → startDate.
  const today = new Date();
  const startedAt = data.startedAt ? new Date(data.startedAt) : today;
  const totalDays = Math.max(
    1,
    differenceInCalendarDays(startDate, startedAt),
  );
  const elapsedDays = Math.max(
    0,
    Math.min(totalDays, differenceInCalendarDays(today, startedAt)),
  );
  const expectedByNow = target * (elapsedDays / totalDays);
  const monthsLeft = Math.max(
    0,
    differenceInCalendarMonths(startDate, today),
  );
  const daysLeft = Math.max(0, differenceInCalendarDays(startDate, today));
  const requiredMonthly = monthsLeft > 0 ? remaining / monthsLeft : remaining;
  const paceDelta = saved - expectedByNow; // + = ahead, - = behind
  const tripPassed = daysLeft <= 0;

  let pace: Pace = "no_pace";
  if (totalDays <= 0 || target <= 0) pace = "no_pace";
  else if (saved >= target) pace = "ahead";
  else if (paceDelta >= target * 0.02) pace = "ahead";
  else if (paceDelta <= -target * 0.05) pace = "behind";
  else pace = "on";

  const insights = buildInsights({
    pace,
    paceDelta,
    monthsLeft,
    requiredMonthly,
    monthlyContribution: data.monthlyContribution,
    saved,
    target,
    largestCategoryName,
    tripPassed,
    fullyFunded: saved >= target,
  });

  // --- Motivational layer: streak + achievements + celebrations ---
  const streak = useMemo(
    () => computeWeeklyStreak(data.entries),
    [data.entries],
  );
  const achievements = useMemo(
    () => buildAchievements({ pctFunded, pace, entries: data.entries, streak }),
    [pctFunded, pace, data.entries, streak],
  );
  const animatedPct = useAnimatedNumber(pctFunded);

  // Glow on positive balance change.
  const prevAmountRef = useRef(data.currentAmount);
  const [glow, setGlow] = useState(false);
  useEffect(() => {
    if (data.currentAmount > prevAmountRef.current) {
      setGlow(true);
      const t = window.setTimeout(() => setGlow(false), 1400);
      prevAmountRef.current = data.currentAmount;
      return () => window.clearTimeout(t);
    }
    prevAmountRef.current = data.currentAmount;
    return undefined;
  }, [data.currentAmount]);

  // Milestone celebrations — fire only on first-time crossings within this
  // device's history for the trip. Hydrated once from localStorage so a
  // reload at 60% doesn't re-celebrate 25/50%.
  const milestoneRef = useRef<Set<MilestoneId> | null>(null);
  const hydratedTripRef = useRef<string | null>(null);
  const [burst, setBurst] = useState<number | null>(null);
  const [celebratedLabel, setCelebratedLabel] = useState<string | null>(null);
  const storageKey = `mtp.savingsMilestones.${tripId}`;
  useEffect(() => {
    // Reset hydration when the trip changes so we don't leak the previous
    // trip's celebrated milestones onto a new one.
    if (hydratedTripRef.current !== tripId) {
      milestoneRef.current = null;
      hydratedTripRef.current = tripId;
    }
    if (milestoneRef.current === null) {
      // First hydration — seed with already-passed milestones so we never
      // celebrate retroactively on the first render.
      let initial: MilestoneId[] = [];
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw) initial = JSON.parse(raw) as MilestoneId[];
      } catch {
        // ignore
      }
      const seeded = new Set<MilestoneId>(initial);
      for (const m of MILESTONES) {
        if (pctFunded >= m.pct) seeded.add(m.id);
      }
      milestoneRef.current = seeded;
      try {
        window.localStorage.setItem(storageKey, JSON.stringify([...seeded]));
      } catch {
        // ignore
      }
      return;
    }
    // Subsequent renders — detect new crossings.
    const newly: typeof MILESTONES[number][] = [];
    for (const m of MILESTONES) {
      if (pctFunded >= m.pct && !milestoneRef.current.has(m.id)) {
        milestoneRef.current.add(m.id);
        newly.push(m);
      }
    }
    if (newly.length === 0) return;
    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify([...milestoneRef.current]),
      );
    } catch {
      // ignore
    }
    const top = newly[newly.length - 1];
    setBurst(Date.now());
    setCelebratedLabel(top.label);
    toast({
      title: `${top.label}.`,
      description: top.subtitle,
    });
    const clear = window.setTimeout(() => {
      setBurst(null);
      setCelebratedLabel(null);
    }, 1600);
    return () => window.clearTimeout(clear);
  }, [pctFunded, storageKey, toast]);

  return (
    <SectionShell>
      {/* Headline */}
      <div className="flex items-end justify-between gap-3 mb-3">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-1 flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-primary" />
            Live Savings Tracker
          </p>
          <div className="flex items-baseline gap-2">
            <span
              className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground tabular-nums"
              data-testid="text-savings-percent"
            >
              {animatedPct.toFixed(0)}%
            </span>
            <span className="text-xs text-muted-foreground">funded</span>
            {streak >= 2 && (
              <span
                className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 ml-1"
                data-testid="badge-streak"
                title="Consecutive weeks with at least one deposit"
              >
                <Flame className="w-3 h-3" /> {streak}-wk streak
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            <span className="font-medium text-foreground">{fmt(per(saved))}</span>{" "}
            of <span className="font-medium text-foreground">{fmt(per(target))}</span>
            {showShare && (
              <span className="block text-[10px] text-muted-foreground/70 tabular-nums">
                {fmt(saved)} / {fmt(target)} group
              </span>
            )}
          </p>
        </div>
        <PacePill pace={pace} />
      </div>

      {/* Progress bar with celebratory overlay */}
      <div className="relative">
        <div
          className={`relative h-2.5 rounded-full bg-muted overflow-hidden mb-1.5 transition-shadow duration-500 ${
            glow
              ? "shadow-[0_0_14px_2px_rgba(217,119,6,0.45)]"
              : "shadow-none"
          }`}
        >
          <motion.div
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-primary to-primary/70"
            initial={{ width: 0 }}
            animate={{ width: `${Math.min(100, pctFunded)}%` }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          />
          {/* Shimmer sweep when balance increases */}
          {glow && (
            <motion.div
              className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/55 to-transparent pointer-events-none"
              initial={{ x: "-60%" }}
              animate={{ x: "260%" }}
              transition={{ duration: 0.95, ease: "easeOut" }}
            />
          )}
          {/* Expected-by-now marker */}
          {target > 0 &&
            totalDays > 0 &&
            elapsedDays > 0 &&
            elapsedDays < totalDays && (
              <div
                className="absolute top-0 bottom-0 w-px bg-foreground/30"
                style={{
                  left: `${Math.min(100, (expectedByNow / target) * 100)}%`,
                }}
                title="Where you should be today"
              />
            )}
        </div>
        <ConfettiBurst burstKey={burst} />
        {celebratedLabel && (
          <motion.div
            className="absolute -top-1 left-1/2 -translate-x-1/2 z-30 px-2.5 py-1 rounded-full bg-foreground text-background text-[11px] font-semibold shadow-md inline-flex items-center gap-1.5 whitespace-nowrap"
            initial={{ opacity: 0, y: -4, scale: 0.9 }}
            animate={{ opacity: 1, y: -22, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <Trophy className="w-3 h-3 text-amber-300" />
            {celebratedLabel}
          </motion.div>
        )}
      </div>
      <div className="flex justify-between text-[10px] text-muted-foreground mb-3">
        <span>Started {formatDistanceToNow(startedAt, { addSuffix: true })}</span>
        <span>{format(startDate, "MMM d, yyyy")}</span>
      </div>

      {/* Achievement badges */}
      <AchievementsRow achievements={achievements} />


      {/* KPI grid */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        <Kpi
          icon={Wallet}
          label={showShare ? "Your remaining" : "Remaining"}
          value={fmt(per(remaining))}
          hint={tripPassed ? "Trip date passed" : `${daysLeft}d left`}
        />
        <Kpi
          icon={Target}
          label={showShare ? "Your monthly target" : "Monthly target"}
          value={
            monthsLeft > 0 && remaining > 0 ? fmt(per(requiredMonthly)) : "—"
          }
          hint={
            monthsLeft > 0
              ? `${monthsLeft} mo left`
              : remaining > 0
                ? "Pay-in-full"
                : "Funded"
          }
        />
        <Kpi
          icon={CalendarClock}
          label="Your monthly"
          value={
            data.monthlyContribution > 0
              ? fmt(data.monthlyContribution)
              : "Set →"
          }
          hint="Auto-pace check"
        />
      </div>

      {/* Insights */}
      {insights.length > 0 && (
        <ul className="space-y-1.5 mb-4">
          {insights.map((ins, i) => (
            <InsightRow key={i} insight={ins} />
          ))}
        </ul>
      )}

      {/* Quick update */}
      <QuickUpdate
        currentAmount={data.currentAmount}
        onEntry={(amount, note) => entryMut.mutate({ amount, note })}
        onSetTo={(value) =>
          updateMut.mutate({ currentAmount: value })
        }
        busy={entryMut.isPending || updateMut.isPending}
      />

      {/* Settings */}
      <ContributionEditor
        current={data.monthlyContribution}
        recommended={per(requiredMonthly)}
        onSave={(monthlyContribution) =>
          updateMut.mutate({ monthlyContribution })
        }
        busy={updateMut.isPending}
      />

      {/* History (collapsed) */}
      {data.entries.length > 0 && (
        <HistoryList entries={data.entries} />
      )}
    </SectionShell>
  );
}

/* ------------------ Subcomponents ------------------ */

/**
 * Animates a number from its previous value to the new value over `duration`
 * ms with an ease-out cubic. Used for the % funded counter so it ticks up
 * smoothly after a deposit.
 */
function useAnimatedNumber(value: number, duration = 700): number {
  const [display, setDisplay] = useState(value);
  // Tracks the most recently rendered value so an interrupted animation
  // can resume from where it actually is on screen instead of snapping
  // back to the previous target's start.
  const displayRef = useRef(value);
  const targetRef = useRef(value);
  useEffect(() => {
    if (targetRef.current === value) return;
    targetRef.current = value;
    const from = displayRef.current;
    const to = value;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from + (to - from) * eased;
      displayRef.current = current;
      setDisplay(current);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return display;
}

function AchievementsRow({
  achievements,
}: {
  achievements: ReadonlyArray<Achievement>;
}) {
  const earnedCount = achievements.filter((a) => a.earned).length;
  return (
    <div className="mb-4" data-testid="row-achievements">
      <div className="flex items-center justify-between mb-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1.5">
          <Trophy className="w-3 h-3" />
          Achievements
        </p>
        <span className="text-[10px] tabular-nums text-muted-foreground">
          {earnedCount}/{achievements.length}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {achievements.map((a) => (
          <AchievementChip key={a.id} ach={a} />
        ))}
      </div>
    </div>
  );
}

function AchievementChip({ ach }: { ach: Achievement }) {
  const base =
    "inline-flex items-center gap-1 px-2 py-1 rounded-full border text-[10px] font-semibold uppercase tracking-wider transition-colors";
  const cls = ach.earned
    ? "bg-primary/10 border-primary/30 text-foreground"
    : "bg-muted/40 border-border text-muted-foreground/70";
  return (
    <span
      className={`${base} ${cls}`}
      title={ach.description}
      data-testid={`chip-achievement-${ach.id}`}
      data-earned={ach.earned ? "true" : "false"}
    >
      {ach.earned ? (
        <motion.span
          className="inline-flex"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          key="earned"
        >
          <Check className="w-3 h-3 text-primary" strokeWidth={3} />
        </motion.span>
      ) : (
        <span className="w-2 h-2 rounded-full border border-border" />
      )}
      {ach.label}
    </span>
  );
}

function SectionShell({ children }: { children: React.ReactNode }) {
  return (
    <Section
      id="savings-tracker"
      title="Live Savings Tracker"
      icon={PiggyBank}
      className="print:hidden"
    >
      <div data-testid="card-savings-tracker">{children}</div>
    </Section>
  );
}

function PacePill({ pace }: { pace: Pace }) {
  if (pace === "no_pace") return null;
  const map = {
    ahead: {
      label: "Ahead of pace",
      icon: TrendingUp,
      cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    },
    on: {
      label: "On pace",
      icon: CheckCircle2,
      cls: "bg-sky-50 text-sky-700 border-sky-200",
    },
    behind: {
      label: "Behind pace",
      icon: TrendingDown,
      cls: "bg-amber-50 text-amber-800 border-amber-200",
    },
  } as const;
  const m = map[pace];
  const Icon = m.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-1 rounded-full border ${m.cls}`}
      data-testid={`pill-pace-${pace}`}
    >
      <Icon className="w-3 h-3" />
      {m.label}
    </span>
  );
}

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Wallet;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-background p-2.5">
      <div className="flex items-center gap-1 text-[10px] text-muted-foreground uppercase tracking-wider mb-1">
        <Icon className="w-3 h-3" />
        {label}
      </div>
      <p className="text-sm font-bold text-foreground leading-tight">
        {value}
      </p>
      {hint && (
        <p className="text-[10px] text-muted-foreground mt-0.5">{hint}</p>
      )}
    </div>
  );
}

function InsightRow({ insight }: { insight: Insight }) {
  const dotCls =
    insight.tone === "positive"
      ? "bg-emerald-500"
      : insight.tone === "warning"
        ? "bg-amber-500"
        : "bg-sky-500";
  return (
    <li className="flex items-start gap-2 text-xs text-foreground/90 leading-relaxed">
      <span className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${dotCls}`} />
      <span>{insight.text}</span>
    </li>
  );
}

function QuickUpdate({
  currentAmount,
  onEntry,
  onSetTo,
  busy,
}: {
  currentAmount: number;
  onEntry: (amount: number, note?: string) => void;
  onSetTo: (value: number) => void;
  busy: boolean;
}) {
  const [delta, setDelta] = useState<string>("");
  const [mode, setMode] = useState<"add" | "set">("add");

  function submit() {
    const n = Number(delta);
    if (!Number.isFinite(n) || n <= 0) return;
    if (mode === "add") {
      onEntry(n);
    } else {
      onSetTo(n);
    }
    setDelta("");
  }

  return (
    <div className="rounded-xl border border-border bg-muted/30 p-3 mb-3">
      <div className="flex items-center justify-between mb-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Update progress
        </p>
        <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-[10px] font-semibold">
          <button
            type="button"
            onClick={() => setMode("add")}
            className={`px-2 py-1 rounded-md transition-colors ${
              mode === "add"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground"
            }`}
            data-testid="toggle-savings-add"
          >
            Add
          </button>
          <button
            type="button"
            onClick={() => setMode("set")}
            className={`px-2 py-1 rounded-md transition-colors ${
              mode === "set"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground"
            }`}
            data-testid="toggle-savings-set"
          >
            Set to
          </button>
        </div>
      </div>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
            $
          </span>
          <Input
            inputMode="decimal"
            type="number"
            min={0}
            step="any"
            placeholder={mode === "add" ? "Amount saved" : "New total"}
            value={delta}
            onChange={(e) => setDelta(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
            className="pl-6 h-10"
            data-testid="input-savings-delta"
          />
        </div>
        {mode === "add" && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-10 w-10 shrink-0"
            onClick={() => {
              const n = Number(delta);
              if (Number.isFinite(n) && n > 0) {
                onEntry(-n);
                setDelta("");
              }
            }}
            disabled={busy || !delta}
            aria-label="Withdraw"
            data-testid="button-savings-withdraw"
          >
            <Minus className="w-4 h-4" />
          </Button>
        )}
        <Button
          type="button"
          onClick={submit}
          disabled={busy || !delta}
          className="h-10 gap-1.5"
          data-testid="button-savings-submit"
        >
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : mode === "add" ? (
            <Plus className="w-4 h-4" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          {mode === "add" ? "Add" : "Save"}
        </Button>
      </div>
      <p className="text-[10px] text-muted-foreground mt-1.5">
        Current balance: {fmtPrecise(currentAmount)} · use minus to record a
        withdrawal.
      </p>
    </div>
  );
}

function ContributionEditor({
  current,
  recommended,
  onSave,
  busy,
}: {
  current: number;
  recommended: number;
  onSave: (v: number) => void;
  busy: boolean;
}) {
  const [open, setOpen] = useState(current === 0);
  const [value, setValue] = useState<string>(current ? String(current) : "");

  useEffect(() => {
    if (!open) setValue(current ? String(current) : "");
  }, [current, open]);

  return (
    <div className="rounded-xl border border-border bg-background mb-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-3 py-2.5 text-left"
        aria-expanded={open}
      >
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1.5">
          <Settings2 className="w-3 h-3" />
          Monthly contribution
        </span>
        <span className="text-xs font-medium text-foreground">
          {current > 0 ? fmt(current) : "Not set"}
        </span>
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-2">
          <Label
            htmlFor="monthly-contribution"
            className="text-[11px] text-muted-foreground"
          >
            How much will you set aside each month?
          </Label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                $
              </span>
              <Input
                id="monthly-contribution"
                inputMode="decimal"
                type="number"
                min={0}
                step="any"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="pl-6 h-10"
                placeholder={
                  recommended > 0 ? String(Math.round(recommended)) : "0"
                }
                data-testid="input-monthly-contribution"
              />
            </div>
            <Button
              type="button"
              onClick={() => {
                const n = Number(value);
                if (!Number.isFinite(n) || n < 0) return;
                onSave(n);
                setOpen(false);
              }}
              disabled={busy}
              className="h-10"
              data-testid="button-save-contribution"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                "Save"
              )}
            </Button>
          </div>
          {recommended > 0 && (
            <p className="text-[10px] text-muted-foreground">
              Recommended to stay on pace:{" "}
              <button
                type="button"
                className="underline font-medium text-foreground"
                onClick={() => setValue(String(Math.round(recommended)))}
              >
                {fmt(recommended)}/month
              </button>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function HistoryList({ entries }: { entries: SavingsState["entries"] }) {
  const [open, setOpen] = useState(false);
  const recent = open ? entries : entries.slice(0, 3);

  return (
    <div className="border-t border-border pt-3">
      <div className="flex items-center justify-between mb-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1.5">
          <History className="w-3 h-3" />
          Activity
        </p>
        {entries.length > 3 && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="text-[11px] text-primary font-medium"
          >
            {open ? "Show less" : `Show all (${entries.length})`}
          </button>
        )}
      </div>
      <ul className="space-y-1.5">
        {recent.map((e) => {
          const positive = e.amount > 0;
          const adjustment = e.amount === 0;
          return (
            <li
              key={e.id}
              className="flex items-center justify-between text-xs"
            >
              <span className="text-muted-foreground">
                {format(new Date(e.createdAt), "MMM d")} ·{" "}
                <span className="text-foreground/80">
                  {e.note ??
                    (adjustment
                      ? "Balance adjusted"
                      : positive
                        ? "Deposit"
                        : "Withdrawal")}
                </span>
              </span>
              <span
                className={`font-semibold tabular-nums ${
                  adjustment
                    ? "text-muted-foreground"
                    : positive
                      ? "text-emerald-600"
                      : "text-amber-700"
                }`}
              >
                {adjustment ? "—" : `${positive ? "+" : ""}${fmt(e.amount)}`}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function UpsellCard({ onUpgrade }: { onUpgrade: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/5 via-card to-primary/10 p-5 print:hidden"
      data-testid="card-savings-upsell"
    >
      <div className="flex items-start gap-3 mb-3">
        <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
          <TrendingUp className="w-5 h-5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary mb-0.5 flex items-center gap-1">
            <Lock className="w-3 h-3" />
            Premium
          </p>
          <h3 className="text-base font-serif font-bold text-foreground">
            Live Savings Tracker
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
            Watch your progress bar fill in real time. Get pacing insights, a
            monthly target, and personalized nudges so you never fall behind.
          </p>
        </div>
      </div>
      {/* Faux preview */}
      <div className="rounded-xl border border-border bg-background/70 p-3 mb-3 opacity-90">
        <div className="flex items-baseline justify-between mb-1.5">
          <span className="text-xl font-bold text-foreground">62%</span>
          <span className="text-[10px] uppercase tracking-wider font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full">
            On pace
          </span>
        </div>
        <div className="h-2 rounded-full bg-muted overflow-hidden mb-2">
          <div className="h-full w-[62%] bg-gradient-to-r from-primary to-primary/70 rounded-full" />
        </div>
        <p className="text-[10px] text-muted-foreground">
          “Saving an extra $120/month keeps you on pace.”
        </p>
      </div>
      <Button
        onClick={onUpgrade}
        className="w-full h-10 gap-1.5 rounded-xl"
        data-testid="button-upgrade-savings"
      >
        <Sparkles className="w-4 h-4" />
        Unlock with Premium
      </Button>
    </motion.div>
  );
}

function SaveFirstCard() {
  return (
    <SectionShell>
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
          <TrendingUp className="w-5 h-5 text-primary" />
        </div>
        <div className="flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary mb-0.5">
            Live Savings Tracker
          </p>
          <h3 className="text-base font-serif font-bold text-foreground">
            Save this trip to enable live tracking
          </h3>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
            Once you save this trip to{" "}
            <span className="font-medium text-foreground">My Trips</span>, your
            progress, pacing insights, and monthly target will update live
            here.
          </p>
        </div>
      </div>
    </SectionShell>
  );
}

/* ------------------ Insight builder ------------------ */

function buildInsights(args: {
  pace: Pace;
  paceDelta: number;
  monthsLeft: number;
  requiredMonthly: number;
  monthlyContribution: number;
  saved: number;
  target: number;
  largestCategoryName: string | null;
  tripPassed: boolean;
  fullyFunded: boolean;
}): Insight[] {
  const out: Insight[] = [];
  const {
    pace,
    paceDelta,
    monthsLeft,
    requiredMonthly,
    monthlyContribution,
    largestCategoryName,
    tripPassed,
    fullyFunded,
  } = args;

  if (fullyFunded) {
    out.push({
      tone: "positive",
      text: "You're fully funded — the whole trip is paid for from savings. 🎉",
    });
  } else if (tripPassed) {
    out.push({
      tone: "warning",
      text: "Your trip date has passed. Update the start date or mark the trip complete.",
    });
  } else if (pace === "ahead") {
    out.push({
      tone: "positive",
      text:
        paceDelta > 0
          ? `You're ahead of schedule by ${fmt(paceDelta)}.`
          : "You're currently ahead of schedule.",
    });
  } else if (pace === "on") {
    out.push({
      tone: "neutral",
      text: "You're right on pace — keep it up.",
    });
  } else if (pace === "behind") {
    const extra = Math.max(
      0,
      requiredMonthly - monthlyContribution,
    );
    if (extra > 0 && monthsLeft > 0) {
      out.push({
        tone: "warning",
        text: `Saving an extra ${fmt(extra)}/month keeps you on pace.`,
      });
    } else {
      out.push({
        tone: "warning",
        text: `You're behind by ${fmt(Math.abs(paceDelta))}. Time to top up.`,
      });
    }
  }

  // Monthly contribution suggestion when none is set.
  if (monthlyContribution === 0 && requiredMonthly > 0 && !fullyFunded) {
    out.push({
      tone: "neutral",
      text: `Set a monthly contribution of about ${fmt(requiredMonthly)} to fund this trip on time.`,
    });
  }

  // Largest category callout — only if meaningful.
  if (largestCategoryName && !fullyFunded) {
    out.push({
      tone: "neutral",
      text: `${largestCategoryName} ${largestCategoryName.endsWith("s") ? "are" : "is"} your largest expense category.`,
    });
  }

  return out.slice(0, 3);
}
