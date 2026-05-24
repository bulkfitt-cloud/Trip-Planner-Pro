import { useEffect, useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  Check,
  Sparkles,
  ArrowRight,
  FileDown,
  BookmarkPlus,
  TrendingUp,
  Wallet,
  Users,
  Loader2,
} from "lucide-react";
import { useEntitlements } from "@/hooks/useEntitlements";
import { Button } from "@/components/ui/button";

const FEATURES = [
  { icon: FileDown, label: "Unlimited PDF exports" },
  { icon: BookmarkPlus, label: "Unlimited saved trips" },
  { icon: TrendingUp, label: "Live savings tracking" },
  { icon: Wallet, label: "Already-paid trip tracking" },
  { icon: Users, label: "Couple & group planning" },
];

export default function UpgradeSuccessPage() {
  const { entitlements, loaded, refresh } = useEntitlements();
  const [tick, setTick] = useState(0);

  // Webhook may lag a moment after Checkout redirect — poll a few times.
  useEffect(() => {
    if (entitlements.isPremium) return;
    if (tick >= 6) return;
    const t = setTimeout(
      () => {
        void refresh();
        setTick((n) => n + 1);
      },
      tick === 0 ? 600 : 1500,
    );
    return () => clearTimeout(t);
  }, [entitlements.isPremium, tick, refresh]);

  const waiting = loaded && !entitlements.isPremium && tick < 6;
  const failed = loaded && !entitlements.isPremium && tick >= 6;

  return (
    <div className="min-h-[100dvh] bg-background flex items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md bg-card border border-border rounded-3xl shadow-xl overflow-hidden"
      >
        <div className="px-6 pt-8 pb-2 text-center">
          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.1, type: "spring", stiffness: 220, damping: 16 }}
            className="w-16 h-16 mx-auto rounded-full bg-emerald-100 flex items-center justify-center mb-4"
          >
            <Check className="w-8 h-8 text-emerald-600" strokeWidth={3} />
          </motion.div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary mb-1.5 flex items-center justify-center gap-1.5">
            <Sparkles className="w-3 h-3" />
            Welcome to Premium
          </p>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-foreground leading-tight">
            You're all set.
          </h1>
          <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
            Your MyTravelPal Premium access is being activated. Here's what's
            unlocked for you:
          </p>
        </div>

        <div className="px-6 pt-5 pb-2">
          <ul className="space-y-2.5">
            {FEATURES.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-primary" />
                </div>
                <span className="text-sm text-foreground font-medium">
                  {label}
                </span>
                <Check className="w-3.5 h-3.5 text-primary/70 ml-auto shrink-0" />
              </li>
            ))}
          </ul>
        </div>

        {waiting && (
          <div className="mx-6 mt-4 bg-muted/50 border border-border rounded-xl px-3 py-2.5 flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />
            <p className="text-xs text-muted-foreground">
              Confirming your payment with Stripe…
            </p>
          </div>
        )}
        {failed && (
          <div className="mx-6 mt-4 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">
            <p className="text-xs text-amber-900 leading-relaxed">
              Payment received but we're still syncing your account. Refresh in
              a minute, or visit{" "}
              <Link href="/billing" className="font-semibold underline">
                Billing
              </Link>{" "}
              to check status.
            </p>
          </div>
        )}

        <div className="px-6 pt-5 pb-6 flex flex-col gap-2">
          <Link href="/">
            <Button
              className="w-full h-11 text-sm bg-primary hover:bg-primary/90 gap-1.5 rounded-xl font-semibold"
              data-testid="button-start-planning"
            >
              Start planning
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
          <Link href="/billing">
            <Button
              variant="outline"
              className="w-full h-11 text-sm rounded-xl"
              data-testid="button-manage-billing"
            >
              View billing
            </Button>
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
