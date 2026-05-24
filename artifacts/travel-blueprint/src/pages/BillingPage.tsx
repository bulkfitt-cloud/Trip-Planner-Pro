import { useState } from "react";
import { Link, useLocation } from "wouter";
import { motion } from "framer-motion";
import {
  Sparkles,
  ArrowLeft,
  ExternalLink,
  Loader2,
  CheckCircle2,
  AlertCircle,
  CreditCard,
} from "lucide-react";
import { format } from "date-fns";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useAuthState } from "@/lib/auth";
import { useUpgradeModal } from "@/lib/upgradeModal";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { PremiumBadge } from "@/components/PremiumBadge";
import { openBillingPortal } from "@/lib/api";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function BillingPage() {
  const { entitlements, loaded } = useEntitlements();
  const { isSignedIn, isLoaded } = useAuthState();
  const { open: openUpgrade } = useUpgradeModal();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [busyPortal, setBusyPortal] = useState(false);

  // Auth gate — bounce to sign-in.
  if (isLoaded && !isSignedIn) {
    const redirect = encodeURIComponent("/billing");
    setLocation(`/sign-in?redirect_url=${redirect}`);
    return null;
  }

  if (!isLoaded || !loaded) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  async function handlePortal() {
    setBusyPortal(true);
    try {
      const r = await openBillingPortal();
      if ("url" in r) {
        window.location.href = r.url;
        return;
      }
      toast({
        title: "Billing portal unavailable",
        description:
          r.reason === "no_customer"
            ? "We couldn't find a billing account for you yet."
            : r.reason === "portal_not_configured"
              ? "The billing portal isn't set up yet. Please contact support."
              : "Couldn't open the billing portal right now.",
        variant: "destructive",
      });
    } finally {
      setBusyPortal(false);
    }
  }

  const {
    isPremium,
    plan,
    premiumStatus,
    currentPeriodEnd,
    cancelAtPeriodEnd,
    premiumGrantedAt,
    hasStripeCustomer,
  } = entitlements;

  const renewLabel = currentPeriodEnd
    ? format(new Date(currentPeriodEnd), "MMM d, yyyy")
    : null;

  return (
    <div className="min-h-[100dvh] bg-background pb-12">
      <header className="bg-primary text-primary-foreground py-6 px-4 sm:px-6">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-primary-foreground/80 hover:text-primary-foreground"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to planner
          </Link>
          {isPremium && <PremiumBadge plan={plan} />}
        </div>
        <div className="max-w-2xl mx-auto mt-4">
          <p className="text-[11px] uppercase tracking-widest text-primary-foreground/70 mb-1">
            Account
          </p>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold">Billing</h1>
          <p className="text-sm text-primary-foreground/75 mt-1">
            Manage your MyTravelPal plan and payment details.
          </p>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 sm:px-6 mt-6 space-y-4">
        {/* Current plan card */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-card border border-border rounded-2xl p-5 sm:p-6"
        >
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <p className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-1">
                Current plan
              </p>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-serif font-bold text-foreground">
                  {isPremium
                    ? plan === "lifetime"
                      ? "Premium · Lifetime"
                      : "Premium · Monthly"
                    : "Free"}
                </h2>
                {isPremium && premiumStatus && plan === "monthly" && (
                  <StatusPill status={premiumStatus} />
                )}
              </div>
              {isPremium ? (
                <p className="text-xs text-muted-foreground mt-1">
                  {plan === "lifetime"
                    ? "One-time purchase · yours forever"
                    : cancelAtPeriodEnd
                      ? `Cancels on ${renewLabel ?? "the end of your period"}`
                      : `Renews on ${renewLabel ?? "—"}`}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground mt-1">
                  1 free PDF export · 1 saved trip
                </p>
              )}
            </div>
            {isPremium && (
              <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-primary" />
              </div>
            )}
          </div>

          {isPremium && premiumGrantedAt && (
            <p className="text-xs text-muted-foreground border-t border-border pt-3">
              Premium since{" "}
              <span className="font-medium text-foreground">
                {format(new Date(premiumGrantedAt), "MMM d, yyyy")}
              </span>
            </p>
          )}

          {cancelAtPeriodEnd && (
            <div className="mt-4 bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-900 leading-relaxed">
                Your subscription is set to cancel on{" "}
                <span className="font-semibold">{renewLabel ?? "—"}</span>. You
                can resume anytime from the billing portal.
              </p>
            </div>
          )}
        </motion.section>

        {/* Actions */}
        {isPremium ? (
          <section className="bg-card border border-border rounded-2xl p-5 sm:p-6">
            <p className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-3">
              Manage
            </p>
            {hasStripeCustomer ? (
              <Button
                onClick={handlePortal}
                disabled={busyPortal}
                className="w-full sm:w-auto h-11 gap-2 rounded-xl"
                data-testid="button-billing-portal"
              >
                {busyPortal ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CreditCard className="w-4 h-4" />
                )}
                {plan === "lifetime"
                  ? "View invoices & receipts"
                  : "Manage subscription"}
                <ExternalLink className="w-3.5 h-3.5 opacity-60" />
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">
                Premium was granted manually — no Stripe customer on file.
              </p>
            )}
            <p className="text-[11px] text-muted-foreground mt-3">
              Opens Stripe's secure billing portal where you can update your
              payment method
              {plan === "monthly" ? ", change plans, or cancel anytime." : "."}
            </p>
          </section>
        ) : (
          <section className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/5 via-card to-primary/10 p-5 sm:p-6">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="text-lg font-serif font-bold text-foreground">
                  Upgrade to Premium
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Unlimited blueprints, saved trips, live tracking & more.
                </p>
              </div>
            </div>
            <Button
              onClick={() => openUpgrade("generic")}
              className="w-full sm:w-auto h-11 gap-2 rounded-xl"
              data-testid="button-billing-upgrade"
            >
              <Sparkles className="w-4 h-4" />
              See plans
            </Button>
          </section>
        )}

        {/* What's included */}
        <section className="bg-card border border-border rounded-2xl p-5 sm:p-6">
          <p className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-3">
            What's included with Premium
          </p>
          <ul className="space-y-2 text-sm text-foreground">
            {[
              "Unlimited PDF exports",
              "Unlimited saved trips",
              "Live savings tracking",
              "Already-paid trip tracking",
              "Couple & group planning",
            ].map((f) => (
              <li key={f} className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, { label: string; tone: string }> = {
    active: {
      label: "Active",
      tone: "bg-emerald-50 text-emerald-700 border-emerald-200",
    },
    trialing: {
      label: "Trial",
      tone: "bg-sky-50 text-sky-700 border-sky-200",
    },
    past_due: {
      label: "Past due",
      tone: "bg-amber-50 text-amber-800 border-amber-200",
    },
    canceled: {
      label: "Canceled",
      tone: "bg-muted text-muted-foreground border-border",
    },
    incomplete: {
      label: "Incomplete",
      tone: "bg-amber-50 text-amber-800 border-amber-200",
    },
  };
  const m = map[status] ?? {
    label: status,
    tone: "bg-muted text-muted-foreground border-border",
  };
  return (
    <span
      className={`inline-flex items-center text-[10px] font-semibold uppercase tracking-wider border px-2 py-0.5 rounded-full ${m.tone}`}
    >
      {m.label}
    </span>
  );
}
