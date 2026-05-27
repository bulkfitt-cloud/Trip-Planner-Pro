import { motion } from "framer-motion";
import { format, differenceInDays, subMonths } from "date-fns";
import { Plane, CalendarCheck2, Sparkles, ArrowRight } from "lucide-react";
import type { TripFormData } from "@/lib/schema";
import { getEffectiveCosts } from "@/lib/calculations";
import { useUpgradeModal } from "@/lib/upgradeModal";

/**
 * The free-tier result screen.
 *
 * Free (non-grandfathered) users only get a basic flight-savings calculator.
 * After they tap Calculate, this screen shows:
 *   - destination
 *   - estimated flight cost
 *   - suggested date to have flight money saved
 *   - monthly + weekly savings targets
 * …followed by a premium upgrade CTA.
 *
 * The aesthetic is deliberately calm and minimal — this is the "you did the
 * math, now here's what to do" moment. No dashboards, no widgets.
 */
interface Props {
  data: TripFormData;
  onEdit: () => void;
}

const fmtMoney = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(Math.max(0, n));

export function FreeResultScreen({ data, onEdit }: Props) {
  const costs = getEffectiveCosts(data);
  const flightCost = costs.flights;
  const targetDate = subMonths(data.startDate, 2);
  const today = new Date();
  const daysToTarget = Math.max(1, differenceInDays(targetDate, today));
  const monthly = (flightCost / daysToTarget) * 30;
  const weekly = (flightCost / daysToTarget) * 7;
  const { open: openUpgrade } = useUpgradeModal();

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="max-w-xl mx-auto space-y-5 print:hidden"
    >
      <div className="flex items-center justify-between">
        <button
          onClick={onEdit}
          className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
        >
          ← Edit trip details
        </button>
      </div>

      {/* Hero result card */}
      <section className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="px-6 pt-6 pb-5 bg-gradient-to-br from-primary/95 via-primary to-[#0B2540] text-primary-foreground">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary-foreground/70">
            <Plane className="w-3.5 h-3.5" />
            Your flight savings plan
          </div>
          <h1 className="font-serif font-bold text-2xl sm:text-3xl mt-1 leading-tight">
            {data.destination || "Your trip"}
          </h1>
          <p className="text-sm text-primary-foreground/80 mt-1">
            Departing {format(data.startDate, "MMM d, yyyy")}
          </p>
        </div>

        <div className="p-6 space-y-5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Estimated flight cost
            </p>
            <p className="font-serif font-bold text-3xl text-foreground mt-1">
              {fmtMoney(flightCost)}
            </p>
          </div>

          <div className="rounded-xl bg-muted/40 border border-border/60 p-4 flex items-center gap-3">
            <CalendarCheck2 className="w-5 h-5 text-primary shrink-0" />
            <div>
              <p className="text-xs text-muted-foreground">
                Have flight money saved by
              </p>
              <p className="font-serif font-semibold text-foreground text-base">
                {format(targetDate, "MMMM d, yyyy")}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-border/60 px-4 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Monthly target
              </p>
              <p className="font-serif font-bold text-xl text-foreground mt-0.5">
                {fmtMoney(monthly)}
              </p>
            </div>
            <div className="rounded-xl border border-border/60 px-4 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Weekly target
              </p>
              <p className="font-serif font-bold text-xl text-foreground mt-0.5">
                {fmtMoney(weekly)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Upgrade CTA — calm, premium, not spammy */}
      <section className="bg-gradient-to-br from-[#F6F1EB] to-[#EDE3D6] rounded-2xl border border-[#E2D4BF] p-6">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8a6a3a]">
          <Sparkles className="w-3.5 h-3.5" />
          Unlock your full plan
        </div>
        <h2 className="font-serif font-bold text-xl text-foreground mt-1">
          Plan for everything — not just the flight.
        </h2>
        <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
          Premium adds the Flight + Stay milestone, the full trip fund, a live
          savings tracker, saved trips, and PDF export — so you always know
          what to save next and when.
        </p>
        <button
          onClick={() => openUpgrade("generic")}
          className="mt-4 inline-flex items-center gap-2 bg-primary text-primary-foreground font-semibold px-4 py-2.5 rounded-xl shadow-sm hover:bg-primary/90 active:scale-95 transition-all text-sm"
        >
          Unlock your full savings plan
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>
    </motion.div>
  );
}
