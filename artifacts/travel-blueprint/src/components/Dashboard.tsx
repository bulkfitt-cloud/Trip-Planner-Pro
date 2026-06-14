import { useState, type ReactNode } from "react";
import { TripFormData } from "@/lib/schema";
import { calculateTripFinances, sharingApplies } from "@/lib/calculations";
import { useCostView, perTraveler } from "@/lib/costView";
import {
  savingsGoalAmount,
  goalBasisLabel,
  type GoalBasis,
} from "@/lib/savingsGoal";
import { Section } from "./Section";
import { DestinationImage } from "./DestinationImage";
import { destinationImage } from "@/lib/destinations";
import { generateAndDownloadBlueprint } from "./ExportPDFButton";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { motion } from "framer-motion";
import {
  CalendarDays,
  CalendarRange,
  Calendar,
  Users,
  Wallet,
  PiggyBank,
  TrendingUp,
  Check,
  FileText,
  Download,
  Loader2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";

export type DashboardSectionKey =
  | "hero"
  | "budget"
  | "pace"
  | "cost-breakdown"
  | "pdf-nudge";

const DEFAULT_DASHBOARD_SECTIONS: DashboardSectionKey[] = [
  "hero",
  "budget",
  "pace",
  "cost-breakdown",
  "pdf-nudge",
];

interface DashboardProps {
  data: TripFormData;
  onUpdateData: (data: TripFormData) => void;
  /**
   * Optional whitelist + ordering of sections to render. When omitted, all
   * sections render in their default order (existing behavior). When provided,
   * only the listed sections render, in the exact order given.
   */
  sections?: DashboardSectionKey[];
  /**
   * Live savings balance for the active trip. When provided, the budget's
   * "saved so far" / "left to save" / "% funded" track this instead of the
   * calculator's static `amountSaved`, keeping Plan in sync with Save.
   */
  savedAmount?: number;
  /** Whether the savings goal tracks the user's share or the full group. */
  goalBasis?: GoalBasis;
}

const fmt = (val: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);

function toTitleCase(str: string): string {
  return str.replace(/\S+/g, (word) =>
    word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
  );
}

const cardVariants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0 },
};
const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08 } },
};

/* ---------------- Savings pace rating ---------------- */

type PaceKey = "comfortable" | "moderate" | "aggressive";

interface PaceMeta {
  key: PaceKey;
  emoji: string;
  label: string;
  helper: string;
  /** Tailwind classes for the pace card surface + accent text. */
  surface: string;
  accentText: string;
}

function ratePace(
  monthlyNeeded: number,
  income: number | null,
  leftToSave: number,
): PaceKey {
  if (leftToSave <= 0) return "comfortable";
  if (income && income > 0) {
    const ratio = monthlyNeeded / income;
    if (ratio < 0.1) return "comfortable";
    if (ratio < 0.25) return "moderate";
    return "aggressive";
  }
  if (monthlyNeeded <= 300) return "comfortable";
  if (monthlyNeeded <= 750) return "moderate";
  return "aggressive";
}

function paceMeta(key: PaceKey, goalReached: boolean): PaceMeta {
  switch (key) {
    case "comfortable":
      return {
        key,
        emoji: "🟢",
        label: "Comfortable Pace",
        helper: goalReached
          ? "You've reached your goal — you're all set for this trip!"
          : "Your savings plan is realistic and you're on track.",
        surface: "bg-secondary/10 border-secondary/25",
        accentText: "text-secondary",
      };
    case "moderate":
      return {
        key,
        emoji: "🟡",
        label: "Moderate Pace",
        helper: "This goal will take steady, consistent saving each month.",
        surface: "bg-amber-500/10 border-amber-500/25",
        accentText: "text-amber-600",
      };
    case "aggressive":
      return {
        key,
        emoji: "🔴",
        label: "Aggressive Pace",
        helper: "This goal may require larger monthly contributions.",
        surface: "bg-primary/10 border-primary/25",
        accentText: "text-primary",
      };
  }
}

/* ---------------- Circular progress ring ---------------- */

