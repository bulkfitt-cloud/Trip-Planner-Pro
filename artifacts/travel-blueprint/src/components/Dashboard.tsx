import { useState, type ReactNode } from "react";
import { TripFormData } from "@/lib/schema";
import { calculateTripFinances, RealityCheck } from "@/lib/calculations";
import { TripSummary } from "./TripSummary";
import { ExportPDFButton } from "./ExportPDFButton";
import { PremiumLockedFeatures } from "./PremiumLockedFeatures";
import { SavingsTracker } from "./SavingsTracker";
import { PaidExpensesTracker } from "./PaidExpensesTracker";
import { SplitPlanner } from "./SplitPlanner";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useCostView, perTraveler } from "@/lib/costView";
import { CostViewToggle } from "./CostViewToggle";
import { Section } from "./Section";
import { SectionNav } from "./SectionNav";
import { format, isPast } from "date-fns";
import { motion } from "framer-motion";
import {
  Download,
  CalendarDays,
  MapPin,
  Users,
  Wallet,
  CheckCircle,
  Clock,
  PiggyBank,
  Target,
  AlertTriangle,
  TrendingUp,
  Plane,
  Hotel,
  ListChecks,
  CreditCard,
  Eye,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { MilestoneTimeline } from "@/components/MilestoneTimeline";
import { InTripExpenseTracker } from "@/components/InTripExpenseTracker";

export type DashboardSectionKey =
  | "header-bar"
  | "hero"
  | "section-nav"
  | "budget"
  | "progress"
  | "paid-tracker"
  | "savings-plan"
  | "savings-tracker"
  | "split-planner"
  | "afford"
  | "cost-breakdown"
  | "timeline"
  | "milestones"
  | "in-trip-tracker"
  | "premium-locked"
  | "summary";

const DEFAULT_DASHBOARD_SECTIONS: DashboardSectionKey[] = [
  "header-bar",
  "hero",
  "section-nav",
  "budget",
  "progress",
  "paid-tracker",
  "savings-plan",
  "savings-tracker",
  "split-planner",
  "afford",
  "cost-breakdown",
  "timeline",
  "premium-locked",
  "summary",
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

const realityMeta: Record<
  RealityCheck,
  { label: string; color: string; bg: string; border: string; icon: typeof CheckCircle; description: (m: number) => string }
> = {
  funded: {
    label: "Fully Funded",
    color: "text-emerald-700",
    bg: "bg-emerald-50",
    border: "border-emerald-200",
    icon: CheckCircle,
    description: () => "You have already saved enough for this trip. You're good to go.",
  },
  affordable: {
    label: "Affordable",
    color: "text-emerald-700",
    bg: "bg-emerald-50",
    border: "border-emerald-200",
    icon: TrendingUp,
    description: (m) =>
      `At ${fmt(m)}/month, this trip fits comfortably within a typical savings plan. Keep it up and you'll be departure-ready ahead of schedule.`,
  },
  stretch: {
    label: "Stretch Budget",
    color: "text-amber-700",
    bg: "bg-amber-50",
    border: "border-amber-200",
    icon: AlertTriangle,
    description: (m) =>
      `Saving ${fmt(m)}/month is doable but will require consistent effort. Consider trimming a cost category or extending your timeline.`,
  },
  high_pressure: {
    label: "High Pressure",
    color: "text-red-700",
    bg: "bg-red-50",
    border: "border-red-200",
    icon: AlertTriangle,
    description: (m) =>
      `Reaching ${fmt(m)}/month in savings is a significant commitment. You may want to push the trip date back, reduce costs, or start with a larger lump-sum contribution.`,
  },
};

const timelineMilestoneIcon: Record<string, typeof Plane> = {
  track: Eye,
  book: Plane,
  plan: ListChecks,
  review: CreditCard,
};

export function Dashboard({ data, onUpdateData, savedTripId = null, sections }: DashboardProps) {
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
  const rc = realityMeta[stats.realityCheck];
  const RcIcon = rc.icon;

  const handlePrint = () => window.print();


  const headerBarNode: ReactNode = (
    <div className="flex justify-between items-center gap-3 print:hidden flex-wrap">
      <h2 className="text-xl font-serif font-bold text-foreground">Your Travel Plan</h2>
      <div className="flex items-center gap-2 flex-wrap">
        <CostViewToggle travelers={data.travelers} />
        <Button
          onClick={handlePrint}
          variant="outline"
          size="sm"
          className="gap-2"
          data-testid="button-print"
        >
          <Download className="w-4 h-4" /> Print
        </Button>
        <span id="section-export" className="contents">
          <ExportPDFButton data={data} />
        </span>
      </div>
    </div>
  );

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

  const sectionNavNode: ReactNode = <SectionNav />;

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
              {entitlements.isPremium
                ? 'Use the "Already Paid" tracker below to mark bookings and deposits.'
                : 'Open the form and expand "Payments Made" to track what you\'ve already paid.'}
            </p>
          )}
    </Section>
  );

  const paidTrackerNode: ReactNode = (
    <PaidExpensesTracker
      data={data}
      isPremium={entitlements.isPremium}
      onUpdateData={onUpdateData}
    />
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

  const splitPlannerNode: ReactNode = (
    <SplitPlanner
      tripId={savedTripId}
      isPremium={entitlements.hasFullAccess}
    />
  );

  const affordNode: ReactNode = (
    <motion.div
      variants={cardVariants}
      initial="hidden"
      animate="show"
      className={`rounded-2xl p-5 border ${rc.bg} ${rc.border}`}
    >
          <div className="flex items-start gap-3">
            <RcIcon className={`w-6 h-6 shrink-0 mt-0.5 ${rc.color}`} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <h3 className={`text-sm font-semibold ${rc.color}`}>Can I Afford This?</h3>
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${rc.bg} ${rc.border} ${rc.color}`}>
                  {rc.label}
                </span>
              </div>

              {stats.incomePercent !== null ? (
                <div className="space-y-3">
                  <p className={`text-sm ${rc.color} opacity-90 leading-relaxed`}>
                    {stats.realityCheck === "affordable" &&
                      `Saving ${fmt(per(stats.monthlySavings))}/month is only ${stats.incomePercent.toFixed(1)}% of your income — well within reach without disrupting your regular budget.`}
                    {stats.realityCheck === "stretch" &&
                      `Saving ${fmt(per(stats.monthlySavings))}/month is ${stats.incomePercent.toFixed(1)}% of your income. Achievable with consistent effort, but you'll need to trim other spending categories.`}
                    {stats.realityCheck === "high_pressure" &&
                      `Saving ${fmt(per(stats.monthlySavings))}/month is ${stats.incomePercent.toFixed(1)}% of your income — a significant share of your take-home pay. Consider a longer timeline or lower-cost adjustments.`}
                    {stats.realityCheck === "funded" &&
                      `You've already saved enough. This trip costs ${stats.incomePercent.toFixed(1)}% of one month's income to fund.`}
                  </p>

                  {/* Income percentage bar */}
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className={`font-medium ${rc.color} tabular-nums`}>
                        {fmt(per(stats.monthlySavings))}/month needed
                      </span>
                      <span className={`font-semibold ${rc.color}`}>
                        {stats.incomePercent.toFixed(1)}% of income
                        {showShare && (
                          <span className="ml-1 opacity-70 font-normal">
                            (group)
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="relative h-2.5 rounded-full bg-black/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          stats.realityCheck === "funded" || stats.realityCheck === "affordable"
                            ? "bg-emerald-500"
                            : stats.realityCheck === "stretch"
                            ? "bg-amber-500"
                            : "bg-red-500"
                        }`}
                        style={{ width: `${Math.min(100, stats.incomePercent)}%` }}
                      />
                      {/* threshold markers */}
                      <div className="absolute inset-y-0 left-[10%] w-px bg-black/20" />
                      <div className="absolute inset-y-0 left-[25%] w-px bg-black/20" />
                    </div>
                    <div className="flex text-xs mt-1 text-muted-foreground">
                      <span className="w-[10%]">0</span>
                      <span className="w-[15%] text-center text-emerald-700 font-medium">10%</span>
                      <span className="w-[15%] text-center text-amber-700 font-medium">25%</span>
                      <span className="ml-auto">50%+</span>
                    </div>
                  </div>

                  <p className={`text-xs ${rc.color} opacity-70`}>
                    Under 10% = Affordable &nbsp;·&nbsp; 10–25% = Stretch &nbsp;·&nbsp; Over 25% = High Pressure
                  </p>
                </div>
              ) : (
                <p className={`text-sm ${rc.color} opacity-90 leading-relaxed`}>
                  {rc.description(per(stats.monthlySavings))}
                  <span className="block mt-1.5 opacity-70 text-xs">
                    Add your monthly income above for a more personalised score.
                  </span>
                </p>
              )}
            </div>
          </div>
    </motion.div>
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

  const premiumLockedNode: ReactNode = (
    <PremiumLockedFeatures isPremium={entitlements.isPremium} />
  );

  const summaryNode: ReactNode = <TripSummary data={data} />;

  const sectionNodes: Record<DashboardSectionKey, ReactNode> = {
    "header-bar": headerBarNode,
    "hero": heroNode,
    "section-nav": sectionNavNode,
    "budget": budgetNode,
    "progress": progressNode,
    "paid-tracker": paidTrackerNode,
    "savings-plan": savingsPlanNode,
    "savings-tracker": savingsTrackerNode,
    "split-planner": splitPlannerNode,
    "afford": affordNode,
    "cost-breakdown": costBreakdownNode,
    "timeline": timelineNode,
    "milestones": <MilestoneTimeline data={data} />,
    "in-trip-tracker": (
      <InTripExpenseTracker
        data={data}
        tripId={savedTripId}
        hasFullAccess={entitlements.hasFullAccess}
      />
    ),
    "premium-locked": premiumLockedNode,
    "summary": summaryNode,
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
