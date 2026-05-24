import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Users,
  UserPlus,
  Plus,
  Trash2,
  Lock,
  Sparkles,
  Loader2,
  ArrowRight,
  Wallet,
  Receipt,
  Scale,
  CheckCircle2,
  X,
  Divide,
  HandCoins,
} from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Section } from "./Section";
import { useUpgradeModal } from "@/lib/upgradeModal";
import {
  fetchTripSplit,
  addSplitTraveler,
  deleteSplitTraveler,
  addSplitExpense,
  deleteSplitExpense,
  type SplitState,
  type SplitExpense,
  type SplitTraveler,
} from "@/lib/api";

// Always show cents — backend math is cent-accurate, so the UI must be too.
// (Earlier whole-dollar rounding made valid sub-dollar settlements look wrong.)
const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);

const fmtPrecise = fmt;

type Props = {
  tripId: string | null;
  isPremium: boolean;
};

export function SplitPlanner({ tripId, isPremium }: Props) {
  const { open: openUpgrade } = useUpgradeModal();
  if (!isPremium) return <UpsellCard onUpgrade={() => openUpgrade("generic")} />;
  if (!tripId) return <SaveFirstCard />;
  return <PlannerInner tripId={tripId} />;
}

function PlannerInner({ tripId }: { tripId: string }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const queryKey = ["trip-split", tripId];

  const { data, isLoading, error } = useQuery<SplitState>({
    queryKey,
    queryFn: () => fetchTripSplit(tripId),
    retry: 1,
  });

  const onErr = (e: Error) =>
    toast({
      title: "Couldn't update split",
      description: e.message.replace(/^API.*?:\s*/, ""),
      variant: "destructive",
    });

  const addTravelerMut = useMutation({
    mutationFn: (name: string) => addSplitTraveler(tripId, name),
    onSuccess: (s) => qc.setQueryData(queryKey, s),
    onError: onErr,
  });
  const deleteTravelerMut = useMutation({
    mutationFn: (tid: string) => deleteSplitTraveler(tripId, tid),
    onSuccess: (s) => qc.setQueryData(queryKey, s),
    onError: onErr,
  });
  const addExpenseMut = useMutation({
    mutationFn: (input: Parameters<typeof addSplitExpense>[1]) =>
      addSplitExpense(tripId, input),
    onSuccess: (s) => qc.setQueryData(queryKey, s),
    onError: onErr,
  });
  const deleteExpenseMut = useMutation({
    mutationFn: (eid: string) => deleteSplitExpense(tripId, eid),
    onSuccess: (s) => qc.setQueryData(queryKey, s),
    onError: onErr,
  });

  if (isLoading) {
    return (
      <Shell>
        <div className="flex items-center justify-center py-8 text-muted-foreground gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading split planner…
        </div>
      </Shell>
    );
  }
  if (error || !data) {
    return (
      <Shell>
        <p className="text-sm text-destructive">
          Couldn't load the split planner. Refresh to try again.
        </p>
      </Shell>
    );
  }

  const { travelers, expenses } = data;
  const totals = computeTotals(travelers, expenses);
  const settlements = computeSettlements(totals.byTraveler);
  const grandTotal = expenses.reduce((s, e) => s + e.amount, 0);

  return (
    <Shell>
      {/* Header */}
      <div className="mb-3">
        <p className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-1 flex items-center gap-1.5">
          <Users className="w-3 h-3 text-primary" />
          Group Expense Splitter
        </p>
        <h3 className="text-base font-serif font-bold text-foreground leading-tight">
          Who paid, who owes
        </h3>
        <p className="text-[11px] text-muted-foreground mt-0.5">
          {travelers.length === 0
            ? "Add travelers to start splitting"
            : `${travelers.length} traveler${travelers.length === 1 ? "" : "s"} · ${expenses.length} expense${expenses.length === 1 ? "" : "s"} · ${fmt(grandTotal)} total`}
        </p>
      </div>

      {/* Empty-state preview — shows when there's nothing yet, so users
          can see what the feature does before adding their group. */}
      {travelers.length === 0 && <SplitEmptyPreview />}

      {/* Travelers */}
      <TravelersSection
        travelers={travelers}
        totals={totals.byTraveler}
        onAdd={(name) => addTravelerMut.mutate(name)}
        onDelete={(tid) => deleteTravelerMut.mutate(tid)}
        addBusy={addTravelerMut.isPending}
        deleteBusy={deleteTravelerMut.isPending}
      />

      {/* Add expense form */}
      {travelers.length >= 1 && (
        <AddExpenseForm
          travelers={travelers}
          onAdd={(input) => addExpenseMut.mutate(input)}
          busy={addExpenseMut.isPending}
        />
      )}

      {/* Expense list */}
      {expenses.length > 0 && (
        <ExpensesList
          travelers={travelers}
          expenses={expenses}
          onDelete={(eid) => deleteExpenseMut.mutate(eid)}
          deleteBusy={deleteExpenseMut.isPending}
        />
      )}

      {/* Settle-up */}
      {travelers.length >= 2 && expenses.length > 0 && (
        <SettleUp
          travelers={travelers}
          balances={totals.byTraveler}
          settlements={settlements}
        />
      )}
    </Shell>
  );
}

