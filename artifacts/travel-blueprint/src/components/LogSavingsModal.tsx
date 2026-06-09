import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, PiggyBank } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { recordSavingsEntry, type SavingsState } from "@/lib/api";

const QUICK_AMOUNTS = [25, 50, 100, 250];

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.max(0, n));

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  /** Suggested next deposit (e.g. the weekly required pace) used as a hint. */
  suggested?: number | null;
};

export function LogSavingsModal({
  open,
  onOpenChange,
  tripId,
  suggested,
}: Props) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  const queryKey = ["trip-savings", tripId];

  const mutation = useMutation({
    mutationFn: (vars: { amount: number; note?: string }) =>
      recordSavingsEntry(tripId, vars.amount, vars.note),
    onSuccess: (s: SavingsState) => {
      qc.setQueryData(queryKey, s);
      toast({
        title: "Savings logged",
        description: `${fmt(s.currentAmount)} saved so far. Keep it up.`,
      });
      reset();
      onOpenChange(false);
    },
    onError: (e: Error) =>
      toast({
        title: "Couldn't log savings",
        description: e.message,
        variant: "destructive",
      }),
  });

  function reset() {
    setAmount("");
    setNote("");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const value = Number.parseFloat(amount);
    if (!Number.isFinite(value) || value === 0) {
      toast({
        title: "Enter an amount",
        description: "Add how much you saved (use a minus sign to withdraw).",
        variant: "destructive",
      });
      return;
    }
    mutation.mutate({ amount: value, note: note.trim() || undefined });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="rounded-3xl sm:max-w-md">
        <DialogHeader>
          <div className="mx-auto mb-1 flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary/10">
            <PiggyBank className="h-6 w-6 text-secondary" />
          </div>
          <DialogTitle className="text-center font-serif text-xl">
            Log savings
          </DialogTitle>
          <DialogDescription className="text-center">
            {suggested && suggested > 0
              ? `On pace, aim for about ${fmt(suggested)} this week.`
              : "Add what you set aside for this trip."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="savings-amount">Amount</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground">
                $
              </span>
              <Input
                id="savings-amount"
                inputMode="decimal"
                autoFocus
                placeholder="0.00"
                value={amount}
                onChange={(e) => {
                  const raw = e.target.value;
                  // Allow an optional leading minus for withdrawals.
                  if (raw === "" || raw === "-" || /^-?\d*\.?\d{0,2}$/.test(raw)) setAmount(raw);
                }}
                className="h-14 rounded-2xl pl-8 text-2xl font-bold tabular-nums"
              />
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {QUICK_AMOUNTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setAmount(String(q))}
                  className="rounded-full border border-border bg-muted/40 px-3.5 py-1.5 text-sm font-semibold text-foreground transition-colors hover:bg-secondary/10 hover:text-secondary"
                >
                  +${q}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="savings-note">Note (optional)</Label>
            <Input
              id="savings-note"
              placeholder="e.g. Skipped takeout this week"
              value={note}
              maxLength={280}
              onChange={(e) => setNote(e.target.value)}
              className="rounded-2xl"
            />
          </div>

          <Button
            type="submit"
            disabled={mutation.isPending}
            className="w-full rounded-2xl bg-foreground py-3.5 text-base font-semibold text-background hover:bg-foreground/90"
          >
            {mutation.isPending ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              "Add to savings"
            )}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
