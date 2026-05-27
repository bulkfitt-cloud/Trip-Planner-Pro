import { useMemo } from "react";
import { motion } from "framer-motion";
import { format, differenceInDays, subMonths } from "date-fns";
import {
  Plane,
  MapPin,
  CalendarClock,
  CheckCircle2,
  Circle,
} from "lucide-react";
import type { TripFormData } from "@/lib/schema";
import { getEffectiveCosts } from "@/lib/calculations";

/**
 * Two-milestone savings roadmap.
 *
 * M1 — Flight + Stay fund (deadline 2 months before trip).
 * M2 — Full Trip fund     (deadline = trip start date).
 *
 * Each milestone shows the amount left to save, the deadline, and the
 * monthly / weekly / daily savings targets needed to hit it. A small,
 * contextual checklist lives under each one (no giant task page).
 *
 * Important: this is manual tracking only. We never imply real deposits
 * or banking transfers — language is "save", "track", "log".
 */

interface Props {
  data: TripFormData;
}

const fmtMoney = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(Math.max(0, n));

type Milestone = {
  id: "m1" | "m2";
  icon: typeof Plane;
  eyebrow: string;
  title: string;
  blurb: string;
  amount: number;
  deadline: Date;
  monthly: number;
  weekly: number;
  daily: number;
  isPast: boolean;
  isFunded: boolean;
  checklist: string[];
};

function computeTargets(
  amount: number,
  deadline: Date,
): { monthly: number; weekly: number; daily: number; daysLeft: number } {
  const today = new Date();
  const daysLeft = Math.max(0, differenceInDays(deadline, today));
  if (amount <= 0 || daysLeft <= 0) {
    return { monthly: 0, weekly: 0, daily: 0, daysLeft };
  }
  const daily = amount / daysLeft;
  const weekly = daily * 7;
  const monthly = daily * 30;
  return { monthly, weekly, daily, daysLeft };
}

export function MilestoneTimeline({ data }: Props) {
  const milestones = useMemo<Milestone[]>(() => {
    const costs = getEffectiveCosts(data);
    const today = new Date();

    // --- M1: Flight + Stay ---
    const flightsPaid = Math.min(data.flightPaid ?? 0, costs.flights);
    const lodgingPaid = Math.min(data.lodgingPaid ?? 0, costs.lodging);
    const m1Total = costs.flights + costs.lodging;
    const m1Paid = flightsPaid + lodgingPaid;
    // M1 saved = portion of amountSaved allocated to flight+stay (proportional)
    // For simplicity we treat amountSaved as funding M1 first, then M2.
    const savedTowardM1 = Math.min(data.amountSaved, Math.max(0, m1Total - m1Paid));
    const m1Remaining = Math.max(0, m1Total - m1Paid - savedTowardM1);
    const m1Deadline = subMonths(data.startDate, 2);
    const m1Targets = computeTargets(m1Remaining, m1Deadline);

    // --- M2: Full trip (everything else + buffer) ---
    const foodPaid = Math.min(data.foodPaid ?? 0, costs.food);
    const transPaid = Math.min(data.transportationPaid ?? 0, costs.transportation);
    const activPaid = Math.min(data.activitiesPaid ?? 0, costs.activities);
    const shopPaid = Math.min(data.shoppingPaid ?? 0, costs.shopping);
    const m2Base =
      costs.food + costs.transportation + costs.activities + costs.shopping;
    const bufferAmount = (m1Total + m2Base) * (data.emergencyBuffer / 100);
    const m2Total = m2Base + bufferAmount;
    const m2VendorPaid = foodPaid + transPaid + activPaid + shopPaid;
    const savedTowardM2 = Math.max(
      0,
      data.amountSaved - (m1Total - m1Paid),
    );
    const m2Remaining = Math.max(0, m2Total - m2VendorPaid - savedTowardM2);
    const m2Deadline = data.startDate;
    const m2Targets = computeTargets(m2Remaining, m2Deadline);

    return [
      {
        id: "m1" as const,
        icon: Plane,
        eyebrow: "Milestone 1",
        title: "Flight + Stay fund",
        blurb:
          m1Remaining > 0
            ? `Save ${fmtMoney(m1Remaining)} by ${format(m1Deadline, "MMM d")} to lock in your flights and lodging.`
            : "Flights and lodging are fully funded — nicely done.",
        amount: m1Remaining,
        deadline: m1Deadline,
        monthly: m1Targets.monthly,
        weekly: m1Targets.weekly,
        daily: m1Targets.daily,
        isPast: m1Deadline.getTime() < today.getTime(),
        isFunded: m1Remaining <= 0,
        checklist: [
          "Set flight price alerts",
          "Check passport expiration",
          "Book flights",
          "Book lodging",
        ],
      },
      {
        id: "m2" as const,
        icon: MapPin,
        eyebrow: "Milestone 2",
        title: "Full trip fund",
        blurb:
          m2Remaining > 0
            ? `Save your remaining ${fmtMoney(m2Remaining)} by ${format(m2Deadline, "MMM d")} for the rest of your trip.`
            : "You're fully funded for the entire trip.",
        amount: m2Remaining,
        deadline: m2Deadline,
        monthly: m2Targets.monthly,
        weekly: m2Targets.weekly,
        daily: m2Targets.daily,
        isPast: m2Deadline.getTime() < today.getTime(),
        isFunded: m2Remaining <= 0,
        checklist: [
          "Confirm reservations",
          "Download airline apps",
          "Download offline maps",
          "Prepare travel documents",
          "Start packing",
        ],
      },
    ];
  }, [data]);

  return (
    <section className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
      <header className="px-5 pt-5 pb-3 border-b border-border/60">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          <CalendarClock className="w-3.5 h-3.5" />
          Savings roadmap
        </div>
        <h3 className="font-serif font-bold text-xl text-foreground mt-1">
          Your two milestones
        </h3>
        <p className="text-sm text-muted-foreground mt-1">
          Hit Milestone 1 to lock in the trip. Hit Milestone 2 to fully fund it.
        </p>
      </header>

      <ol className="relative">
        {milestones.map((m, idx) => (
          <MilestoneRow key={m.id} milestone={m} isLast={idx === milestones.length - 1} />
        ))}
      </ol>
    </section>
  );
}