/* ---------------- Subsections ---------------- */

function SplitEmptyPreview() {
  const sample = {
    travelers: [
      { id: "a", name: "Alex", color: "bg-emerald-100 text-emerald-800" },
      { id: "j", name: "Jordan", color: "bg-sky-100 text-sky-800" },
      { id: "s", name: "Sam", color: "bg-amber-100 text-amber-800" },
    ],
    // Math: total $1,800 / 3 travelers = $600 share each.
    // Balances: Alex +600, Jordan -320, Sam -280.
    expenses: [
      { who: "Alex", what: "Flights", amount: 1200 },
      { who: "Jordan", what: "Airbnb", amount: 280 },
      { who: "Sam", what: "Rental car", amount: 320 },
    ],
    settlements: [
      { from: "Jordan", to: "Alex", amount: 320 },
      { from: "Sam", to: "Alex", amount: 280 },
    ],
  };

  const initials = (name: string) =>
    name
      .split(/\s+/)
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();

  return (
    <section
      className="relative rounded-2xl border border-dashed border-border bg-muted/20 p-3 mb-4"
      data-testid="empty-split-preview"
      aria-labelledby="split-preview-label"
    >
      <div className="flex items-center justify-between mb-2">
        <p
          id="split-preview-label"
          className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground"
        >
          Preview
        </p>
        <p className="text-[10px] text-muted-foreground/80 italic">
          Sample data
        </p>
      </div>

      <p className="text-xs text-foreground/85 leading-relaxed mb-3">
        Track who paid for what and we'll calculate the simplest way to
        settle up.{" "}
        <span className="text-muted-foreground">
          Perfect for couples, friends, and group trips.
        </span>
      </p>

      {/* Traveler chips */}
      <div className="flex flex-wrap gap-1.5 mb-3">
        {sample.travelers.map((t) => (
          <span
            key={t.id}
            className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full bg-background border border-border text-xs font-medium text-foreground"
          >
            <span
              className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-bold ${t.color}`}
            >
              {initials(t.name)}
            </span>
            {t.name}
          </span>
        ))}
      </div>

      {/* Mock expenses */}
      <div className="rounded-xl bg-background border border-border overflow-hidden mb-2.5">
        <div className="px-3 py-1.5 border-b border-border bg-muted/40 flex items-center gap-1.5">
          <Receipt className="w-3 h-3 text-muted-foreground" />
          <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
            Expenses
          </p>
        </div>
        <ul className="divide-y divide-border">
          {sample.expenses.map((e, i) => (
            <li
              key={i}
              className="flex items-center justify-between px-3 py-1.5 text-xs"
            >
              <span className="text-foreground/90">
                <span className="font-semibold">{e.who}</span>{" "}
                <span className="text-muted-foreground">paid</span>{" "}
                {e.what}
              </span>
              <span className="tabular-nums font-semibold text-foreground">
                {fmt(e.amount)}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Mock settle-up */}
      <div className="rounded-xl bg-background border border-border overflow-hidden">
        <div className="px-3 py-1.5 border-b border-border bg-muted/40 flex items-center gap-1.5">
          <Scale className="w-3 h-3 text-muted-foreground" />
          <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
            Settle up
          </p>
        </div>
        <ul className="divide-y divide-border">
          {sample.settlements.map((s, i) => (
            <li
              key={i}
              className="flex items-center justify-between px-3 py-1.5 text-xs"
            >
              <span className="inline-flex items-center gap-1.5 text-foreground/90">
                <span className="font-semibold">{s.from}</span>
                <ArrowRight className="w-3 h-3 text-muted-foreground" />
                <span className="font-semibold">{s.to}</span>
              </span>
              <span className="tabular-nums font-semibold text-emerald-700">
                {fmt(s.amount)}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <p className="text-[11px] text-muted-foreground mt-3 inline-flex items-center gap-1.5">
        <UserPlus className="w-3 h-3" />
        Add your first traveler below to get started.
      </p>
    </section>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <Section
      id="splitter"
      title="Group Expense Splitter"
      icon={Users}
      className="print:hidden"
    >
      <div data-testid="card-split-planner">{children}</div>
    </Section>
  );
}

function TravelersSection({
  travelers,
  totals,
  onAdd,
  onDelete,
  addBusy,
  deleteBusy,
}: {
  travelers: SplitTraveler[];
  totals: Record<string, TravelerTotals>;
  onAdd: (name: string) => void;
  onDelete: (tid: string) => void;
  addBusy: boolean;
  deleteBusy: boolean;
}) {
  const [name, setName] = useState("");

  function submit() {
    const trimmed = name.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setName("");
  }

  return (
    <div className="mb-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
        <Users className="w-3 h-3" />
        Travelers
      </p>

      {travelers.length === 0 ? (
        <p className="text-xs text-muted-foreground italic mb-2">
          No travelers yet — add the first one below.
        </p>
      ) : (
        <ul className="space-y-1.5 mb-3">
          {travelers.map((t) => {
            const tot = totals[t.id];
            const bal = tot?.balance ?? 0;
            const balCls =
              bal > 0.005
                ? "text-emerald-700"
                : bal < -0.005
                  ? "text-amber-700"
                  : "text-muted-foreground";
            const balLabel =
              bal > 0.005
                ? `+${fmt(bal)} owed`
                : bal < -0.005
                  ? `${fmt(bal)} owes`
                  : "Settled";
            return (
              <li
                key={t.id}
                className="flex items-center gap-2.5 rounded-xl border border-border bg-background px-2.5 py-2"
                data-testid={`row-traveler-${t.id}`}
              >
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                  style={{ backgroundColor: t.color }}
                  aria-hidden
                >
                  {t.name.slice(0, 2).toUpperCase()}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate leading-tight">
                    {t.name}
                  </p>
                  <p className="text-[10px] text-muted-foreground tabular-nums">
                    Paid {fmt(tot?.paid ?? 0)} · Share {fmt(tot?.share ?? 0)}
                  </p>
                </div>
                <span className={`text-[11px] font-semibold tabular-nums ${balCls}`}>
                  {balLabel}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                  onClick={() => onDelete(t.id)}
                  disabled={deleteBusy}
                  aria-label={`Remove ${t.name}`}
                  data-testid={`button-remove-traveler-${t.id}`}
                >
                  <X className="w-3.5 h-3.5" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Add traveler name"
          className="h-9 text-sm"
          maxLength={60}
          data-testid="input-add-traveler"
        />
        <Button
          type="button"
          size="sm"
          onClick={submit}
          disabled={addBusy || !name.trim() || travelers.length >= 12}
          className="h-9 gap-1.5"
          data-testid="button-add-traveler"
        >
          {addBusy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <UserPlus className="w-3.5 h-3.5" />
          )}
          Add
        </Button>
      </div>
      {travelers.length >= 12 && (
        <p className="text-[10px] text-muted-foreground mt-1">
          Maximum of 12 travelers per trip.
        </p>
      )}
    </div>
  );
}

function AddExpenseForm({
  travelers,
  onAdd,
  busy,
}: {
  travelers: SplitTraveler[];
  onAdd: (
    input: Parameters<typeof addSplitExpense>[1],
  ) => void;
  busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState<string>(travelers[0]?.id ?? "");
  const [splitMode, setSplitMode] = useState<"even" | "manual">("even");
  const [includedIds, setIncludedIds] = useState<Set<string>>(
    new Set(travelers.map((t) => t.id)),
  );
  const [manualShares, setManualShares] = useState<Record<string, string>>({});

  function reset() {
    setDescription("");
    setAmount("");
    setSplitMode("even");
    setIncludedIds(new Set(travelers.map((t) => t.id)));
    setManualShares({});
    setPaidBy(travelers[0]?.id ?? "");
  }

  const amountNum = Number(amount) || 0;
  const manualSum = useMemo(
    () =>
      Object.values(manualShares).reduce(
        (s, v) => s + (Number(v) || 0),
        0,
      ),
    [manualShares],
  );
  const manualValid =
    splitMode !== "manual" || Math.abs(manualSum - amountNum) <= 0.01;

  function submit() {
    if (!description.trim() || amountNum <= 0 || !paidBy) return;
    if (splitMode === "even") {
      const ids = [...includedIds];
      if (ids.length === 0) return;
      onAdd({
        description: description.trim(),
        amount: amountNum,
        paidBy,
        splitMode: "even",
        splitWith: ids,
      });
    } else {
      if (!manualValid) return;
      const shares: Record<string, number> = {};
      for (const [k, v] of Object.entries(manualShares)) {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) shares[k] = n;
      }
      if (Object.keys(shares).length === 0) return;
      onAdd({
        description: description.trim(),
        amount: amountNum,
        paidBy,
        splitMode: "manual",
        shares,
      });
    }
    reset();
    setOpen(false);
  }

  if (!open) {
    return (
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className="w-full h-10 mb-4 gap-1.5 border-dashed"
        data-testid="button-add-expense"
      >
        <Plus className="w-4 h-4" />
        Add shared expense
      </Button>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-muted/30 p-3 mb-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1.5">
          <Receipt className="w-3 h-3" />
          New shared expense
        </p>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={() => {
            reset();
            setOpen(false);
          }}
          aria-label="Cancel"
        >
          <X className="w-3.5 h-3.5" />
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
        <Input
          placeholder="e.g. Tokyo hotel deposit"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={120}
          className="h-9 text-sm"
          data-testid="input-expense-description"
        />
        <div className="relative">
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
            $
          </span>
          <Input
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            placeholder="Amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="pl-6 h-9 text-sm sm:w-32"
            data-testid="input-expense-amount"
          />
        </div>
      </div>

      <div>
        <Label className="text-[11px] text-muted-foreground mb-1 block">
          Paid by
        </Label>
        <Select value={paidBy} onValueChange={setPaidBy}>
          <SelectTrigger
            className="h-9 text-sm"
            data-testid="select-expense-paidby"
          >
            <SelectValue placeholder="Choose traveler" />
          </SelectTrigger>
          <SelectContent>
            {travelers.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                <span className="inline-flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: t.color }}
                  />
                  {t.name}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-[10px] font-semibold mb-2">
          <button
            type="button"
            onClick={() => setSplitMode("even")}
            className={`px-2.5 py-1 rounded-md transition-colors inline-flex items-center gap-1 ${
              splitMode === "even"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground"
            }`}
            data-testid="toggle-split-even"
          >
            <Divide className="w-3 h-3" /> Split evenly
          </button>
          <button
            type="button"
            onClick={() => setSplitMode("manual")}
            className={`px-2.5 py-1 rounded-md transition-colors inline-flex items-center gap-1 ${
              splitMode === "manual"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground"
            }`}
            data-testid="toggle-split-manual"
          >
            <HandCoins className="w-3 h-3" /> Custom amounts
          </button>
        </div>

        {splitMode === "even" ? (
          <div className="space-y-1.5">
            <p className="text-[11px] text-muted-foreground">
              Split between:
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {travelers.map((t) => {
                const checked = includedIds.has(t.id);
                return (
                  <label
                    key={t.id}
                    className="flex items-center gap-2 rounded-lg border border-border bg-background px-2 py-1.5 cursor-pointer hover-elevate"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(v) => {
                        const next = new Set(includedIds);
                        if (v) next.add(t.id);
                        else next.delete(t.id);
                        setIncludedIds(next);
                      }}
                      data-testid={`checkbox-split-${t.id}`}
                    />
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: t.color }}
                    />
                    <span className="text-xs text-foreground truncate">
                      {t.name}
                    </span>
                  </label>
                );
              })}
            </div>
            {amountNum > 0 && includedIds.size > 0 && (
              <p className="text-[10px] text-muted-foreground">
                ≈ {fmt(amountNum / includedIds.size)} each
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            <p className="text-[11px] text-muted-foreground">
              Enter what each person owes:
            </p>
            {travelers.map((t) => (
              <div
                key={t.id}
                className="flex items-center gap-2 rounded-lg border border-border bg-background px-2 py-1.5"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: t.color }}
                />
                <span className="text-xs text-foreground flex-1 truncate">
                  {t.name}
                </span>
                <div className="relative w-24">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    $
                  </span>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={manualShares[t.id] ?? ""}
                    onChange={(e) =>
                      setManualShares((m) => ({ ...m, [t.id]: e.target.value }))
                    }
                    className="pl-5 h-7 text-xs"
                    placeholder="0"
                    data-testid={`input-manual-share-${t.id}`}
                  />
                </div>
              </div>
            ))}
            <p
              className={`text-[10px] tabular-nums ${
                manualValid ? "text-muted-foreground" : "text-amber-700"
              }`}
            >
              Sum: {fmtPrecise(manualSum)} / {fmtPrecise(amountNum)}
              {!manualValid && " — must match the amount"}
            </p>
          </div>
        )}
      </div>

      <Button
        type="button"
        onClick={submit}
        disabled={
          busy ||
          !description.trim() ||
          amountNum <= 0 ||
          !paidBy ||
          (splitMode === "even" && includedIds.size === 0) ||
          (splitMode === "manual" && !manualValid)
        }
        className="w-full h-10 gap-1.5"
        data-testid="button-submit-expense"
      >
        {busy ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Plus className="w-4 h-4" />
        )}
        Add expense
      </Button>
    </div>
  );
}

function ExpensesList({
  travelers,
  expenses,
  onDelete,
  deleteBusy,
}: {
  travelers: SplitTraveler[];
  expenses: SplitExpense[];
  onDelete: (eid: string) => void;
  deleteBusy: boolean;
}) {
  const byId = new Map(travelers.map((t) => [t.id, t]));
  return (
    <div className="mb-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
        <Receipt className="w-3 h-3" />
        Shared expenses
      </p>
      <ul className="space-y-2">
        <AnimatePresence initial={false}>
          {expenses.map((e) => {
            const payer = byId.get(e.paidBy);
            const splitNames = Object.keys(e.shares)
              .map((id) => byId.get(id)?.name)
              .filter(Boolean) as string[];
            return (
              <motion.li
                key={e.id}
                layout
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
                className="rounded-xl border border-border bg-background p-3"
                data-testid={`row-expense-${e.id}`}
              >
                <div className="flex items-start gap-2">
                  <span
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                    style={{ backgroundColor: payer?.color ?? "#888" }}
                  >
                    {(payer?.name ?? "??").slice(0, 2).toUpperCase()}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-foreground truncate leading-tight">
                        {e.description}
                      </p>
                      <span className="text-sm font-bold tabular-nums text-foreground shrink-0">
                        {fmt(e.amount)}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-snug">
                      {payer?.name ?? "Unknown"} paid ·{" "}
                      {e.splitMode === "even" ? "split evenly" : "custom split"}{" "}
                      with {splitNames.join(", ") || "—"}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      {format(new Date(e.createdAt), "MMM d, h:mm a")}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                    onClick={() => onDelete(e.id)}
                    disabled={deleteBusy}
                    aria-label="Delete expense"
                    data-testid={`button-delete-expense-${e.id}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </div>
  );
}

function SettleUp({
  travelers,
  balances,
  settlements,
}: {
  travelers: SplitTraveler[];
  balances: Record<string, TravelerTotals>;
  settlements: Settlement[];
}) {
  const byId = new Map(travelers.map((t) => [t.id, t]));
  const allSettled = settlements.length === 0;

  return (
    <div className="rounded-xl border border-primary/15 bg-primary/5 p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-primary mb-2 flex items-center gap-1.5">
        <Scale className="w-3 h-3" />
        Settle up
      </p>

      {allSettled ? (
        <div className="flex items-center gap-2 text-sm text-emerald-700">
          <CheckCircle2 className="w-4 h-4" />
          Everyone is settled up — no payments needed.
        </div>
      ) : (
        <ul className="space-y-1.5" data-testid="list-settlements">
          {settlements.map((s, i) => {
            const from = byId.get(s.from);
            const to = byId.get(s.to);
            return (
              <li
                key={i}
                className="flex items-center gap-2 text-sm rounded-lg bg-background border border-border px-2.5 py-2"
              >
                <span
                  className="w-5 h-5 rounded-full text-[9px] font-bold text-white flex items-center justify-center shrink-0"
                  style={{ backgroundColor: from?.color ?? "#888" }}
                >
                  {(from?.name ?? "?").slice(0, 1).toUpperCase()}
                </span>
                <span className="font-medium text-foreground truncate">
                  {from?.name ?? "?"}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span
                  className="w-5 h-5 rounded-full text-[9px] font-bold text-white flex items-center justify-center shrink-0"
                  style={{ backgroundColor: to?.color ?? "#888" }}
                >
                  {(to?.name ?? "?").slice(0, 1).toUpperCase()}
                </span>
                <span className="font-medium text-foreground truncate">
                  {to?.name ?? "?"}
                </span>
                <span className="ml-auto font-bold tabular-nums text-foreground">
                  {fmt(s.amount)}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {/* Per-person summary */}
      <div className="mt-3 pt-3 border-t border-primary/15 grid grid-cols-2 gap-2 text-[11px]">
        {travelers.map((t) => {
          const tot = balances[t.id];
          return (
            <div key={t.id} className="flex items-center gap-1.5 min-w-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: t.color }}
              />
              <span className="truncate font-medium text-foreground">
                {t.name}
              </span>
              <span className="ml-auto tabular-nums text-muted-foreground">
                {fmt(tot?.paid ?? 0)} paid
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Upsell / placeholder ---------------- */

function UpsellCard({ onUpgrade }: { onUpgrade: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/5 via-card to-primary/10 p-5 print:hidden"
      data-testid="card-split-upsell"
    >
      <div className="flex items-start gap-3 mb-3">
        <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
          <Users className="w-5 h-5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary mb-0.5 flex items-center gap-1">
            <Lock className="w-3 h-3" />
            Premium
          </p>
          <h3 className="text-base font-serif font-bold text-foreground">
            Group Expense Splitter
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
            Add travelers, log who paid for flights, hotels, and activities, and
            we'll calculate exactly who owes whom — to the cent.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-background/70 p-3 mb-3 space-y-2">
        {[
          { name: "Alex", color: "#3A7A78", paid: "$1,400" },
          { name: "Jamie", color: "#C16E5A", paid: "$680" },
          { name: "Sam", color: "#8C6A8C", paid: "$220" },
        ].map((r) => (
          <div key={r.name} className="flex items-center gap-2 text-[11px]">
            <span
              className="w-5 h-5 rounded-full text-[9px] font-bold text-white flex items-center justify-center"
              style={{ backgroundColor: r.color }}
            >
              {r.name.slice(0, 2).toUpperCase()}
            </span>
            <span className="font-medium text-foreground flex-1">
              {r.name}
            </span>
            <span className="tabular-nums text-muted-foreground">
              {r.paid} paid
            </span>
          </div>
        ))}
        <div className="pt-2 mt-1 border-t border-border text-[10px] text-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Scale className="w-3 h-3 text-primary" />
            Jamie → Alex <span className="font-bold">$340</span>
          </span>
        </div>
      </div>

      <Button
        onClick={onUpgrade}
        className="w-full h-10 gap-1.5 rounded-xl"
        data-testid="button-upgrade-split"
      >
        <Sparkles className="w-4 h-4" />
        Unlock with Premium
      </Button>
    </motion.div>
  );
}

function SaveFirstCard() {
  return (
    <Shell>
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
          <Users className="w-5 h-5 text-primary" />
        </div>
        <div className="flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary mb-0.5">
            Group Expense Splitter
          </p>
          <h3 className="text-base font-serif font-bold text-foreground">
            Save this trip to start splitting
          </h3>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
            Save this trip to{" "}
            <span className="font-medium text-foreground">My Trips</span> to add
            travelers and track who paid for what.
          </p>
        </div>
      </div>
    </Shell>
  );
}

/* ---------------- Pure math helpers ---------------- */

type TravelerTotals = {
  paid: number;
  share: number;
  balance: number;
};

type Settlement = { from: string; to: string; amount: number };

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function computeTotals(
  travelers: SplitTraveler[],
  expenses: SplitExpense[],
): { byTraveler: Record<string, TravelerTotals> } {
  const out: Record<string, TravelerTotals> = {};
  for (const t of travelers) out[t.id] = { paid: 0, share: 0, balance: 0 };
  for (const e of expenses) {
    if (out[e.paidBy]) out[e.paidBy].paid += e.amount;
    for (const [tid, amt] of Object.entries(e.shares)) {
      if (out[tid]) out[tid].share += amt;
    }
  }
  for (const t of travelers) {
    out[t.id].paid = round2(out[t.id].paid);
    out[t.id].share = round2(out[t.id].share);
    out[t.id].balance = round2(out[t.id].paid - out[t.id].share);
  }
  return { byTraveler: out };
}

/**
 * Greedy settle-up: repeatedly settle the largest debtor against the largest
 * creditor until everyone is within a cent of zero. Minimizes payment count
 * for most real-world cases.
 */
function computeSettlements(
  byTraveler: Record<string, TravelerTotals>,
): Settlement[] {
  const creditors: { id: string; amt: number }[] = [];
  const debtors: { id: string; amt: number }[] = [];
  for (const [id, tot] of Object.entries(byTraveler)) {
    if (tot.balance > 0.01) creditors.push({ id, amt: tot.balance });
    else if (tot.balance < -0.01) debtors.push({ id, amt: -tot.balance });
  }
  creditors.sort((a, b) => b.amt - a.amt);
  debtors.sort((a, b) => b.amt - a.amt);

  const out: Settlement[] = [];
  let i = 0;
  let j = 0;
  let guard = 0;
  while (i < debtors.length && j < creditors.length && guard < 1000) {
    guard++;
    const pay = round2(Math.min(debtors[i].amt, creditors[j].amt));
    if (pay > 0) {
      out.push({ from: debtors[i].id, to: creditors[j].id, amount: pay });
    }
    debtors[i].amt = round2(debtors[i].amt - pay);
    creditors[j].amt = round2(creditors[j].amt - pay);
    if (debtors[i].amt <= 0.01) i++;
    if (creditors[j].amt <= 0.01) j++;
  }
  return out;
}
