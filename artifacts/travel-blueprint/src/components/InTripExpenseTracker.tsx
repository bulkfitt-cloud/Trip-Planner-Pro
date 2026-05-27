import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Receipt,
  Plus,
  Trash2,
  Wallet,
  CalendarDays,
  Loader2,
  Lock,
  PlaneTakeoff,
  CheckCircle2,
} from "lucide-react";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  fetchTripExpenses,
  setTripExpenseTracking,
  logTripExpense,
  deleteTripExpense,
  type TripExpense,
  type TripExpenseCategory,
  type TripExpensesState,
} from "@/lib/api";
import { getEffectiveCosts } from "@/lib/calculations";
import { useUpgradeModal } from "@/lib/upgradeModal";
import type { TripFormData } from "@/lib/schema";

/**
 * In-Trip Expense Tracker.
 *
 * Manual logging only — strictly no banking / deposit / account-linking
 * language. Users add expenses by hand and see how much trip budget remains.
 *
 * Phase-aware:
 *   • before trip   → preview card
 *   • during trip   → live tracker ("Trip Mode is active")
 *   • after trip    → spending summary
 */

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(n)));

const CATEGORIES: { value: TripExpenseCategory; label: string }[] = [
  { value: "food", label: "Food" },
  { value: "transportation", label: "Transportation" },
  { value: "activities", label: "Activities" },
  { value: "shopping", label: "Shopping" },
  { value: "miscellaneous", label: "Miscellaneous" },
];

export type TripPhase = "before" | "during" | "after";

export function computeTripPhase(data: TripFormData): TripPhase {
  const today = new Date();
  const start = data.startDate;
  const end = addDays(start, Math.max(1, data.tripLength));
  if (today < start) return "before";
  if (today >= end) return "after";
  return "during";
}

type Props = {
  data: TripFormData;
  tripId: string | null;
  hasFullAccess: boolean;
};

export function InTripExpenseTracker({ data, tripId, hasFullAccess }: Props) {
  const { open: openUpgrade } = useUpgradeModal();
  const phase = computeTripPhase(data);

  if (!hasFullAccess) {
    return (
      <Shell phase={phase}>
        <div className="rounded-xl border border-dashed border-border bg-muted/30 p-5 text-center">
          <Lock className="w-5 h-5 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm font-semibold text-foreground">
            Trip expense tracking is a Premium feature.
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Log spending during your trip and see what's left.
          </p>
          <Button
            size="sm"
            className="mt-3"
            onClick={() => openUpgrade("generic")}
          >
            Unlock Premium
          </Button>
        </div>
      </Shell>
    );
  }

  if (!tripId) {
    return (
      <Shell phase={phase}>
        <p className="text-sm text-muted-foreground">
          Save this trip first to enable in-trip expense tracking.
        </p>
      </Shell>
    );
  }

  return <Tracker data={data} tripId={tripId} phase={phase} />;
}

