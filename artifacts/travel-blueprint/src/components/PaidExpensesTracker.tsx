import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Circle,
  CircleDot,
  Plane,
  Hotel,
  Utensils,
  Car,
  Ticket,
  ShoppingBag,
  Lock,
  Sparkles,
  Wallet,
  ChevronDown,
  ChevronUp,
  X,
  Check,
  Receipt,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUpgradeModal } from "@/lib/upgradeModal";
import { useCostView, perTraveler } from "@/lib/costView";
import { getEffectiveCosts } from "@/lib/calculations";
import type { TripFormData } from "@/lib/schema";

type PaidField =
  | "flightPaid"
  | "lodgingPaid"
  | "foodPaid"
  | "transportationPaid"
  | "activitiesPaid"
  | "shoppingPaid";

type CategoryDef = {
  name: string;
  field: PaidField;
  total: number;
  icon: typeof Plane;
  color: string;
};

type Status = "paid" | "partial" | "unpaid";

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

function statusOf(paid: number, total: number): Status {
  if (total <= 0) return "unpaid";
  if (paid >= total) return "paid";
  if (paid > 0) return "partial";
  return "unpaid";
}

const STATUS_META: Record<
  Status,
  { label: string; cls: string; Icon: typeof Check }
> = {
  paid: {
    label: "Paid",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Icon: CheckCircle2,
  },
  partial: {
    label: "Partial",
    cls: "bg-amber-50 text-amber-800 border-amber-200",
    Icon: CircleDot,
  },
  unpaid: {
    label: "Unpaid",
    cls: "bg-muted text-muted-foreground border-border",
    Icon: Circle,
  },
};

interface Props {
  data: TripFormData;
  isPremium: boolean;
  onUpdateData: (data: TripFormData) => void;
}

export function PaidExpensesTracker({
  data,
  isPremium,
  onUpdateData,
}: Props) {
  const { open: openUpgrade } = useUpgradeModal();

  if (!isPremium) {
    return <UpsellCard onUpgrade={() => openUpgrade("generic")} />;
  }

  const effective = getEffectiveCosts(data);
  const categories: CategoryDef[] = (
    [
      {
        name: "Flights",
        field: "flightPaid" as const,
        total: effective.flights,
        icon: Plane,
        color: "#C16E5A",
      },
      {
        name: "Lodging",
        field: "lodgingPaid" as const,
        total: effective.lodging,
        icon: Hotel,
        color: "#3A7A78",
      },
      {
        name: "Food",
        field: "foodPaid" as const,
        total: effective.food,
        icon: Utensils,
        color: "#C9943A",
      },
      {
        name: "Transportation",
        field: "transportationPaid" as const,
        total: effective.transportation,
        icon: Car,
        color: "#8C6A8C",
      },
      {
        name: "Activities",
        field: "activitiesPaid" as const,
        total: effective.activities,
        icon: Ticket,
        color: "#4A8070",
      },
      {
        name: "Shopping & Misc",
        field: "shoppingPaid" as const,
        total: effective.shopping,
        icon: ShoppingBag,
        color: "#A06050",
      },
    ] as CategoryDef[]
  ).filter((c) => c.total > 0);

  const totalCost = categories.reduce((s, c) => s + c.total, 0);
  const totalPaid = categories.reduce(
    (s, c) => s + Math.min(Number(data[c.field]) || 0, c.total),
    0,
  );
  const remaining = Math.max(0, totalCost - totalPaid);
  const pctPaid = totalCost > 0 ? (totalPaid / totalCost) * 100 : 0;

  const paidCount = categories.filter(
    (c) => statusOf(Number(data[c.field]) || 0, c.total) === "paid",
  ).length;

  function setPaid(field: PaidField, value: number, max: number) {
    const safe = Number.isFinite(value) ? value : 0;
    // Hard-clamp on both bounds and round to cents — defensive even though
    // the inputs already constrain the UI.
    const next = Math.min(
      Math.max(0, max),
      Math.max(0, Math.round(safe * 100) / 100),
    );
    if (Number(data[field]) === next) return;
    onUpdateData({ ...data, [field]: next });
  }

  if (categories.length === 0) {
    return (
      <SectionShell>
        <Header
          paidCount={0}
          totalCount={0}
          totalPaid={0}
          totalCost={0}
          remaining={0}
          pctPaid={0}
          travelers={data.travelers}
        />
        <p className="text-xs text-muted-foreground text-center py-6">
          Add expense estimates above to start tracking payments.
        </p>
      </SectionShell>
    );
  }

  return (
    <SectionShell>
      <Header
        paidCount={paidCount}
        totalCount={categories.length}
        totalPaid={totalPaid}
        totalCost={totalCost}
        remaining={remaining}
        pctPaid={pctPaid}
        travelers={data.travelers}
      />

      <ul className="space-y-2">
        {categories.map((cat) => {
          const paid = Math.min(Number(data[cat.field]) || 0, cat.total);
          const status = statusOf(paid, cat.total);
          return (
            <CategoryRow
              key={cat.field}
              cat={cat}
              paid={paid}
              status={status}
              onChange={(v) => setPaid(cat.field, v, cat.total)}
              travelers={data.travelers}
            />
          );
        })}
      </ul>
    </SectionShell>
  );
}

