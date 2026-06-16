import { useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  addDays,
  differenceInCalendarDays,
  format,
} from "date-fns";
import {
  ArrowRight,
  CalendarDays,
  Users,
  Wallet,
  User,
  PiggyBank,
  TrendingUp,
  Plus,
  Map,
  DollarSign,
  FileText,
  Plane,
  Scale,
  Loader2,
} from "lucide-react";
import type { TripFormData } from "@/lib/schema";
import { calculateTripFinances, sharingApplies } from "@/lib/calculations";
import {
  useSavingsGoal,
  savingsGoalAmount,
  goalBasisLabel,
} from "@/lib/savingsGoal";
import { SavingForToggle } from "@/components/SavingForToggle";
import { generateAndDownloadBlueprint } from "@/components/ExportPDFButton";
import { fetchTripSavings, type SavingsState } from "@/lib/api";
import { useAuthState } from "@/lib/auth";
import heroImage from "@assets/IMG_5899_1780290410105.png";
import { DestinationImage } from "@/components/DestinationImage";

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

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function firstNameFrom(email: string | undefined): string | null {
  if (!email) return null;
  const local = email.split("@")[0]?.split(/[._-]/)[0] ?? "";
  if (!local || /\d/.test(local)) return null;
  return local.charAt(0).toUpperCase() + local.slice(1).toLowerCase();
}

/**
 * PREMIUM DASHBOARD — the premium user's Home. Surfaces their most-recent
 * saved trip, live savings progress, and quick actions, all driven by the
 * single shared sources of truth (`useActiveTrip` for the trip, the savings
 * query for the live balance, and the savings-goal basis).
 */