function Tracker({
  data,
  tripId,
  phase,
}: {
  data: TripFormData;
  tripId: string;
  phase: TripPhase;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const queryKey = ["trip-expenses", tripId];

  const { data: state, isLoading } = useQuery<TripExpensesState>({
    queryKey,
    queryFn: () => fetchTripExpenses(tripId),
    retry: 1,
  });

  const toggleMut = useMutation({
    mutationFn: (enabled: boolean) => setTripExpenseTracking(tripId, enabled),
    onSuccess: (s) => qc.setQueryData(queryKey, s),
    onError: (e: Error) =>
      toast({ title: "Couldn't update", description: e.message, variant: "destructive" }),
  });

  const logMut = useMutation({
    mutationFn: (input: Parameters<typeof logTripExpense>[1]) =>
      logTripExpense(tripId, input),
    onSuccess: (s) => qc.setQueryData(queryKey, s),
    onError: (e: Error) =>
      toast({ title: "Couldn't add expense", description: e.message, variant: "destructive" }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteTripExpense(tripId, id),
    onSuccess: (s) => qc.setQueryData(queryKey, s),
    onError: (e: Error) =>
      toast({ title: "Couldn't remove expense", description: e.message, variant: "destructive" }),
  });

  if (isLoading || !state) {
    return (
      <Shell phase={phase}>
        <div className="flex items-center justify-center py-6 text-muted-foreground gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading…
        </div>
      </Shell>
    );
  }

  // Not yet enabled → opt-in card
  if (!state.enabled) {
    return (
      <Shell phase={phase}>
        <div className="rounded-xl border border-border bg-background p-5">
          <div className="flex items-start gap-3">
            <div className="shrink-0 w-9 h-9 rounded-full bg-primary/10 text-primary grid place-items-center">
              <Receipt className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="font-serif font-bold text-base text-foreground">
                {phase === "before"
                  ? "Track your spending during the trip"
                  : phase === "during"
                    ? "Start tracking your spending"
                    : "Log what you spent on this trip"}
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                Add expenses by hand as you go. See how much budget you have
                left and your safe daily spend. Everything here is manual —
                you log it, we track it.
              </p>
              <Button
                size="sm"
                className="mt-3"
                onClick={() => toggleMut.mutate(true)}
                disabled={toggleMut.isPending}
              >
                {toggleMut.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                ) : (
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                )}
                Enable Trip Expense Tracking
              </Button>
            </div>
          </div>
        </div>
      </Shell>
    );
  }

  return (
    <Shell phase={phase}>
      <ActiveTracker
        data={data}
        phase={phase}
        state={state}
        onLog={(input) => logMut.mutate(input)}
        onDelete={(id) => deleteMut.mutate(id)}
        onDisable={() => toggleMut.mutate(false)}
        busy={logMut.isPending || deleteMut.isPending}
      />
    </Shell>
  );
}

function ActiveTracker({
  data,
  phase,
  state,
  onLog,
  onDelete,
  onDisable,
  busy,
}: {
  data: TripFormData;
  phase: TripPhase;
  state: TripExpensesState;
  onLog: (input: {
    amount: number;
    category: TripExpenseCategory;
    note?: string;
    spentOn?: string;
  }) => void;
  onDelete: (id: string) => void;
  onDisable: () => void;
  busy: boolean;
}) {
  // --- Budget math ---
  const costs = useMemo(() => getEffectiveCosts(data), [data]);
  // "Trip spending budget" = the things you actually spend on while traveling
  // (flights + lodging are usually pre-paid).
  const categoryBudgets: Record<TripExpenseCategory, number> = {
    food: costs.food,
    transportation: costs.transportation,
    activities: costs.activities,
    shopping: costs.shopping,
    miscellaneous: 0, // unbudgeted bucket — anything not in the plan
  };
  const totalBudget =
    costs.food + costs.transportation + costs.activities + costs.shopping;

  // --- Spent so far per category + total ---
  const spentByCategory = useMemo(() => {
    const acc: Record<TripExpenseCategory, number> = {
      food: 0,
      transportation: 0,
      activities: 0,
      shopping: 0,
      miscellaneous: 0,
    };
    for (const e of state.expenses) {
      acc[e.category] = (acc[e.category] ?? 0) + e.amount;
    }
    return acc;
  }, [state.expenses]);
  const totalSpent =
    spentByCategory.food +
    spentByCategory.transportation +
    spentByCategory.activities +
    spentByCategory.shopping +
    spentByCategory.miscellaneous;
  const remaining = Math.max(0, totalBudget - totalSpent);

  // --- Days left + safe daily spend ---
  const today = new Date();
  const tripEnd = addDays(data.startDate, Math.max(1, data.tripLength));
  const daysLeft = Math.max(
    0,
    differenceInCalendarDays(tripEnd, today),
  );
  const daysIn = Math.max(
    0,
    Math.min(data.tripLength, differenceInCalendarDays(today, data.startDate) + 1),
  );
  const safeDaily = daysLeft > 0 ? remaining / daysLeft : 0;

  return (
    <div>
      <PhaseBanner phase={phase} daysLeft={daysLeft} daysIn={daysIn} />

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
        <Kpi
          icon={Wallet}
          label="Trip budget"
          value={fmt(totalBudget)}
          hint="Planned spend"
        />
        <Kpi
          icon={Receipt}
          label="Spent"
          value={fmt(totalSpent)}
          hint={`${state.expenses.length} item${state.expenses.length === 1 ? "" : "s"}`}
        />
        <Kpi
          icon={CheckCircle2}
          label="Remaining"
          value={fmt(remaining)}
          hint={phase === "after" ? "Trip ended" : `${daysLeft}d left`}
        />
        <Kpi
          icon={CalendarDays}
          label="Safe daily"
          value={daysLeft > 0 && remaining > 0 ? fmt(safeDaily) : "—"}
          hint={daysLeft > 0 ? `over ${daysLeft}d` : "Trip ended"}
        />
      </div>

      {phase === "during" && daysLeft > 0 && (
        <p className="text-xs text-muted-foreground mt-3 leading-relaxed">
          You have <span className="font-semibold text-foreground">{fmt(remaining)}</span>{" "}
          left for the remaining {daysLeft} day{daysLeft === 1 ? "" : "s"}.{" "}
          Safe daily spend:{" "}
          <span className="font-semibold text-foreground">{fmt(safeDaily)}/day</span>.
        </p>
      )}

      {/* Category progress */}
      <div className="mt-5 space-y-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          By category
        </p>
        {CATEGORIES.map((c) => (
          <CategoryRow
            key={c.value}
            label={c.label}
            spent={spentByCategory[c.value]}
            budget={categoryBudgets[c.value]}
          />
        ))}
      </div>

      {/* Add expense form */}
      <AddExpenseForm onSubmit={onLog} busy={busy} />

      {/* Recent expenses */}
      {state.expenses.length > 0 && (
        <div className="mt-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground mb-2">
            Recent
          </p>
          <ul className="divide-y divide-border rounded-xl border border-border bg-background overflow-hidden">
            {state.expenses.slice(0, 12).map((e) => (
              <ExpenseRow
                key={e.id}
                expense={e}
                onDelete={() => onDelete(e.id)}
                disabled={busy}
              />
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={onDisable}
          className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
        >
          Turn off tracking
        </button>
      </div>
    </div>
  );
}

function PhaseBanner({
  phase,
  daysLeft,
  daysIn,
}: {
  phase: TripPhase;
  daysLeft: number;
  daysIn: number;
}) {
  if (phase === "during") {
    return (
      <div className="rounded-xl bg-primary/10 border border-primary/20 px-3 py-2 flex items-center gap-2 text-sm">
        <PlaneTakeoff className="w-4 h-4 text-primary shrink-0" />
        <span className="text-foreground">
          <strong className="font-semibold">Trip Mode is active.</strong>
          {daysIn > 0 && (
            <span className="text-muted-foreground"> Day {daysIn} of your trip.</span>
          )}
        </span>
      </div>
    );
  }
  if (phase === "after") {
    return (
      <div className="rounded-xl bg-muted/40 border border-border px-3 py-2 flex items-center gap-2 text-sm">
        <CheckCircle2 className="w-4 h-4 text-muted-foreground shrink-0" />
        <span className="text-muted-foreground">Trip spending summary.</span>
      </div>
    );
  }
  return (
    <div className="rounded-xl bg-muted/30 border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">
      Your trip hasn't started yet. You can pre-log any expenses you've already paid.
    </div>
  );
}

function CategoryRow({
  label,
  spent,
  budget,
}: {
  label: string;
  spent: number;
  budget: number;
}) {
  const hasBudget = budget > 0;
  const pct = hasBudget ? Math.min(100, (spent / budget) * 100) : 0;
  const over = hasBudget && spent > budget;
  const barCls = over
    ? "bg-amber-500"
    : pct >= 80
      ? "bg-primary"
      : "bg-primary/70";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-xs tabular-nums text-muted-foreground">
          <span className={over ? "font-semibold text-amber-700" : "font-semibold text-foreground"}>
            {fmt(spent)}
          </span>
          {hasBudget ? <> / {fmt(budget)}</> : <> spent</>}
        </p>
      </div>
      {hasBudget ? (
        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
          <motion.div
            className={`h-full rounded-full ${barCls}`}
            initial={{ width: 0 }}
            animate={{ width: `${over ? 100 : pct}%` }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>
      ) : (
        <div className="h-1.5 rounded-full bg-muted/40" />
      )}
    </div>
  );
}

function AddExpenseForm({
  onSubmit,
  busy,
}: {
  onSubmit: (input: {
    amount: number;
    category: TripExpenseCategory;
    note?: string;
    spentOn?: string;
  }) => void;
  busy: boolean;
}) {
  // Local calendar date in YYYY-MM-DD (avoids UTC drift from toISOString()).
  const today = (() => {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  })();
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<TripExpenseCategory>("food");
  const [note, setNote] = useState("");
  const [spentOn, setSpentOn] = useState(today);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) return;
    onSubmit({
      amount: n,
      category,
      note: note.trim() || undefined,
      spentOn,
    });
    setAmount("");
    setNote("");
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-5 rounded-xl border border-border bg-background p-3 space-y-2.5"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        Add expense
      </p>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label htmlFor="exp-amount" className="text-xs">
            Amount
          </Label>
          <Input
            id="exp-amount"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="exp-cat" className="text-xs">
            Category
          </Label>
          <select
            id="exp-cat"
            value={category}
            onChange={(e) => setCategory(e.target.value as TripExpenseCategory)}
            className="mt-1 w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label htmlFor="exp-date" className="text-xs">
            Date
          </Label>
          <Input
            id="exp-date"
            type="date"
            value={spentOn}
            onChange={(e) => setSpentOn(e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="exp-note" className="text-xs">
            Note (optional)
          </Label>
          <Input
            id="exp-note"
            type="text"
            placeholder="Lunch, taxi…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="mt-1"
            maxLength={120}
          />
        </div>
      </div>
      <Button
        type="submit"
        size="sm"
        className="w-full mt-1"
        disabled={busy || !amount || Number(amount) <= 0}
      >
        {busy ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
        ) : (
          <Plus className="w-3.5 h-3.5 mr-1.5" />
        )}
        Log spending
      </Button>
    </form>
  );
}

function ExpenseRow({
  expense,
  onDelete,
  disabled,
}: {
  expense: TripExpense;
  onDelete: () => void;
  disabled: boolean;
}) {
  const catLabel =
    CATEGORIES.find((c) => c.value === expense.category)?.label ??
    expense.category;
  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground truncate">
          {catLabel}
          {expense.note && (
            <span className="text-muted-foreground font-normal">
              {" "}
              · {expense.note}
            </span>
          )}
        </p>
        <p className="text-[11px] text-muted-foreground">
          {format(new Date(`${expense.spentOn}T00:00:00`), "MMM d")}
        </p>
      </div>
      <p className="text-sm font-semibold tabular-nums text-foreground">
        {fmt(expense.amount)}
      </p>
      <button
        type="button"
        onClick={onDelete}
        disabled={disabled}
        className="text-muted-foreground hover:text-destructive p-1 rounded-md disabled:opacity-40"
        aria-label="Remove expense"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </li>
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
      <p className="text-sm font-bold text-foreground leading-tight tabular-nums">
        {value}
      </p>
      {hint && (
        <p className="text-[10px] text-muted-foreground mt-0.5">{hint}</p>
      )}
    </div>
  );
}

function Shell({
  phase,
  children,
}: {
  phase: TripPhase;
  children: React.ReactNode;
}) {
  const title =
    phase === "before"
      ? "Trip Expense Tracker"
      : phase === "during"
        ? "Trip Mode"
        : "Trip Spending Summary";
  return (
    <section className="bg-card rounded-2xl p-4 sm:p-5 shadow-sm border border-border print:hidden">
      <header className="mb-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground flex items-center gap-1.5">
          <Receipt className="w-3 h-3" />
          {phase === "before"
            ? "Preview"
            : phase === "during"
              ? "Live"
              : "Summary"}
        </p>
        <h3 className="font-serif font-bold text-lg text-foreground mt-0.5">
          {title}
        </h3>
      </header>
      {children}
    </section>
  );
}
