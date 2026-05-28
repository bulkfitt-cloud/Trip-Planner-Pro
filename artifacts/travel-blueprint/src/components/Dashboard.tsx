import { useState, type ReactNode } from "react";
import { TripFormData } from "@/lib/schema";
import { calculateTripFinances } from "@/lib/calculations";
import { SavingsTracker } from "./SavingsTracker";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useCostView, perTraveler } from "@/lib/costView";
import { Section } from "./Section";
import { format, isPast } from "date-fns";
import { motion } from "framer-motion";
import {
  CalendarDays,
  MapPin,
  Users,
  Wallet,
  CheckCircle,
  Clock,
  PiggyBank,
  Target,
  TrendingUp,
  Plane,
  ListChecks,
  CreditCard,
  Eye,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";

export type DashboardSectionKey =
  | "hero"
  | "budget"
  | "progress"
  | "savings-plan"
  | "savings-tracker"
  | "cost-breakdown"
  | "timeline";

const DEFAULT_DASHBOARD_SECTIONS: DashboardSectionKey[] = [
  "hero",
  "budget",
  "progress",
  "savings-plan",
  "savings-tracker",
  "cost-breakdown",
  "timeline",
];

interface DashboardProps {
  data: TripFormData;
  onUpdateData: (data: TripFormData) => void;
  /** When viewing a saved trip, this enables the Live Savings Tracker. */
  savedTripId?: string | null;
  /**
   * Optional whitelist + ordering of sections to render. When omitted, all
   * sections render in their default order (existing behavior). When provided,
   * only the listed sections render, in the exact order given.
   */
  sections?: DashboardSectionKey[];
}

const fmt = (val: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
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

const timelineMilestoneIcon: Record<string, typeof Plane> = {
  track: Eye,
  book: Plane,
  plan: ListChecks,
  review: CreditCard,
};

export function Dashboard({ data, onUpdateData: _onUpdateData, savedTripId = null, sections }: DashboardProps) {
  void _onUpdateData;
  const stats = calculateTripFinances(data);
  const { entitlements } = useEntitlements();
  const { mode: costMode } = useCostView();

  // When showing "Your share", every group total is divided by traveler
  // count for display. Calculations themselves stay in group dollars so all
  // ratios (progress %, income %, etc.) remain accurate.
  const showShare = costMode === "individual" && data.travelers > 1;
  const per = (n: number) => perTraveler(n, data.travelers, costMode);
  const groupNote = (n: number) =>
    showShare
      ? `${fmt(n)} total for ${data.travelers} travelers`
      : data.travelers > 1
        ? `~${fmt(n / data.travelers)} per traveler`
        : null;
  // Both vendor payments and savings count toward "funded"
  const savingsProgress = Math.min(100, ((data.amountSaved + stats.totalPaid) / stats.totalCost) * 100);
  // Vendor-payment-only progress (for Trip Progress card bars)
  const paidPct = stats.totalCost > 0
    ? Math.min(100, (stats.totalPaid / stats.totalCost) * 100)
    : 0;

  const heroNode: ReactNode = (
    <motion.div
      variants={cardVariants}
      initial="hidden"
      animate="show"
      className="bg-primary text-primary-foreground rounded-2xl p-4 sm:p-6 shadow-md relative overflow-hidden"
    >
        <div className="absolute -top-8 -right-8 opacity-[0.07]">
          <MapPin className="w-44 h-44" />
        </div>
        <div className="relative z-10">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <Badge
              variant="secondary"
              className="bg-white/20 text-white hover:bg-white/30 border-none text-xs font-medium"
            >
              {data.budgetStyle} Style
            </Badge>
            <span className="flex items-center gap-1 text-xs bg-black/10 px-2.5 py-1 rounded-full">
              <CalendarDays className="w-3 h-3" /> {format(data.startDate, "MMM d, yyyy")} &mdash; {data.tripLength} days
            </span>
            <span className="flex items-center gap-1 text-xs bg-black/10 px-2.5 py-1 rounded-full">
              <Users className="w-3 h-3" /> {data.travelers} traveler{data.travelers > 1 ? "s" : ""}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold tracking-tight">{toTitleCase(data.destination)}</h1>
        </div>
    </motion.div>
  );

  const budgetNode: ReactNode = (
    <Section id="budget" title="Budget Overview" icon={Target} defaultOpen>
          <div className="flex justify-between items-end mb-3">
            <div>
              <p className="text-xs text-muted-foreground mb-0.5">
                {showShare ? "Your Estimated Share" : "Total Trip Cost"}
              </p>
              <p className="text-2xl sm:text-3xl font-bold font-serif text-foreground tabular-nums">
                {fmt(per(stats.totalCost))}
              </p>
              {groupNote(stats.totalCost) && (
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {groupNote(stats.totalCost)}
                </p>
              )}
              {data.emergencyBuffer > 0 && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  includes {fmt(per(stats.bufferAmount))} buffer ({data.emergencyBuffer}%)
                </p>
              )}
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground mb-0.5">Left to Save</p>
              <p className="text-2xl sm:text-3xl font-bold font-serif text-primary tabular-nums">
                {fmt(per(stats.remainingNeeded))}
              </p>
            </div>
          </div>
          <div className="mb-2">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-medium text-foreground">{savingsProgress.toFixed(0)}% funded</span>
              <span className="text-muted-foreground tabular-nums">
                {fmt(per(data.amountSaved))} saved so far
              </span>
            </div>
            <Progress value={savingsProgress} className="h-2.5" />
          </div>
          <div className="mt-3 bg-muted rounded-xl p-3">
            <p className="text-xs font-medium text-muted-foreground mb-2">
              Daily Spending Budget
              <span className="font-normal ml-1">(food, transit, activities &amp; shopping)</span>
            </p>
            <div>
              <p className="text-xs text-muted-foreground mb-0.5">
                {showShare || data.travelers === 1 ? "Per person" : "Full group"}
              </p>
              <p className="text-xl font-bold text-foreground tabular-nums">
                {fmt(
                  showShare || data.travelers === 1
                    ? stats.dailyAllowancePerPerson
                    : stats.dailyAllowance,
                )}
                <span className="text-xs font-normal text-muted-foreground">/day</span>
              </p>
              {data.travelers > 1 && (
                <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                  {showShare
                    ? `${fmt(stats.dailyAllowance)}/day total for ${data.travelers} travelers`
                    : `~${fmt(stats.dailyAllowancePerPerson)}/day per traveler`}
                </p>
              )}
            </div>
          </div>
    </Section>
  );

  const progressNode: ReactNode = (
    <Section id="progress" title="Trip Progress" icon={TrendingUp} defaultOpen>

          {/* 4-stat grid */}
          <div className="grid grid-cols-2 gap-2 mb-3">
            <div className="bg-muted/40 rounded-xl p-3">
              <p className="text-xs text-muted-foreground mb-0.5">
                {showShare ? "Your Share" : "Total Trip Cost"}
              </p>
              <p className="text-base font-bold tabular-nums text-foreground">
                {fmt(per(stats.totalCost))}
              </p>
              {groupNote(stats.totalCost) && (
                <p className="text-[10px] text-muted-foreground mt-0.5 tabular-nums">
                  {groupNote(stats.totalCost)}
                </p>
              )}
            </div>
            <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3">
              <p className="text-xs text-emerald-700 mb-0.5">
                {showShare ? "Your Paid" : "Already Paid"}
              </p>
              <p className="text-base font-bold tabular-nums text-emerald-700">
                {fmt(per(stats.totalPaid))}
              </p>
              {showShare && data.travelers > 1 && stats.totalPaid > 0 && (
                <p className="text-[10px] text-emerald-700/70 mt-0.5 tabular-nums">
                  {fmt(stats.totalPaid)} group
                </p>
              )}
            </div>
            <div className="bg-muted/40 rounded-xl p-3">
              <p className="text-xs text-muted-foreground mb-0.5">
                {showShare ? "Your Remaining" : "Remaining Balance"}
              </p>
              <p className="text-base font-bold tabular-nums text-foreground">
                {fmt(per(stats.totalCost - stats.totalPaid))}
              </p>
              {showShare && data.travelers > 1 && (
                <p className="text-[10px] text-muted-foreground mt-0.5 tabular-nums">
                  {fmt(stats.totalCost - stats.totalPaid)} group
                </p>
              )}
            </div>
            <div className="bg-primary/5 border border-primary/15 rounded-xl p-3">
              <p className="text-xs text-primary mb-0.5">% Paid</p>
              <p className="text-base font-bold tabular-nums text-primary">{paidPct.toFixed(0)}%</p>
            </div>
          </div>

          {/* Overall payment progress bar */}
          <Progress value={paidPct} className="h-2 mb-4" />

          {/* Per-category rows */}
          <div className="space-y-3">
            {stats.categoryProgress.map(cat => {
              const isFullyPaid = cat.pct >= 100;
              const notStarted = cat.paid === 0;
              return (
                <div key={cat.name}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="text-xs font-medium text-foreground truncate">{cat.name}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 ml-2">
                      {isFullyPaid ? (
                        <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
                          <CheckCircle className="w-3 h-3" /> Fully Paid
                        </span>
                      ) : notStarted ? (
                        <span className="text-xs text-muted-foreground">Not started</span>
                      ) : (
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {fmt(per(cat.paid))} / {fmt(per(cat.total))} &mdash; {cat.pct.toFixed(0)}% Paid
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${cat.pct}%`,
                        backgroundColor: isFullyPaid ? "#10b981" : cat.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {stats.totalPaid === 0 && (
            <p className="text-xs text-muted-foreground text-center mt-3 italic">
              Open the form on the Home tab and expand "Payments Made" to log what you've already paid.
            </p>
          )}
    </Section>
  );

  const savingsPlanNode: ReactNode = (
    <motion.div variants={cardVariants} initial="hidden" animate="show" className="bg-card rounded-2xl p-4 sm:p-5 shadow-sm border border-border">
          <h3 className="text-sm font-semibold flex items-center gap-2 mb-3 text-foreground">
            <PiggyBank className="w-4 h-4 text-primary" /> Savings Plan
          </h3>
          {stats.remainingNeeded <= 0 ? (
            <div className="flex items-center gap-3 p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
              <CheckCircle className="w-8 h-8 text-emerald-600 shrink-0" />
              <div>
                <p className="font-semibold text-emerald-800">Fully Funded</p>
                <p className="text-sm text-emerald-700">You have already saved enough for this trip.</p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-3 p-3 bg-primary/5 border border-primary/15 rounded-xl">
                <Clock className="w-6 h-6 text-primary shrink-0" />
                <div>
                  <p className="text-sm font-medium text-foreground">{stats.monthsUntil} months away</p>
                  <p className="text-xs text-muted-foreground">{stats.daysUntil} days until departure</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Monthly", value: stats.monthlySavings },
                  { label: "Weekly", value: stats.weeklySavings },
                  { label: "Daily", value: stats.dailySavings },
                ].map(({ label, value }) => (
                  <div key={label} className="text-center p-3 border border-border rounded-xl">
                    <p className="text-xs text-muted-foreground mb-1">{label}</p>
                    <p className="font-bold text-sm text-foreground tabular-nums">
                      {fmt(per(value))}
                    </p>
                    {showShare && data.travelers > 1 && (
                      <p className="text-[9px] text-muted-foreground/80 mt-0.5 tabular-nums">
                        {fmt(value)} group
                      </p>
                    )}
                  </div>
                ))}
              </div>
              {/* Written summary */}
              <div className="p-3 bg-muted rounded-xl text-sm text-muted-foreground leading-relaxed">
                {showShare ? "To cover your share of " : "To cover your remaining "}
                <span className="font-semibold text-foreground tabular-nums">
                  {fmt(per(stats.remainingNeeded))}
                </span>{" "}
                by {format(data.startDate, "MMMM d, yyyy")}, you need to save{" "}
                <span className="font-semibold text-foreground tabular-nums">
                  {fmt(per(stats.monthlySavings))}/month
                </span>
                ,{" "}
                <span className="font-semibold text-foreground tabular-nums">
                  {fmt(per(stats.weeklySavings))}/week
                </span>
                , or{" "}
                <span className="font-semibold text-foreground tabular-nums">
                  {fmt(per(stats.dailySavings))}/day
                </span>
                .
                {showShare && data.travelers > 1 && (
                  <span className="block text-xs text-muted-foreground/80 mt-1 tabular-nums">
                    Group total: {fmt(stats.remainingNeeded)} at{" "}
                    {fmt(stats.monthlySavings)}/month split across {data.travelers}{" "}
                    travelers.
                  </span>
                )}
              </div>
            </div>
          )}
    </motion.div>
  );

  const savingsTrackerNode: ReactNode = (
    <SavingsTracker
      tripId={savedTripId}
      isPremium={entitlements.hasFullAccess}
      totalCost={stats.totalCost}
      travelers={data.travelers}
      startDate={data.startDate}
      largestCategoryName={stats.expenseCategories[0]?.name ?? null}
    />
  );

  const costBreakdownNode: ReactNode = (
    <Section id="cost-breakdown" title="Cost Breakdown" icon={Wallet}>
          <CostBreakdownBody
            expenseCategories={stats.expenseCategories}
            baseCost={stats.baseCost}
            bufferAmount={stats.bufferAmount}
            emergencyBuffer={data.emergencyBuffer}
            travelers={data.travelers}
            totalCost={stats.totalCost}
            per={per}
            showShare={showShare}
          />
    </Section>
  );

  const timelineNode: ReactNode = (
    <Section id="timeline" title="Booking Timeline" icon={CalendarDays}>
          <div className="relative">
            <div className="absolute left-4 top-2 bottom-2 w-px bg-border" />
            <div className="space-y-3">
              {stats.bookingTimeline.map((milestone, i) => {
                const Icon = milestone.paid ? CheckCircle : (timelineMilestoneIcon[milestone.type] || CalendarDays);
                const past = isPast(milestone.date);
                return (
                  <div key={i} className="flex items-start gap-4 relative">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border-2 z-10 ${
                        milestone.paid
                          ? "bg-emerald-50 border-emerald-400 text-emerald-600"
                          : past
                          ? "bg-muted border-border text-muted-foreground"
                          : "bg-primary border-primary text-primary-foreground"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="pt-1 pb-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className={`text-sm font-semibold ${
                          milestone.paid
                            ? "text-emerald-700"
                            : past
                            ? "text-muted-foreground"
                            : "text-foreground"
                        }`}>
                          {milestone.label}
                        </p>
                        {milestone.paid && (
                          <span className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                            Paid
                          </span>
                        )}
                        {!milestone.paid && past && (
                          <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded">past</span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">{milestone.description}</p>
                      {!milestone.paid && (
                        <p className={`text-xs font-medium mt-0.5 ${past ? "text-muted-foreground" : "text-primary"}`}>
                          {format(milestone.date, "MMMM d, yyyy")}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
    </Section>
  );

  void savedTripId;

  const sectionNodes: Record<DashboardSectionKey, ReactNode> = {
    "hero": heroNode,
    "budget": budgetNode,
    "progress": progressNode,
    "savings-plan": savingsPlanNode,
    "savings-tracker": savingsTrackerNode,
    "cost-breakdown": costBreakdownNode,
    "timeline": timelineNode,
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
  bufferAmount,
  emergencyBuffer,
  travelers,
  totalCost,
  per,
  showShare,
}: {
  expenseCategories: CostCategory[];
  baseCost: number;
  bufferAmount: number;
  emergencyBuffer: number;
  travelers: number;
  totalCost: number;
  per: (n: number) => number;
  showShare: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const totalForPct = baseCost || 1;
  // Sort by value desc so the donut, summary, and list all tell the same
  // story (biggest spend first). Then surface only the top three until the
  // user opts into the full list — this is the core of the redesign.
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
            {showShare ? "Your total" : "All-in total"}
          </p>
          <p className="text-lg font-bold text-foreground tabular-nums leading-tight">
            {fmt(per(totalCost))}
          </p>
        </div>
      </div>

      {/* Summary stat cards */}
      <div className="grid grid-cols-3 gap-2 mt-2 mb-3">
        <SummaryStat
          label="Largest"
          value={top?.name ?? "—"}
          hint={
            top
              ? `${Math.round((top.value / totalForPct) * 100)}% of base`
              : undefined
          }
          accent={top?.color}
        />
        <SummaryStat
          label="Categories"
          value={String(sorted.length)}
          hint="line items"
        />
        <SummaryStat
          label={showShare ? "Your base" : "Base total"}
          value={fmt(per(baseCost))}
          hint={
            bufferAmount > 0 ? `+${emergencyBuffer}% buffer` : "no buffer"
          }
        />
      </div>

      {/* Compact, sorted category list */}
      <div className="rounded-xl border border-border overflow-hidden">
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
                <p className="text-[10px] text-muted-foreground tabular-nums mt-1 truncate">
                  {cat.formula}
                  {showShare && travelers > 1 && (
                    <span className="ml-1 text-muted-foreground/70">
                      · {fmt(cat.value)} group
                    </span>
                  )}
                </p>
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
        {/* Base Total — always visible */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-muted/40 border-t border-border">
          <p className="text-sm font-semibold text-foreground">
            {showShare ? "Your Base Share" : "Base Total"}
          </p>
          <div className="text-right">
            <p className="text-sm font-bold text-foreground tabular-nums">
              {fmt(per(baseCost))}
            </p>
            {showShare && travelers > 1 && (
              <p className="text-[10px] text-muted-foreground tabular-nums">
                {fmt(baseCost)} group
              </p>
            )}
          </div>
        </div>
        {/* Buffer — always visible when set */}
        {bufferAmount > 0 && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-muted/20 border-t border-border">
            <p className="text-sm text-muted-foreground inline-flex items-center gap-1.5 min-w-0">
              <span className="truncate">Emergency Buffer</span>
              <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded font-medium shrink-0">
                {emergencyBuffer}%
              </span>
            </p>
            <p className="text-sm text-muted-foreground tabular-nums">
              +{fmt(per(bufferAmount))}
            </p>
          </div>
        )}
      </div>
    </>
  );
}

function SummaryStat({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: string;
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