export function PremiumDashboard({
  data,
  tripId,
}: {
  data: TripFormData;
  tripId: string;
}) {
  const [, setLocation] = useLocation();
  const { user } = useAuthState();
  const { basis } = useSavingsGoal();
  const [exporting, setExporting] = useState(false);

  const savingsQuery = useQuery<SavingsState>({
    queryKey: ["trip-savings", tripId],
    queryFn: () => fetchTripSavings(tripId),
    enabled: !!tripId,
  });

  const stats = calculateTripFinances(data);
  const split = sharingApplies(data);
  const goal = savingsGoalAmount(stats.totalCost, data.travelers, basis, split);
  const saved = Math.max(
    0,
    savingsQuery.data?.currentAmount ?? data.amountSaved,
  );
  const leftToSave = Math.max(0, goal - saved);
  const pct = goal > 0 ? Math.min(100, (saved / goal) * 100) : 0;
  const goalReached = goal > 0 && saved >= goal;

  const today = new Date();
  const daysToGo = Math.max(0, differenceInCalendarDays(data.startDate, today));
  const monthlyNeeded =
    daysToGo > 0 ? leftToSave / (daysToGo / 30.44) : leftToSave;
  const tripEnd = addDays(data.startDate, Math.max(0, data.tripLength - 1));
  const dateRange = `${format(data.startDate, "MMM d")} – ${format(tripEnd, "MMM d, yyyy")}`;

  const name = firstNameFrom(user?.emailAddresses[0]?.emailAddress);

  const recent = (savingsQuery.data?.entries ?? [])
    .slice()
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .slice(0, 3);

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    try {
      await generateAndDownloadBlueprint(data);
    } catch (err) {
      console.error("PDF export failed", err);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pb-12 pt-5 sm:pt-7">
      {/* Header */}
      <header className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-primary">
            {greeting()}{name ? `, ${name}` : ""}! 👋
          </p>
          <h1 className="mt-1 font-serif text-3xl font-bold tracking-tight text-foreground">
            Here's your trip dashboard
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            All your trip info and savings at a glance.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setLocation("/billing")}
          aria-label="Account"
          className="mt-1 hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary sm:flex"
        >
          {name ? name.charAt(0) : <User className="h-5 w-5" />}
        </button>
      </header>

      <motion.div
        initial="hidden"
        animate="show"
        variants={{
          hidden: { opacity: 0 },
          show: { opacity: 1, transition: { staggerChildren: 0.06 } },
        }}
        className="space-y-4"
      >
        {/* Hero trip card */}
        <motion.button
          type="button"
          onClick={() => setLocation("/plan")}
          variants={cardVariants}
          className="group relative block w-full overflow-hidden rounded-3xl text-left shadow-md"
        >
          <DestinationImage
            destination={data.destination}
            alt={toTitleCase(data.destination)}
            eager
            fallbackSrc={heroImage}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/20" />
          <div className="relative z-10 flex min-h-[180px] flex-col justify-between p-5 text-white sm:min-h-[200px]">
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/80">
                Your Next Trip
              </p>
              <span className="shrink-0 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-foreground">
                {daysToGo} {daysToGo === 1 ? "day" : "days"} to go
              </span>
            </div>
            <div>
              <h2 className="font-serif text-3xl font-bold tracking-tight drop-shadow-sm sm:text-4xl">
                {toTitleCase(data.destination)}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/90">
                <span className="flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4" /> {dateRange}
                </span>
                <span className="flex items-center gap-1.5">
                  <Users className="h-4 w-4" /> {data.travelers} traveler
                  {data.travelers > 1 ? "s" : ""}
                </span>
              </div>
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-foreground transition-transform group-active:scale-95">
                View trip details <ArrowRight className="h-4 w-4" />
              </span>
            </div>
          </div>
        </motion.button>

        {/* Savings Progress */}
        <motion.section
          variants={cardVariants}
          className="rounded-3xl border border-border bg-card p-5 shadow-sm"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-foreground">
              Savings Progress
            </h3>
            {split && (
              <SavingForToggle travelers={data.travelers} size="sm" />
            )}
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-2xl font-bold text-secondary tabular-nums">
                {fmt(saved)}
              </p>
              <p className="text-xs text-muted-foreground">Saved so far</p>
            </div>
            <GoalRing pct={pct} reached={goalReached} />
            <div className="text-right">
              <p className="text-2xl font-bold text-primary tabular-nums">
                {fmt(leftToSave)}
              </p>
              <p className="text-xs text-muted-foreground">Left to save</p>
            </div>
          </div>
          <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-700"
              style={{ width: `${Math.max(pct, 2)}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="font-medium text-foreground tabular-nums">
              {fmt(saved)} saved
            </span>
            <span className="text-muted-foreground tabular-nums">
              {fmt(goal)} goal ({goalBasisLabel(basis)})
            </span>
          </div>
          {goalReached && (
            <p className="mt-3 text-sm font-semibold text-secondary">
              Goal reached 🎉
            </p>
          )}
          <button
            type="button"
            onClick={() => setLocation("/save?log=1")}
            data-testid="button-log-savings"
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" /> Log Savings
          </button>
        </motion.section>

        {/* Trip Overview */}
        <motion.section variants={cardVariants}>
          <h3 className="mb-2 px-1 text-base font-semibold text-foreground">
            Trip Overview
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard
              icon={Wallet}
              tint="--primary"
              label="Total Trip Cost"
              value={fmt(stats.totalCost)}
              sub={data.travelers > 1 ? "Group total" : "All-in"}
            />
            <StatCard
              icon={PiggyBank}
              tint="--chart-2"
              label="Left to Save"
              value={fmt(leftToSave)}
              sub={goalReached ? "Funded" : `${Math.round(pct)}% funded`}
              valueAccent="--chart-2"
            />
            <StatCard
              icon={TrendingUp}
              tint="--secondary"
              label="Monthly Savings Needed"
              value={fmt(monthlyNeeded)}
              sub={goalReached ? "Funded" : "Per month"}
            />
            <StatCard
              icon={CalendarDays}
              tint="--chart-3"
              label="Days Until Trip"
              value={String(daysToGo)}
              sub={daysToGo === 1 ? "day to go" : "days to go"}
            />
          </div>
        </motion.section>

        {/* Quick Actions */}
        <motion.section variants={cardVariants}>
          <h3 className="mb-2 px-1 text-base font-semibold text-foreground">
            Quick Actions
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <QuickAction
              icon={Map}
              tint="--primary"
              label="Continue Planning"
              onClick={() => setLocation("/plan")}
            />
            <QuickAction
              icon={Scale}
              tint="--secondary"
              label="Compare Trips"
              onClick={() => setLocation("/compare")}
            />
            <QuickAction
              icon={DollarSign}
              tint="--chart-2"
              label="Log Savings"
              onClick={() => setLocation("/save?log=1")}
            />
            <QuickAction
              icon={exporting ? Loader2 : FileText}
              tint="--chart-3"
              label="Export PDF"
              onClick={handleExport}
              spinning={exporting}
            />
            <QuickAction
              icon={Plane}
              tint="--primary"
              label="Calculate New Trip"
              onClick={() => setLocation("/calculate?new=1")}
            />
          </div>
        </motion.section>

        {/* Recent Savings */}
        <motion.section
          variants={cardVariants}
          className="rounded-3xl border border-border bg-card p-5 shadow-sm"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-semibold text-foreground">
              Recent Savings
            </h3>
            <button
              type="button"
              onClick={() => setLocation("/save")}
              className="text-xs font-semibold text-primary hover:text-primary/80"
            >
              View all
            </button>
          </div>
          {savingsQuery.isLoading ? (
            <div className="flex justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : recent.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              No savings logged yet.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {recent.map((e) => (
                <li
                  key={e.id}
                  className="flex items-center gap-3 py-2.5"
                  data-testid={`row-recent-saving-${e.id}`}
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                    style={{ backgroundColor: "hsl(var(--secondary) / 0.12)" }}
                  >
                    <DollarSign className="h-4 w-4 text-secondary" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {e.note?.trim() || "Savings deposit"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {format(new Date(e.createdAt), "MMM d, yyyy")}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-secondary tabular-nums">
                    +{fmt(e.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </motion.section>
      </motion.div>
    </div>
  );
}

const cardVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0 },
};

function StatCard({
  icon: Icon,
  tint,
  label,
  value,
  sub,
  valueAccent,
}: {
  icon: typeof Wallet;
  tint: string;
  label: string;
  value: string;
  sub: string;
  valueAccent?: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-3 shadow-sm">
      <span
        className="mb-2 flex h-8 w-8 items-center justify-center rounded-full"
        style={{ backgroundColor: `hsl(var(${tint}) / 0.12)` }}
      >
        <Icon className="h-4 w-4" style={{ color: `hsl(var(${tint}))` }} />
      </span>
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <p
        className="mt-0.5 text-lg font-bold tabular-nums"
        style={{ color: valueAccent ? `hsl(var(${valueAccent}))` : undefined }}
      >
        {value}
      </p>
      <p className="text-[11px] text-muted-foreground">{sub}</p>
    </div>
  );
}

function QuickAction({
  icon: Icon,
  tint,
  label,
  onClick,
  spinning,
}: {
  icon: typeof Map;
  tint: string;
  label: string;
  onClick: () => void;
  spinning?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-card p-3 text-center shadow-sm transition-transform hover:border-primary/40 active:scale-95"
    >
      <span
        className="flex h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: `hsl(var(${tint}) / 0.12)` }}
      >
        <Icon
          className={`h-5 w-5 ${spinning ? "animate-spin" : ""}`}
          style={{ color: `hsl(var(${tint}))` }}
        />
      </span>
      <span className="text-xs font-semibold leading-tight text-foreground">
        {label}
      </span>
    </button>
  );
}

function GoalRing({ pct, reached }: { pct: number; reached: boolean }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const ringColor = reached
    ? "hsl(var(--secondary))"
    : "hsl(var(--primary))";
  return (
    <div
      className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full"
      style={{
        background: `conic-gradient(${ringColor} ${clamped * 3.6}deg, hsl(var(--muted)) 0deg)`,
      }}
    >
      <div className="flex h-[72px] w-[72px] flex-col items-center justify-center rounded-full bg-card text-center">
        <span className="text-lg font-bold text-foreground tabular-nums leading-none">
          {Math.round(clamped)}%
        </span>
        <span className="mt-0.5 text-[10px] text-muted-foreground">
          of goal
        </span>
      </div>
    </div>
  );
}
