import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Loader2,
  Plus,
  ArrowRight,
  CalendarDays,
  Wallet,
  CheckCircle2,
  Circle,
  Clock,
  TrendingUp,
  TrendingDown,
  Minus,
  Sparkles,
  FileText,
  ListChecks,
  PiggyBank,
  PlayCircle,
} from "lucide-react";
import {
  format,
  formatDistanceToNow,
  differenceInDays,
  isAfter,
  startOfDay,
} from "date-fns";
import { BrandIcon } from "@/components/Logo";
import {
  listSavedTrips,
  fetchTripSavings,
  updateTripSavingsPlan,
  type SavedTripRecord,
  type SavingsState,
} from "@/lib/api";
import { useAuthState } from "@/lib/auth";
import { useEntitlements } from "@/hooks/useEntitlements";
import { calculateTripFinances } from "@/lib/calculations";
import { tripFormSchema, type TripFormData } from "@/lib/schema";

// ---------- helpers ----------

function moneyFmt(n: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

function tryDeserialize(raw: Record<string, unknown>): TripFormData | null {
  try {
    return tripFormSchema.parse({
      ...raw,
      startDate: new Date(raw.startDate as string),
    });
  } catch {
    return null;
  }
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "Good evening";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function displayName(emailAddresses: Array<{ emailAddress: string }>): string {
  const email = emailAddresses[0]?.emailAddress ?? "";
  const local = email.split("@")[0] ?? "";
  if (!local) return "traveler";
  // Strip digits/punctuation, take first word, capitalize.
  const cleaned = local.replace(/[._\-+0-9]+/g, " ").trim().split(/\s+/)[0];
  if (!cleaned) return "traveler";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
}

// ---------- primary trip card ----------

function PrimaryTripCard({
  trip,
  parsed,
  savings,
}: {
  trip: SavedTripRecord;
  parsed: TripFormData;
  savings: SavingsState | undefined;
}) {
  const stats = calculateTripFinances(parsed);
  const savedInTracker = savings?.currentAmount ?? 0;
  const totalContributed =
    parsed.amountSaved + stats.totalPaid + savedInTracker;
  const fundedPct =
    stats.totalCost > 0
      ? Math.min(100, Math.round((totalContributed / stats.totalCost) * 100))
      : 0;
  const left = Math.max(0, stats.totalCost - totalContributed);
  const startDate = parsed.startDate;
  const daysAway = Math.max(
    0,
    differenceInDays(startOfDay(startDate), startOfDay(new Date())),
  );
  const isPast = differenceInDays(startOfDay(startDate), startOfDay(new Date())) < 0;

  return (
    <section className="bg-card rounded-3xl border border-border shadow-sm overflow-hidden">
      <div className="bg-gradient-to-br from-primary via-primary to-[#0B2540] text-primary-foreground p-5 sm:p-6">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary-foreground/70">
            Your next trip
          </span>
          {!isPast && (
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] bg-white/15 text-primary-foreground px-2 py-1 rounded-full">
              {daysAway === 0 ? "Today" : `${daysAway} days away`}
            </span>
          )}
        </div>
        <h2 className="font-serif font-bold text-2xl sm:text-3xl leading-tight">
          {trip.destination}
        </h2>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-primary-foreground/80">
          <span className="flex items-center gap-1.5">
            <CalendarDays className="w-3.5 h-3.5" />
            {format(startDate, "MMM d, yyyy")}
          </span>
          <span className="flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5" />
            {moneyFmt(stats.totalCost)} total
          </span>
        </div>
      </div>

      <div className="p-5 sm:p-6">
        <div className="flex items-baseline justify-between mb-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Funding progress
          </span>
          <span className="text-base font-bold text-foreground">
            {fundedPct}%
          </span>
        </div>
        <div className="h-2.5 bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-primary transition-[width] duration-500"
            style={{ width: `${fundedPct}%` }}
          />
        </div>
        <div className="mt-3 flex items-baseline justify-between text-xs">
          <span className="text-muted-foreground">
            {moneyFmt(totalContributed)} saved
          </span>
          <span className="text-foreground font-semibold">
            {left > 0 ? `${moneyFmt(left)} left` : "Fully funded"}
          </span>
        </div>

        <div className="mt-5 flex flex-col sm:flex-row gap-2">
          <Link
            href={`/?trip=${encodeURIComponent(trip.id)}`}
            className="flex-1 inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-semibold px-4 py-2.5 rounded-xl hover:bg-primary/90 active:scale-95 transition-all text-sm"
          >
            <PlayCircle className="w-4 h-4" />
            Open trip overview
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

// ---------- today's travel progress (hero snapshot) ----------

function TravelProgressCard({
  trip,
  parsed,
  savings,
  nextAction,
}: {
  trip: SavedTripRecord;
  parsed: TripFormData;
  savings: SavingsState | undefined;
  nextAction: ActionItem | null;
}) {
  const stats = calculateTripFinances(parsed);
  const savedInTracker = savings?.currentAmount ?? 0;
  const totalContributed =
    parsed.amountSaved + stats.totalPaid + savedInTracker;
  const fundedPct =
    stats.totalCost > 0
      ? Math.min(100, Math.round((totalContributed / stats.totalCost) * 100))
      : 0;
  const left = Math.max(0, stats.totalCost - totalContributed);
  const dayDelta = differenceInDays(
    startOfDay(parsed.startDate),
    startOfDay(new Date()),
  );
  const isPast = dayDelta < 0;
  const isToday = dayDelta === 0;
  const days = Math.max(0, dayDelta);

  // Pace status — "fully funded" wins over pace classification so the
  // taxonomy reads deterministically.
  let statusLabel = "Set a pace";
  let statusClass = "bg-white/15 text-primary-foreground";
  let StatusIcon = Minus;
  if (fundedPct >= 100) {
    statusLabel = "Fully funded";
    statusClass = "bg-emerald-400/25 text-emerald-50";
    StatusIcon = CheckCircle2;
  } else if (
    savings?.monthlyContribution &&
    savings.monthlyContribution > 0 &&
    savings.startedAt
  ) {
    const startedAt = new Date(savings.startedAt);
    const monthsElapsed = Math.max(
      0,
      differenceInDays(new Date(), startedAt) / 30,
    );
    const expected = savings.monthlyContribution * monthsElapsed;
    const ratio = expected > 0 ? (savings.currentAmount ?? 0) / expected : 1;
    if (ratio >= 1.05) {
      statusLabel = "Ahead of pace";
      statusClass = "bg-emerald-400/25 text-emerald-50";
      StatusIcon = TrendingUp;
    } else if (ratio >= 0.9) {
      statusLabel = "On track";
      statusClass = "bg-teal-400/25 text-teal-50";
      StatusIcon = Minus;
    } else {
      statusLabel = "Behind pace";
      statusClass = "bg-amber-400/25 text-amber-50";
      StatusIcon = TrendingDown;
    }
  }

  // Headline sentence — "You're 182 days away from Kyoto."
  // "Today" wins over "past" so same-day trips read correctly even when the
  // start date is stored at midnight (then "past" the moment the clock ticks).
  const headline = isToday
    ? `Today's the day — ${trip.destination}.`
    : isPast
      ? `You're on your trip to ${trip.destination}.`
      : days === 1
        ? `You're 1 day away from ${trip.destination}.`
        : `You're ${days} days away from ${trip.destination}.`;

  return (
    <section className="rounded-3xl border border-primary/20 shadow-md overflow-hidden bg-gradient-to-br from-primary via-primary to-[#0B2540] text-primary-foreground">
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary-foreground/70 mb-1.5">
              Today's travel progress
            </p>
            <h2 className="font-serif font-bold text-xl sm:text-2xl leading-tight">
              {headline}
            </h2>
          </div>
          <span
            className={`shrink-0 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full ${statusClass}`}
          >
            <StatusIcon className="w-3.5 h-3.5" />
            {statusLabel}
          </span>
        </div>

        {/* Stat grid */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-4">
          <div className="bg-white/10 rounded-2xl p-3 sm:p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-primary-foreground/70">
              Days to go
            </p>
            <p className="font-serif font-bold text-2xl sm:text-3xl mt-1 leading-none">
              {isPast ? "—" : days}
            </p>
          </div>
          <div className="bg-white/10 rounded-2xl p-3 sm:p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-primary-foreground/70">
              Left to save
            </p>
            <p className="font-serif font-bold text-2xl sm:text-3xl mt-1 leading-none">
              {left > 0 ? moneyFmt(left) : "$0"}
            </p>
          </div>
          <div className="bg-white/10 rounded-2xl p-3 sm:p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-primary-foreground/70">
              Funded
            </p>
            <p className="font-serif font-bold text-2xl sm:text-3xl mt-1 leading-none">
              {fundedPct}%
            </p>
          </div>
        </div>

        {/* Funding bar */}
        <div className="h-1.5 bg-white/15 rounded-full overflow-hidden mb-4">
          <div
            className="h-full bg-white transition-[width] duration-500"
            style={{ width: `${fundedPct}%` }}
          />
        </div>

        {/* Next-up callout */}
        {nextAction && (
          <div className="flex items-start gap-3 bg-white/10 rounded-2xl p-3 sm:p-4">
            <div className="shrink-0 w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-primary-foreground" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-primary-foreground/70">
                Next up
              </p>
              <p className="text-sm font-semibold leading-snug mt-0.5">
                {nextAction.text}
              </p>
              {nextAction.hint && (
                <p className="text-xs text-primary-foreground/70 mt-0.5">
                  {nextAction.hint}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

// ---------- today's actions ----------

type ActionItem = {
  id: string;
  text: string;
  hint?: string;
  done: boolean;
};

function deriveTodaysActions(
  parsed: TripFormData,
  savings: SavingsState | undefined,
): ActionItem[] {
  const items: ActionItem[] = [];
  const today = new Date();
  const days = Math.max(0, differenceInDays(parsed.startDate, today));
  const stats = calculateTripFinances(parsed);

  // 1. Monthly savings contribution reminder
  if (savings && savings.monthlyContribution > 0) {
    const lastEntry = savings.entries[0]?.createdAt
      ? new Date(savings.entries[0].createdAt)
      : null;
    const daysSinceLast = lastEntry
      ? differenceInDays(today, lastEntry)
      : 999;
    const due = daysSinceLast >= 25;
    items.push({
      id: "save-monthly",
      text: `Add this month's savings (${moneyFmt(savings.monthlyContribution)})`,
      hint: lastEntry
        ? `Last added ${formatDistanceToNow(lastEntry)} ago`
        : "No contributions logged yet",
      done: !due && lastEntry !== null,
    });
  } else if (stats.remainingNeeded > 0 && days > 30) {
    items.push({
      id: "setup-savings",
      text: "Set up your savings tracker",
      hint: `${moneyFmt(stats.monthlySavings)}/month to stay on pace`,
      done: false,
    });
  }

  // 2. Book flights
  const flightsPaid = (parsed.flightPaid ?? 0) > 0;
  if (!flightsPaid && days <= 120 && days > 14) {
    items.push({
      id: "book-flights",
      text: "Book your flights",
      hint: "Prices are typically lowest 2–4 months out",
      done: false,
    });
  }

  // 3. Book lodging
  const lodgingPaid = (parsed.lodgingPaid ?? 0) > 0;
  if (!lodgingPaid && days <= 90 && days > 14) {
    items.push({
      id: "book-lodging",
      text: "Book your lodging",
      hint: "Secure your stay before peak rates kick in",
      done: false,
    });
  }

  // 4. Near-trip prep
  if (days <= 14 && days > 7) {
    items.push({
      id: "confirm-reservations",
      text: "Confirm all reservations",
      hint: "Re-check flights, hotels, and any tours",
      done: false,
    });
  }
  if (days <= 7 && days > 0) {
    items.push({
      id: "download-airline",
      text: "Download your airline app",
      hint: "For boarding passes and gate updates",
      done: false,
    });
    items.push({
      id: "offline-maps",
      text: "Download offline maps",
      hint: `Save ${parsed.destination} for offline use`,
      done: false,
    });
  }

  // Always end with one open-ended habit prompt if list is short
  if (items.length === 0) {
    items.push({
      id: "review-budget",
      text: "Review your trip budget",
      hint: "Check costs, paid amounts, and savings pace",
      done: false,
    });
  }

  return items.slice(0, 4);
}

function TodaysActionsCard({
  actions,
  tripId,
}: {
  actions: ActionItem[];
  tripId: string;
}) {
  return (
    <section className="bg-card rounded-3xl border border-border shadow-sm p-5 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-serif font-bold text-lg text-foreground">
          Today's action items
        </h3>
        <Link
          href={`/?trip=${encodeURIComponent(tripId)}#checklists`}
          className="text-xs font-semibold text-primary hover:underline"
        >
          View all
        </Link>
      </div>
      <ul className="space-y-2.5">
        {actions.map((a) => (
          <li
            key={a.id}
            className="flex items-start gap-3 p-3 bg-muted/40 rounded-xl"
          >
            {a.done ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <Circle className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <p
                className={`text-sm font-medium ${
                  a.done
                    ? "text-muted-foreground line-through"
                    : "text-foreground"
                }`}
              >
                {a.text}
              </p>
              {a.hint && (
                <p className="text-xs text-muted-foreground mt-0.5">{a.hint}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- savings summary ----------

function SavingsSummaryCard({
  trip,
  parsed,
  savings,
}: {
  trip: SavedTripRecord;
  parsed: TripFormData;
  savings: SavingsState | undefined;
}) {
  const stats = calculateTripFinances(parsed);
  const monthly = savings?.monthlyContribution ?? 0;
  const target = savings?.targetAmount ?? stats.totalCost;
  const current = savings?.currentAmount ?? 0;
  const isSetup = monthly > 0 && !!savings?.startedAt;

  // Status: ahead / on-track / behind
  let statusLabel = "Tracker not set up";
  let statusIcon = <Minus className="w-4 h-4" />;
  let statusClass = "bg-muted text-muted-foreground";

  if (isSetup) {
    const startedAt = new Date(savings!.startedAt!);
    const monthsElapsed = Math.max(
      0,
      differenceInDays(new Date(), startedAt) / 30,
    );
    const expected = monthly * monthsElapsed;
    const ratio = expected > 0 ? current / expected : 1;
    if (ratio >= 1.05) {
      statusLabel = "Ahead of pace";
      statusIcon = <TrendingUp className="w-4 h-4" />;
      statusClass = "bg-emerald-100 text-emerald-700";
    } else if (ratio >= 0.9) {
      statusLabel = "On track";
      statusIcon = <Minus className="w-4 h-4" />;
      statusClass = "bg-teal-100 text-teal-700";
    } else {
      statusLabel = "Behind pace";
      statusIcon = <TrendingDown className="w-4 h-4" />;
      statusClass = "bg-amber-100 text-amber-700";
    }
  }

  const recent = (savings?.entries ?? []).slice(0, 3);

  return (
    <section className="bg-card rounded-3xl border border-border shadow-sm p-5 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-serif font-bold text-lg text-foreground">
          Savings tracker
        </h3>
        <span
          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full ${statusClass}`}
        >
          {statusIcon}
          {statusLabel}
        </span>
      </div>

      {!isSetup ? (
        <SavingsTrackerSetup trip={trip} parsed={parsed} stats={stats} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="bg-muted/40 rounded-xl p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Monthly goal
              </p>
              <p className="text-lg font-bold text-foreground mt-0.5">
                {moneyFmt(monthly)}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Recommended {moneyFmt(Math.round(stats.monthlySavings))}/mo
              </p>
            </div>
            <div className="bg-muted/40 rounded-xl p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Saved so far
              </p>
              <p className="text-lg font-bold text-foreground mt-0.5">
                {moneyFmt(current)}
                <span className="text-xs font-normal text-muted-foreground ml-1">
                  / {moneyFmt(target)}
                </span>
              </p>
            </div>
          </div>

          {recent.length > 0 && (
            <>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                Recent contributions
              </p>
              <ul className="space-y-1.5 mb-4">
                {recent.map((e) => (
                  <li
                    key={e.id}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-foreground">
                      +{moneyFmt(e.amount)}
                      {e.note && (
                        <span className="text-muted-foreground font-normal ml-2">
                          · {e.note}
                        </span>
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(e.createdAt))} ago
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          <Link
            href={`/?trip=${encodeURIComponent(trip.id)}#savings`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            <Plus className="w-3.5 h-3.5" />
            Add a contribution
          </Link>
        </>
      )}
    </section>
  );
}

// Empty-state setup form for the savings tracker. Asks the user what they can
// realistically save per month, compares it against the recommended pace, and
// shows a plain-language outcome ("you'll fund this 19 days early" or "you
// may need an extra $120/month to stay on track").
function SavingsTrackerSetup({
  trip,
  parsed,
  stats,
}: {
  trip: SavedTripRecord;
  parsed: TripFormData;
  stats: ReturnType<typeof calculateTripFinances>;
}) {
  const queryClient = useQueryClient();
  const recommended = Math.max(0, Math.round(stats.monthlySavings));
  const [input, setInput] = useState<string>(
    recommended > 0 ? String(recommended) : "",
  );
  const [submitError, setSubmitError] = useState<string | null>(null);

  const value = Number(input);
  const valid = Number.isFinite(value) && value > 0;

  // Project the outcome of the user's chosen monthly contribution against the
  // recommended pace and the trip's departure date.
  const projection = useMemo(() => {
    if (!valid || stats.remainingNeeded <= 0) return null;
    const daysToFund = (stats.remainingNeeded / value) * 30;
    const departureDays = stats.daysUntil;
    const delta = Math.round(departureDays - daysToFund);
    const shortfall = Math.max(0, recommended - value);
    if (delta >= 7) {
      return {
        tone: "good" as const,
        headline: `At this pace, you'll fully fund your trip ${delta} days early.`,
        hint:
          shortfall === 0
            ? "You're matching the recommended monthly pace."
            : `You're ahead of the recommended ${moneyFmt(recommended)}/mo.`,
      };
    }
    if (delta >= -3) {
      return {
        tone: "ok" as const,
        headline: "At this pace, you'll arrive right on time.",
        hint: `Recommended pace is ${moneyFmt(recommended)}/mo.`,
      };
    }
    return {
      tone: "warn" as const,
      headline:
        shortfall > 0
          ? `You may need an extra ${moneyFmt(shortfall)}/month to stay on track.`
          : `At this pace, you'll be short by departure day.`,
      hint: `Recommended pace is ${moneyFmt(recommended)}/mo.`,
    };
  }, [valid, value, stats.remainingNeeded, stats.daysUntil, recommended]);

  const mutation = useMutation({
    mutationFn: () =>
      updateTripSavingsPlan(trip.id, {
        monthlyContribution: value,
        targetAmount: Math.round(stats.totalCost),
      }),
    onSuccess: () => {
      setSubmitError(null);
      queryClient.invalidateQueries({ queryKey: ["trip-savings", trip.id] });
    },
    onError: (err) => {
      setSubmitError(
        err instanceof Error ? err.message : "Couldn't save. Please try again.",
      );
    },
  });

  const toneClass =
    projection?.tone === "good"
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : projection?.tone === "warn"
        ? "bg-amber-50 text-amber-800 border-amber-200"
        : "bg-teal-50 text-teal-800 border-teal-200";

  return (
    <div>
      <div className="flex items-start gap-3 mb-4">
        <div className="shrink-0 w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
          <PiggyBank className="w-5 h-5 text-primary" />
        </div>
        <div className="flex-1">
          <p className="font-serif font-semibold text-base text-foreground leading-snug">
            How much can you realistically save each month?
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            We'll compare it to the pace your trip needs.
          </p>
        </div>
      </div>

      <label
        htmlFor={`tracker-monthly-${trip.id}`}
        className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5"
      >
        Your monthly contribution
      </label>
      <div className="relative mb-2">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
          $
        </span>
        <input
          id={`tracker-monthly-${trip.id}`}
          type="number"
          inputMode="numeric"
          min={1}
          step={10}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={recommended > 0 ? String(recommended) : "200"}
          className="w-full pl-7 pr-3 py-2.5 rounded-xl border border-input bg-background text-foreground text-base focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        Recommended pace:{" "}
        <span className="font-semibold text-foreground">
          {recommended > 0 ? `${moneyFmt(recommended)}/mo` : "—"}
        </span>{" "}
        across {stats.monthsUntil > 0 ? stats.monthsUntil : "<1"} month
        {stats.monthsUntil === 1 ? "" : "s"}.
      </p>

      {projection && (
        <div className={`rounded-2xl border p-3 mb-4 ${toneClass}`}>
          <p className="text-sm font-semibold leading-snug">
            {projection.headline}
          </p>
          <p className="text-xs mt-0.5 opacity-80">{projection.hint}</p>
        </div>
      )}

      {submitError && (
        <p className="text-xs text-destructive mb-3">{submitError}</p>
      )}

      <button
        type="button"
        disabled={!valid || mutation.isPending}
        onClick={() => mutation.mutate()}
        className="w-full inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-semibold px-4 py-2.5 rounded-xl hover:bg-primary/90 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 transition-all text-sm"
      >
        {mutation.isPending ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Plus className="w-4 h-4" />
        )}
        Start tracking
      </button>
    </div>
  );
}

// ---------- upcoming timeline ----------

function UpcomingTimelineCard({
  parsed,
  tripId,
}: {
  parsed: TripFormData;
  tripId: string;
}) {
  const stats = calculateTripFinances(parsed);
  const today = new Date();
  const upcoming = stats.bookingTimeline
    .filter((m) => isAfter(m.date, today) && !m.paid)
    .slice(0, 4);

  if (upcoming.length === 0) {
    return (
      <section className="bg-card rounded-3xl border border-border shadow-sm p-5 sm:p-6">
        <h3 className="font-serif font-bold text-lg text-foreground mb-2">
          Upcoming reminders
        </h3>
        <p className="text-sm text-muted-foreground">
          You're all caught up on planning milestones — nice work.
        </p>
      </section>
    );
  }

  return (
    <section className="bg-card rounded-3xl border border-border shadow-sm p-5 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-serif font-bold text-lg text-foreground">
          Upcoming reminders
        </h3>
        <Link
          href={`/?trip=${encodeURIComponent(tripId)}#timeline`}
          className="text-xs font-semibold text-primary hover:underline"
        >
          View timeline
        </Link>
      </div>
      <ol className="space-y-3">
        {upcoming.map((m, i) => {
          const days = differenceInDays(m.date, today);
          return (
            <li key={i} className="flex items-start gap-3">
              <div className="shrink-0 w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  {m.label}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {format(m.date, "MMM d")} ·{" "}
                  {days <= 0
                    ? "today"
                    : `in ${days} day${days === 1 ? "" : "s"}`}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ---------- your trips ----------

function YourTripsStrip({ trips }: { trips: SavedTripRecord[] }) {
  return (
    <section className="bg-card rounded-3xl border border-border shadow-sm p-5 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-serif font-bold text-lg text-foreground">
          Your trips
        </h3>
        <Link
          href="/trips"
          className="text-xs font-semibold text-primary hover:underline"
        >
          See all
        </Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {trips.slice(0, 4).map((t) => {
          const parsed = tryDeserialize(t.data);
          const stats = parsed ? calculateTripFinances(parsed) : null;
          const fundedPct =
            stats && stats.totalCost > 0
              ? Math.min(
                  100,
                  Math.round(
                    ((parsed!.amountSaved + stats.totalPaid) /
                      stats.totalCost) *
                      100,
                  ),
                )
              : 0;
          const startDate = t.start_date ? new Date(t.start_date) : null;
          return (
            <Link
              key={t.id}
              href={`/?trip=${encodeURIComponent(t.id)}`}
              className="group flex flex-col gap-2 p-4 bg-muted/40 hover:bg-muted/60 rounded-2xl transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-sm text-foreground line-clamp-1">
                  {t.destination}
                </p>
                <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary shrink-0" />
              </div>
              {startDate && (
                <p className="text-[11px] text-muted-foreground">
                  {format(startDate, "MMM d, yyyy")}
                </p>
              )}
              <div className="flex items-center gap-2">
                <div className="flex-1 h-1.5 bg-background rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary"
                    style={{ width: `${fundedPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-semibold text-muted-foreground">
                  {fundedPct}%
                </span>
              </div>
            </Link>
          );
        })}
        <Link
          href="/?new=1"
          className="flex items-center justify-center gap-2 p-4 border-2 border-dashed border-border rounded-2xl text-sm font-semibold text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Plan a new trip
        </Link>
      </div>
    </section>
  );
}

// ---------- quick actions ----------

function QuickActionsCard({ tripId }: { tripId: string }) {
  // Anchor IDs match Home.tsx's hash router:
  //   #checklists       → opens Checklists tab
  //   #savings          → scrolls to section-savings-tracker
  //   #export           → scrolls to section-export
  const tripPath = `/?trip=${encodeURIComponent(tripId)}`;
  const actions = [
    { label: "Continue planning", icon: PlayCircle, href: tripPath },
    { label: "Add savings", icon: PiggyBank, href: `${tripPath}#savings` },
    {
      label: "Open checklist",
      icon: ListChecks,
      href: `${tripPath}#checklists`,
    },
    { label: "Export PDF", icon: FileText, href: `${tripPath}#export` },
  ];
  return (
    <section className="bg-card rounded-3xl border border-border shadow-sm p-5 sm:p-6">
      <h3 className="font-serif font-bold text-lg text-foreground mb-4">
        Quick actions
      </h3>
      <div className="grid grid-cols-2 gap-2.5">
        {actions.map((a) => (
          <Link
            key={a.label}
            href={a.href}
            className="flex flex-col items-start gap-2 p-3.5 bg-muted/40 hover:bg-primary/5 rounded-2xl transition-colors group"
          >
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
              <a.icon className="w-4 h-4" />
            </div>
            <span className="text-sm font-semibold text-foreground">
              {a.label}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

// ---------- page ----------

export default function PremiumDashboardPage() {
  const [, setLocation] = useLocation();
  const { isSignedIn, isLoaded, user } = useAuthState();
  const { entitlements, loaded: entLoaded } = useEntitlements();

  // Redirect non-signed-in users to sign-in.
  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      setLocation("/sign-in?redirect=/home");
    }
  }, [isLoaded, isSignedIn, setLocation]);

  // Free users (non-grandfathered) shouldn't be here — send them to the planner.
  useEffect(() => {
    if (entLoaded && !entitlements.hasFullAccess) {
      setLocation("/");
    }
  }, [entLoaded, entitlements.hasFullAccess, setLocation]);

  const tripsQuery = useQuery({
    queryKey: ["saved-trips"],
    queryFn: listSavedTrips,
    enabled: isLoaded && !!isSignedIn,
  });

  const trips = tripsQuery.data?.trips ?? [];
  // Primary trip = the most recently updated one (API already returns sorted,
  // but we sort defensively).
  const primary = useMemo<SavedTripRecord | null>(() => {
    if (trips.length === 0) return null;
    return [...trips].sort(
      (a, b) =>
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
    )[0];
  }, [trips]);

  const parsedPrimary = useMemo(
    () => (primary ? tryDeserialize(primary.data) : null),
    [primary],
  );

  const savingsQuery = useQuery({
    queryKey: ["trip-savings", primary?.id],
    queryFn: () => fetchTripSavings(primary!.id),
    enabled: !!primary,
  });

  const isReady =
    isLoaded && entLoaded && !tripsQuery.isLoading && entitlements.hasFullAccess;

  if (!isReady) {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  const name = user ? displayName(user.emailAddresses) : "traveler";

  // Empty state: no saved trips yet.
  if (!primary || !parsedPrimary) {
    return (
      <div className="min-h-screen bg-background">
        <header className="bg-gradient-to-br from-primary via-primary to-[#0B2540] text-primary-foreground px-4 sm:px-6 py-8 sm:py-10">
          <div className="max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-2 mb-3">
              <BrandIcon size={26} pinColor="#F6F1EB" pinDotColor="#C96B43" />
              <p className="text-sm font-serif font-bold tracking-tight">
                MyTravelPal
              </p>
            </div>
            <h1 className="font-serif font-bold text-3xl sm:text-4xl tracking-tight">
              {greeting()}, {name}.
            </h1>
            <p className="text-primary-foreground/80 mt-2">
              Your dashboard is ready — plan your first trip to get started.
            </p>
          </div>
        </header>
        <main className="max-w-3xl mx-auto px-4 sm:px-6 mt-6">
          <div className="text-center py-16 px-6 bg-card border border-border rounded-3xl">
            <div className="inline-block p-4 bg-primary/10 rounded-2xl mb-4 text-primary">
              <Sparkles className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-serif font-bold text-foreground">
              No trips planned yet
            </h2>
            <p className="text-sm text-muted-foreground mt-1.5 max-w-sm mx-auto">
              Build a trip blueprint to unlock your personalized dashboard.
            </p>
            <Link
              href="/?new=1"
              className="mt-5 inline-flex items-center gap-2 bg-primary text-primary-foreground font-semibold px-5 py-3 rounded-xl shadow-sm hover:bg-primary/90 active:scale-95 transition-all text-sm"
            >
              <Plus className="w-4 h-4" />
              Plan a trip
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const subline = (() => {
    const days = differenceInDays(parsedPrimary.startDate, new Date());
    if (days <= 0) return `Your ${primary.destination} trip is happening now.`;
    if (days <= 14)
      return `Your ${primary.destination} trip is almost here — ${days} days to go.`;
    return `Your ${primary.destination} trip is coming together.`;
  })();

  const actions = deriveTodaysActions(parsedPrimary, savingsQuery.data);

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header */}
      <header className="bg-gradient-to-br from-primary via-primary to-[#0B2540] text-primary-foreground px-4 sm:px-6 py-8 sm:py-10">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between mb-3">
            <div className="inline-flex items-center gap-2">
              <BrandIcon size={26} pinColor="#F6F1EB" pinDotColor="#C96B43" />
              <p className="text-sm font-serif font-bold tracking-tight">
                MyTravelPal
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/trips"
                className="text-xs text-primary-foreground/75 hover:text-primary-foreground border border-primary-foreground/20 hover:border-primary-foreground/50 px-2.5 py-1 rounded-lg transition-colors"
              >
                My Trips
              </Link>
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] bg-white/15 text-primary-foreground px-2 py-1 rounded-full">
                Premium
              </span>
            </div>
          </div>
          <h1 className="font-serif font-bold text-3xl sm:text-4xl tracking-tight">
            {greeting()}, {name}.
          </h1>
          <p className="text-primary-foreground/80 mt-2 text-sm sm:text-base">
            {subline}
          </p>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 mt-6 space-y-5">
        <TravelProgressCard
          trip={primary}
          parsed={parsedPrimary}
          savings={savingsQuery.data}
          nextAction={actions.find((a) => !a.done) ?? null}
        />
        <PrimaryTripCard
          trip={primary}
          parsed={parsedPrimary}
          savings={savingsQuery.data}
        />
        <TodaysActionsCard actions={actions} tripId={primary.id} />
        <SavingsSummaryCard
          trip={primary}
          parsed={parsedPrimary}
          savings={savingsQuery.data}
        />
        <UpcomingTimelineCard parsed={parsedPrimary} tripId={primary.id} />
        <YourTripsStrip trips={trips} />
        <QuickActionsCard tripId={primary.id} />
      </main>
    </div>
  );
}