function ProgressRing({
  value,
  size = 76,
  stroke = 9,
}: {
  value: number;
  size?: number;
  stroke?: number;
}) {
  const clamped = Math.min(100, Math.max(0, value));
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (clamped / 100) * circumference;
  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className="text-muted"
          stroke="currentColor"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          className="text-secondary transition-all duration-700"
          stroke="currentColor"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-lg font-bold tabular-nums text-secondary">
          {Math.round(clamped)}%
        </span>
      </div>
    </div>
  );
}

export function Dashboard({
  data,
  onUpdateData: _onUpdateData,
  sections,
  savedAmount,
  goalBasis = "share",
}: DashboardProps) {
  void _onUpdateData;
  const stats = calculateTripFinances(data);
  const { mode: costMode } = useCostView();

  // When showing "Your share", every group total is divided by traveler
  // count for display. Calculations themselves stay in group dollars so all
  // ratios (progress %, income %, etc.) remain accurate.
  // "Your share" only applies when the user is splitting costs across >1
  // traveler. When they aren't, the entered totals are already personal, so we
  // pin every display to the group total regardless of the cost-view mode.
  const split = sharingApplies(data);
  const effectiveMode = split ? costMode : "group";
  const showShare = effectiveMode === "individual";
  const per = (n: number) => perTraveler(n, data.travelers, effectiveMode);

  // Savings figures use the SAME basis + live balance as the Save tab, so the
  // two tabs never show conflicting totals (one source of truth).
  const goal = savingsGoalAmount(stats.totalCost, data.travelers, goalBasis, split);
  const saved = Math.max(0, savedAmount ?? data.amountSaved);
  const leftToSave = Math.max(0, goal - saved);
  const savingsProgress = goal > 0 ? Math.min(100, (saved / goal) * 100) : 0;
  const goalReached = goal > 0 && saved >= goal;
  const pctReady = Math.round(savingsProgress);

  // Required savings pace — derived from what's actually left to save (in the
  // chosen goal basis) and the real time until departure, so the targets stay
  // consistent with the progress bar above them.
  const monthlyNeeded =
    stats.monthsUntil > 0 ? leftToSave / stats.monthsUntil : leftToSave;
  const weeklyNeeded = (monthlyNeeded * 12) / 52;
  const dailyNeeded = leftToSave / stats.daysUntil;
  const income =
    data.monthlyIncome && data.monthlyIncome > 0 ? data.monthlyIncome : null;
  const pace = paceMeta(
    ratePace(monthlyNeeded, income, leftToSave),
    goalReached,
  );

  /* -------- Hero -------- */
  const heroImg = destinationImage(data.destination);

  const heroChips = (
    <div className="flex flex-wrap items-center gap-2">
      <Badge
        variant="secondary"
        className="bg-white/20 text-white hover:bg-white/30 border-none text-xs font-medium backdrop-blur-sm"
      >
        {data.budgetStyle} Style
      </Badge>
      <span className="flex items-center gap-1 text-xs bg-black/30 backdrop-blur-sm px-2.5 py-1 rounded-full">
        <CalendarDays className="w-3 h-3" />{" "}
        {format(data.startDate, "MMM d, yyyy")} &mdash; {data.tripLength} days
      </span>
      <span className="flex items-center gap-1 text-xs bg-black/30 backdrop-blur-sm px-2.5 py-1 rounded-full">
        <Users className="w-3 h-3" /> {data.travelers} traveler
        {data.travelers > 1 ? "s" : ""}
      </span>
    </div>
  );

  const heroNode: ReactNode = heroImg ? (
    <motion.div
      variants={cardVariants}
      className="relative rounded-2xl overflow-hidden shadow-md"
    >
      <div className="relative aspect-[16/10] sm:aspect-[5/2] w-full">
        <DestinationImage
          destination={data.destination}
          eager
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/5" />
        <div className="absolute inset-0 p-4 sm:p-6 flex flex-col justify-between text-white">
          {heroChips}
          <h1 className="text-3xl sm:text-4xl font-serif font-bold tracking-tight drop-shadow-md">
            {toTitleCase(data.destination)}
          </h1>
        </div>
      </div>
    </motion.div>
  ) : (
    <motion.div
      variants={cardVariants}
      className="bg-primary text-primary-foreground rounded-2xl p-4 sm:p-6 shadow-md relative overflow-hidden"
    >
      <div className="relative z-10 flex flex-col gap-4">
        {heroChips}
        <h1 className="text-2xl sm:text-3xl font-serif font-bold tracking-tight">
          {toTitleCase(data.destination)}
        </h1>
      </div>
    </motion.div>
  );

  /* -------- Budget (progress-first) -------- */
  const budgetNode: ReactNode = (
    <motion.div
      variants={cardVariants}
      className="bg-card rounded-2xl shadow-sm border border-border p-4 sm:p-5"
      data-testid="card-budget-progress"
    >
      <div className="flex items-center gap-4">
        <ProgressRing value={savingsProgress} />
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-serif font-bold text-foreground leading-tight">
            {goalReached ? "You're all set! 🎉" : `You're ${pctReady}% Ready! ✈️`}
          </h2>
          <p className="text-sm text-muted-foreground mt-1 tabular-nums">
            {fmt(saved)} saved of {fmt(goal)} goal
          </p>
        </div>
      </div>

      <Progress value={savingsProgress} className="h-2.5 mt-4" />
      <div className="flex justify-end mt-1.5">
        <span className="text-[11px] text-muted-foreground">
          Goal: {goalBasisLabel(goalBasis)}
        </span>
      </div>

      <div className="mt-4 flex items-start gap-3 rounded-xl bg-muted p-3">
        <div className="rounded-lg bg-secondary/15 p-2 shrink-0">
          <PiggyBank className="w-5 h-5 text-secondary" />
        </div>
        <div>
          <p className="text-base font-bold text-foreground tabular-nums">
            {goalReached
              ? "Goal fully funded"
              : `${fmt(leftToSave)} left to save`}
          </p>
          <p className="text-sm text-muted-foreground mt-0.5">
            {goalReached
              ? "You've saved everything you need for this trip."
              : "Stay consistent and you'll reach your goal in time for your trip."}
          </p>
        </div>
      </div>
    </motion.div>
  );

  /* -------- Stay On Track (savings pace) -------- */
  const paceNode: ReactNode = (
    <motion.div
      variants={cardVariants}
      className="bg-card rounded-2xl shadow-sm border border-border p-4 sm:p-5"
      data-testid="card-savings-pace"
    >
      <h2 className="text-base font-serif font-bold text-foreground">
        Stay On Track
      </h2>
      <p className="text-sm text-muted-foreground mt-0.5">
        {goalReached
          ? "You've already hit your goal — nothing left to save."
          : "To reach your goal on time, save:"}
      </p>

      <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-4">
        <PaceTarget
          icon={CalendarDays}
          amount={fmt(dailyNeeded)}
          unit="per day"
        />
        <PaceTarget
          icon={CalendarRange}
          amount={fmt(weeklyNeeded)}
          unit="per week"
        />
        <PaceTarget
          icon={Calendar}
          amount={fmt(monthlyNeeded)}
          unit="per month"
        />
      </div>

      <div
        className={`mt-4 flex items-center gap-3 rounded-xl border p-3 ${pace.surface}`}
        data-testid="row-pace-rating"
      >
        <span className="text-lg leading-none" aria-hidden>
          {pace.emoji}
        </span>
        <div className="min-w-0">
          <p className={`text-sm font-semibold ${pace.accentText}`}>
            {pace.label}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">{pace.helper}</p>
        </div>
      </div>
    </motion.div>
  );

  /* -------- Cost Breakdown -------- */
  const costBreakdownNode: ReactNode = (
    <Section id="cost-breakdown" title="Cost Breakdown" icon={Wallet} defaultOpen>
      <CostBreakdownBody
        expenseCategories={stats.expenseCategories}
        baseCost={stats.baseCost}
        totalCost={stats.totalCost}
        travelers={data.travelers}
        per={per}
        showShare={showShare}
        monthlyNeeded={monthlyNeeded}
        pace={pace}
        goalReached={goalReached}
      />
    </Section>
  );

  /* -------- PDF nudge -------- */
  const pdfNudgeNode: ReactNode = (
    <motion.div variants={cardVariants}>
      <PdfNudgeCard data={data} />
    </motion.div>
  );

  const sectionNodes: Record<DashboardSectionKey, ReactNode> = {
    hero: heroNode,
    budget: budgetNode,
    pace: paceNode,
    "cost-breakdown": costBreakdownNode,
    "pdf-nudge": pdfNudgeNode,
  };

  const order = sections ?? DEFAULT_DASHBOARD_SECTIONS;

  return (
    <div className="space-y-5">
      <motion.div
        variants={container}
        initial="hidden"
        animate="show"
        className="space-y-3"
      >
        {order.map((key) => (
          <div key={key}>{sectionNodes[key]}</div>
        ))}
      </motion.div>
    </div>
  );
}