function MilestoneRow({
  milestone,
  isLast,
}: {
  milestone: Milestone;
  isLast: boolean;
}) {
  const Icon = milestone.icon;
  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="px-5 py-5 border-b border-border/60 last:border-b-0 relative"
    >
      {/* Vertical connector */}
      {!isLast && (
        <span
          aria-hidden
          className="absolute left-[34px] top-14 bottom-0 w-px bg-border/70"
        />
      )}

      <div className="flex items-start gap-4">
        <div
          className={`shrink-0 w-10 h-10 rounded-full grid place-items-center ${
            milestone.isFunded
              ? "bg-emerald-50 text-emerald-700"
              : milestone.isPast
                ? "bg-amber-50 text-amber-700"
                : "bg-primary/10 text-primary"
          }`}
        >
          {milestone.isFunded ? (
            <CheckCircle2 className="w-5 h-5" />
          ) : (
            <Icon className="w-5 h-5" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {milestone.eyebrow}
            {milestone.isFunded && (
              <span className="ml-2 text-emerald-700">Funded</span>
            )}
            {!milestone.isFunded && milestone.isPast && (
              <span className="ml-2 text-amber-700">Deadline passed</span>
            )}
          </p>
          <h4 className="font-serif font-bold text-lg text-foreground leading-tight">
            {milestone.title}
          </h4>
          <p className="text-sm text-muted-foreground mt-1">
            {milestone.blurb}
          </p>

          {!milestone.isFunded && (
            <div className="mt-3 grid grid-cols-3 gap-2">
              <TargetCell label="Monthly" value={milestone.monthly} />
              <TargetCell label="Weekly" value={milestone.weekly} />
              <TargetCell label="Daily" value={milestone.daily} />
            </div>
          )}

          {/* Mini contextual checklist */}
          <ul className="mt-4 space-y-1.5">
            {milestone.checklist.map((item) => (
              <li
                key={item}
                className="flex items-center gap-2 text-sm text-foreground/80"
              >
                <Circle className="w-3.5 h-3.5 text-muted-foreground/60 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </motion.li>
  );
}

function TargetCell({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border/60 bg-muted/30 px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p className="font-serif font-bold text-base text-foreground leading-tight mt-0.5">
        {fmtMoney(value)}
      </p>
    </div>
  );
}