/* ----------------------- subcomponents ----------------------- */

function SectionShell({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-card rounded-2xl p-4 sm:p-5 shadow-sm border border-border print:hidden"
      data-testid="card-paid-expenses-tracker"
    >
      {children}
    </motion.div>
  );
}

function Header({
  paidCount,
  totalCount,
  totalPaid,
  totalCost,
  remaining,
  pctPaid,
  travelers,
}: {
  paidCount: number;
  totalCount: number;
  totalPaid: number;
  totalCost: number;
  remaining: number;
  pctPaid: number;
  travelers: number;
}) {
  const { mode: costMode } = useCostView();
  const showShare = costMode === "individual" && travelers > 1;
  const per = (n: number) => perTraveler(n, travelers, costMode);
  return (
    <>
      <div className="flex items-end justify-between gap-3 mb-3">
        <div>
          <p className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-1 flex items-center gap-1.5">
            <Receipt className="w-3 h-3 text-primary" />
            Already Paid
          </p>
          <h3 className="text-base font-serif font-bold text-foreground leading-tight">
            Booking & deposits tracker
          </h3>
          {totalCount > 0 && (
            <p className="text-[11px] text-muted-foreground mt-0.5">
              <span className="font-medium text-foreground">
                {paidCount}
              </span>{" "}
              of {totalCount} categories fully paid
            </p>
          )}
        </div>
      </div>

      {/* KPI grid */}
      <div className="grid grid-cols-3 gap-2 mb-3">
        <Kpi
          label={showShare ? "Your paid" : "Paid"}
          value={fmt(per(totalPaid))}
          tone="positive"
        />
        <Kpi
          label={showShare ? "Your remaining" : "Remaining"}
          value={fmt(per(remaining))}
          tone="neutral"
        />
        <Kpi
          label="% Paid"
          value={`${pctPaid.toFixed(0)}%`}
          tone="primary"
        />
      </div>

      {/* Overall bar */}
      <div className="h-2 rounded-full bg-muted overflow-hidden mb-1">
        <motion.div
          className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400"
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(100, pctPaid)}%` }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      <div className="flex justify-between text-[10px] text-muted-foreground mb-4 tabular-nums">
        <span>{fmt(per(totalPaid))} paid</span>
        <span>
          of {fmt(per(totalCost))}
          {showShare && travelers > 1 && (
            <span className="ml-1 text-muted-foreground/70">
              · {fmt(totalCost)} group
            </span>
          )}
        </span>
      </div>
    </>
  );
}

function Kpi({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "positive" | "neutral" | "primary";
}) {
  const cls =
    tone === "positive"
      ? "bg-emerald-50 border-emerald-100 text-emerald-700"
      : tone === "primary"
        ? "bg-primary/5 border-primary/15 text-primary"
        : "bg-muted/40 border-border text-foreground";
  return (
    <div className={`rounded-xl border p-2.5 ${cls}`}>
      <p className="text-[10px] uppercase tracking-wider opacity-80 mb-0.5">
        {label}
      </p>
      <p className="text-sm font-bold tabular-nums leading-tight">{value}</p>
    </div>
  );
}

function CategoryRow({
  cat,
  paid,
  status,
  onChange,
  travelers,
}: {
  cat: CategoryDef;
  paid: number;
  status: Status;
  onChange: (value: number) => void;
  travelers: number;
}) {
  const { mode: costMode } = useCostView();
  const showShare = costMode === "individual" && travelers > 1;
  const per = (n: number) => perTraveler(n, travelers, costMode);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string>(paid > 0 ? String(paid) : "");

  useEffect(() => {
    setDraft(paid > 0 ? String(paid) : "");
  }, [paid]);

  const pct = cat.total > 0 ? Math.min(100, (paid / cat.total) * 100) : 0;
  const remaining = Math.max(0, cat.total - paid);
  const Icon = cat.icon;
  const meta = STATUS_META[status];
  const StatusIcon = meta.Icon;

  function submitPartial() {
    const n = Number(draft);
    if (!Number.isFinite(n) || n < 0) return;
    onChange(Math.min(n, cat.total));
    setOpen(false);
  }

  return (
    <li className="rounded-xl border border-border bg-background overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-3 p-3 text-left hover-elevate active-elevate-2"
        aria-expanded={open}
        data-testid={`row-paid-${cat.field}`}
      >
        <span
          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
          style={{ backgroundColor: `${cat.color}1A`, color: cat.color }}
        >
          <Icon className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-sm font-semibold text-foreground truncate">
              {cat.name}
            </span>
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full border ${meta.cls}`}
            >
              <StatusIcon className="w-3 h-3" />
              {meta.label}
            </span>
          </div>
          <div className="h-1.5 bg-muted rounded-full overflow-hidden mb-1">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${pct}%`,
                backgroundColor: status === "paid" ? "#10b981" : cat.color,
              }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
            <span>
              <span className="text-foreground font-medium">
                {fmt(per(paid))}
              </span>{" "}
              / {fmt(per(cat.total))}
              {showShare && (
                <span className="ml-1 text-muted-foreground/60">
                  · {fmt(cat.total)} group
                </span>
              )}
            </span>
            <span>
              {status === "paid"
                ? "All paid"
                : `${fmt(per(remaining))} remaining`}
            </span>
          </div>
        </div>
        <span className="text-muted-foreground shrink-0">
          {open ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </span>
      </button>

      {open && (
        <div className="border-t border-border bg-muted/30 p-3 space-y-3">
          {showShare && (
            <p className="text-[10px] text-muted-foreground -mt-1">
              Amounts below are entered as group totals.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              size="sm"
              variant={status === "paid" ? "default" : "outline"}
              onClick={() => {
                onChange(cat.total);
                setOpen(false);
              }}
              className="h-9 gap-1.5"
              data-testid={`button-mark-paid-${cat.field}`}
            >
              <Check className="w-3.5 h-3.5" />
              Mark fully paid
            </Button>
            <Button
              type="button"
              size="sm"
              variant={status === "unpaid" ? "default" : "outline"}
              onClick={() => {
                onChange(0);
                setOpen(false);
              }}
              className="h-9 gap-1.5"
              data-testid={`button-mark-unpaid-${cat.field}`}
            >
              <X className="w-3.5 h-3.5" />
              Mark unpaid
            </Button>
          </div>
          <div>
            <Label
              htmlFor={`partial-${cat.field}`}
              className="text-[11px] text-muted-foreground mb-1 block"
            >
              Or enter a partial amount paid
            </Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                  $
                </span>
                <Input
                  id={`partial-${cat.field}`}
                  inputMode="decimal"
                  type="number"
                  min={0}
                  max={cat.total}
                  step="any"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      submitPartial();
                    }
                  }}
                  className="pl-6 h-9"
                  placeholder={`Up to ${fmt(cat.total)}`}
                  data-testid={`input-partial-${cat.field}`}
                />
              </div>
              <Button
                type="button"
                size="sm"
                onClick={submitPartial}
                className="h-9"
                data-testid={`button-save-partial-${cat.field}`}
              >
                Save
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1.5">
              Tracked: {fmtPrecise(paid)} of {fmtPrecise(cat.total)} estimated.
            </p>
          </div>
        </div>
      )}
    </li>
  );
}

function UpsellCard({ onUpgrade }: { onUpgrade: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/5 via-card to-primary/10 p-5 print:hidden"
      data-testid="card-paid-expenses-upsell"
    >
      <div className="flex items-start gap-3 mb-3">
        <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
          <Wallet className="w-5 h-5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary mb-0.5 flex items-center gap-1">
            <Lock className="w-3 h-3" />
            Premium
          </p>
          <h3 className="text-base font-serif font-bold text-foreground">
            Already Paid Tracker
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
            Mark flights, hotel deposits, and activity tickets as paid or
            partial. Your remaining balance, savings goal, and readiness score
            update instantly.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-background/70 p-3 mb-3 opacity-95 space-y-2">
        {[
          { name: "Flights", pct: 100, label: "Paid", paid: "$1,800" },
          { name: "Lodging", pct: 50, label: "Partial", paid: "$700" },
          { name: "Activities", pct: 0, label: "Unpaid", paid: "$0" },
        ].map((r) => (
          <div key={r.name} className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-foreground">{r.name}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full border text-[9px] font-semibold uppercase tracking-wider ${
                  r.pct === 100
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : r.pct > 0
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-muted text-muted-foreground border-border"
                }`}
              >
                {r.label}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${r.pct}%`,
                  backgroundColor: r.pct === 100 ? "#10b981" : "#C9943A",
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <Button
        onClick={onUpgrade}
        className="w-full h-10 gap-1.5 rounded-xl"
        data-testid="button-upgrade-paid-tracker"
      >
        <Sparkles className="w-4 h-4" />
        Unlock with Premium
      </Button>
    </motion.div>
  );
}