/* ---------------- Stay On Track target card ---------------- */

function PaceTarget({
  icon: Icon,
  amount,
  unit,
}: {
  icon: typeof CalendarDays;
  amount: string;
  unit: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-background p-2.5 sm:p-3 text-center">
      <Icon className="w-4 h-4 text-muted-foreground mx-auto mb-1.5" />
      <p className="text-base sm:text-lg font-bold text-foreground tabular-nums leading-tight">
        {amount}
      </p>
      <p className="text-[11px] text-muted-foreground mt-0.5">{unit}</p>
    </div>
  );
}

/* ---------------- Cost Breakdown body ---------------- */

type CostCategory = {
  name: string;
  value: number;
  color: string;
  formula: string;
};

function CostBreakdownBody({
  expenseCategories,
  baseCost,
  totalCost,
  travelers,
  per,
  showShare,
  monthlyNeeded,
  pace,
  goalReached,
}: {
  expenseCategories: CostCategory[];
  baseCost: number;
  totalCost: number;
  travelers: number;
  per: (n: number) => number;
  showShare: boolean;
  monthlyNeeded: number;
  pace: PaceMeta;
  goalReached: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const totalForPct = baseCost || 1;
  // Sort by value desc so the donut and list tell the same story (biggest
  // spend first). Surface the top three until the user opts into the full list.
  const sorted = [...expenseCategories].sort((a, b) => b.value - a.value);
  const VISIBLE = 3;
  const visible = expanded ? sorted : sorted.slice(0, VISIBLE);
  const hiddenCount = Math.max(0, sorted.length - VISIBLE);
  const top = sorted[0];

  return (
    <>
      {/* Donut chart with center label */}
      <div className="relative w-full h-40 sm:h-44">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={sorted}
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={72}
              paddingAngle={2}
              dataKey="value"
              stroke="none"
            >
              {sorted.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: number) => [
                showShare
                  ? `${fmt(per(value))} · ${fmt(value)} group`
                  : fmt(value),
                "",
              ]}
              contentStyle={{
                borderRadius: "8px",
                border: "1px solid #e5e7eb",
                boxShadow: "0 4px 6px -1px rgba(0,0,0,0.08)",
                fontSize: "12px",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
            {showShare ? "Your total" : "Total trip cost"}
          </p>
          <p className="text-lg font-bold text-foreground tabular-nums leading-tight">
            {fmt(per(totalCost))}
          </p>
        </div>
      </div>

      {/* Sorted category list */}
      <div className="rounded-xl border border-border overflow-hidden mt-2">
        <ul
          id="cost-breakdown-categories"
          className="divide-y divide-border"
          data-testid="list-categories"
        >
          {visible.map((cat) => {
            const pct = (cat.value / totalForPct) * 100;
            return (
              <li
                key={cat.name}
                className="px-3 py-2 bg-card hover:bg-muted/30 transition-colors"
                data-testid={`row-category-${cat.name}`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="text-sm font-medium text-foreground truncate">
                      {cat.name}
                    </span>
                  </span>
                  <span className="inline-flex items-baseline gap-2 shrink-0">
                    <span className="text-[10px] tabular-nums font-semibold text-muted-foreground uppercase tracking-wider">
                      {pct.toFixed(0)}%
                    </span>
                    <span className="text-sm font-semibold tabular-nums text-foreground">
                      {fmt(per(cat.value))}
                    </span>
                  </span>
                </div>
                <div
                  className="h-1 rounded-full bg-muted overflow-hidden"
                  aria-hidden
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, pct)}%`,
                      backgroundColor: cat.color,
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="w-full px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground bg-muted/30 border-t border-border inline-flex items-center justify-center gap-1.5 transition-colors"
            aria-expanded={expanded}
            aria-controls="cost-breakdown-categories"
            data-testid="button-toggle-categories"
          >
            {expanded ? (
              <>
                Show less <ChevronUp className="w-3 h-3" />
              </>
            ) : (
              <>
                Show {hiddenCount} more <ChevronDown className="w-3 h-3" />
              </>
            )}
          </button>
        )}
      </div>

      {/* Insight cards — informative, not repetitive */}
      <div className="grid grid-cols-3 gap-2 mt-3">
        <InsightCard
          label="Largest Expense"
          value={top?.name ?? "—"}
          hint={
            top
              ? `${Math.round((top.value / totalForPct) * 100)}% of spend`
              : undefined
          }
          accent={top?.color}
        />
        <InsightCard
          label="Monthly Savings"
          value={goalReached ? "Funded" : fmt(monthlyNeeded)}
          hint={goalReached ? "goal reached" : "needed"}
        />
        <InsightCard
          label="Savings Pace"
          value={pace.label.replace(" Pace", "")}
          hint={pace.key === "aggressive" ? "plan ahead" : "you're on track"}
          icon={TrendingUp}
        />
      </div>
      {showShare && travelers > 1 && (
        <p className="text-[11px] text-muted-foreground mt-2 text-center">
          Showing your share &middot; tap a slice for the group total.
        </p>
      )}
    </>
  );
}

function InsightCard({
  label,
  value,
  hint,
  accent,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: string;
  icon?: typeof TrendingUp;
}) {
  return (
    <div className="rounded-xl border border-border bg-background p-2.5 min-w-0">
      <div className="flex items-center gap-1.5 mb-0.5">
        {accent && (
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: accent }}
          />
        )}
        {Icon && <Icon className="w-3 h-3 text-muted-foreground shrink-0" />}
        <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground truncate">
          {label}
        </p>
      </div>
      <p className="text-sm font-bold text-foreground leading-tight truncate">
        {value}
      </p>
      {hint && (
        <p className="text-[10px] text-muted-foreground mt-0.5 truncate">
          {hint}
        </p>
      )}
    </div>
  );
}

/* ---------------- PDF export nudge ---------------- */

const PDF_NUDGE_ITEMS = [
  "Complete cost breakdown",
  "Category-by-category spending",
  "Daily budget details",
  "Trip assumptions & notes",
  "Printable travel blueprint",
];

function PdfNudgeCard({ data }: { data: TripFormData }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setError(null);
    setLoading(true);
    try {
      await generateAndDownloadBlueprint(data);
    } catch (err) {
      console.error("PDF export failed", err);
      setError("Something went wrong — please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:p-5 shadow-sm"
      data-testid="card-pdf-nudge"
    >
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-primary/10 p-2.5 shrink-0">
          <FileText className="w-5 h-5 text-primary" />
        </div>
        <div className="min-w-0">
          <h3 className="text-base font-serif font-bold text-foreground">
            Want the Full Breakdown?
          </h3>
          <p className="text-sm text-muted-foreground mt-0.5">
            Export your personalized travel blueprint for a complete breakdown
            of costs, savings goals, and trip assumptions.
          </p>
        </div>
      </div>

      <ul className="grid sm:grid-cols-2 gap-x-4 gap-y-1.5 mt-4">
        {PDF_NUDGE_ITEMS.map((item) => (
          <li
            key={item}
            className="flex items-center gap-2 text-sm text-foreground"
          >
            <Check className="w-4 h-4 text-secondary shrink-0" />
            <span className="truncate">{item}</span>
          </li>
        ))}
      </ul>

      <Button
        onClick={handleClick}
        disabled={loading}
        className="w-full mt-4 gap-2 bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm"
        data-testid="button-export-pdf-nudge"
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Download className="w-4 h-4" />
        )}
        {loading ? "Building your PDF…" : "Export Travel Blueprint PDF"}
      </Button>
      {error && <p className="text-xs text-red-600 mt-2">{error}</p>}
    </div>
  );
}
