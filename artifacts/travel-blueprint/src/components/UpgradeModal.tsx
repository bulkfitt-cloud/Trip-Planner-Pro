import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  X,
  Sparkles,
  Check,
  Loader2,
  Infinity as InfinityIcon,
  TrendingUp,
  Wallet,
  Users,
  FileDown,
  BookmarkPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { startCheckout, type BillingPlan } from "@/lib/api";

export type UpgradeTrigger =
  | "post_first_export"
  | "export_limit"
  | "save_limit"
  | "duplicate_limit"
  | "generic";

type Copy = {
  eyebrow: string;
  title: string;
  subtitle: string;
  dismissCta: string;
};

function getCopy(trigger: UpgradeTrigger): Copy {
  switch (trigger) {
    case "post_first_export":
      return {
        eyebrow: "Your blueprint is ready",
        title: "Loved that? There's more inside Premium.",
        subtitle:
          "That was your one free export. Premium unlocks unlimited blueprints plus the tools you need to actually fund the trip.",
        dismissCta: "Continue Free",
      };
    case "export_limit":
      return {
        eyebrow: "Free export used",
        title: "Unlock unlimited Travel Blueprints",
        subtitle:
          "You've used your free PDF. Upgrade to export as many trip plans as you like — for this trip and every future one.",
        dismissCta: "Continue Free",
      };
    case "save_limit":
      return {
        eyebrow: "Free plan limit reached",
        title: "Save unlimited trips with Premium",
        subtitle:
          "Free includes 1 saved trip. Upgrade to keep every adventure you plan — past, present, and dreamed-up.",
        dismissCta: "Continue Free",
      };
    case "duplicate_limit":
      return {
        eyebrow: "Free plan limit reached",
        title: "Duplicate trips with Premium",
        subtitle:
          "Free includes 1 saved trip. Upgrade to clone and remix any trip into new plans instantly.",
        dismissCta: "Continue Free",
      };
    default:
      return {
        eyebrow: "MyTravelPal Premium",
        title: "Unlock the full planner",
        subtitle:
          "Take the guesswork out of every trip — unlimited blueprints, saved trips, and live tracking.",
        dismissCta: "Continue Free",
      };
  }
}

const FEATURES: { icon: typeof InfinityIcon; label: string }[] = [
  { icon: FileDown, label: "Unlimited PDF exports" },
  { icon: BookmarkPlus, label: "Unlimited saved trips" },
  { icon: TrendingUp, label: "Live savings tracking" },
  { icon: Wallet, label: "Already-paid trip tracking" },
  { icon: Users, label: "Couple & group planning" },
];

export function UpgradeModal({
  trigger,
  onClose,
}: {
  trigger: UpgradeTrigger;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [plan, setPlan] = useState<BillingPlan>("monthly");
  const copy = getCopy(trigger);
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previouslyFocused.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const t = setTimeout(() => primaryBtnRef.current?.focus(), 50);

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      clearTimeout(t);
      previouslyFocused.current?.focus?.();
    };
  }, [onClose]);

  async function handleUpgrade() {
    setBusy(true);
    setUnavailable(null);
    try {
      const result = await startCheckout(plan);
      if ("url" in result) {
        window.location.href = result.url;
        return;
      }
      setUnavailable(result.reason);
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40 backdrop-blur-sm print:hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-modal="true"
      role="dialog"
    >
      <motion.div
        className="relative w-full max-w-md bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl border border-border overflow-hidden max-h-[95dvh] overflow-y-auto"
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.98 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-background/80 hover:bg-background border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="px-6 pt-8 pb-2">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
            <Sparkles className="w-6 h-6 text-primary" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary mb-1.5">
            {copy.eyebrow}
          </p>
          <h2 className="text-[22px] sm:text-2xl font-serif font-bold text-foreground leading-tight">
            {copy.title}
          </h2>
          <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
            {copy.subtitle}
          </p>
        </div>

        <div className="px-6 pt-5 pb-1">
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

        {/* Plan picker — two minimal cards */}
        <div className="px-6 pt-5">
          <div className="grid grid-cols-2 gap-2">
            <PlanCard
              selected={plan === "monthly"}
              onClick={() => setPlan("monthly")}
              label="Monthly"
              price="$4.99"
              unit="/mo"
              foot="Cancel anytime"
              testId="plan-monthly"
            />
            <PlanCard
              selected={plan === "lifetime"}
              onClick={() => setPlan("lifetime")}
              label="Lifetime"
              price="$19"
              unit="once"
              foot="Pay once · yours forever"
              badge="Best value"
              testId="plan-lifetime"
            />
          </div>
        </div>

        {unavailable && (
          <div className="mx-6 mt-3 bg-amber-50 border border-amber-200 rounded-xl p-3">
            <p className="text-xs text-amber-900 leading-relaxed">
              <span className="font-semibold">Almost ready!</span>{" "}
              {unavailable === "stripe_not_configured"
                ? "Payments aren't fully connected yet — check back soon."
                : unavailable === "already_subscribed"
                  ? "You're already subscribed. Manage your plan from Billing."
                  : "Couldn't reach checkout. Please try again."}
            </p>
          </div>
        )}

        <div className="px-6 pt-5 pb-6 flex flex-col gap-2">
          <Button
            ref={primaryBtnRef}
            onClick={handleUpgrade}
            disabled={busy}
            className="w-full h-11 text-sm bg-primary hover:bg-primary/90 gap-1.5 rounded-xl font-semibold"
            data-testid="button-upgrade-modal-primary"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {plan === "monthly"
              ? "Subscribe — $4.99 / month"
              : "Get Lifetime Access — $19"}
          </Button>
          <button
            onClick={onClose}
            disabled={busy}
            className="w-full h-11 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors rounded-xl"
            data-testid="button-upgrade-modal-dismiss"
          >
            {copy.dismissCta}
          </button>
        </div>

        <div className="px-6 pb-5 -mt-1">
          <p className="text-[11px] text-muted-foreground text-center">
            Your free trip and blueprint stay yours either way.
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
}

function PlanCard({
  selected,
  onClick,
  label,
  price,
  unit,
  foot,
  badge,
  testId,
}: {
  selected: boolean;
  onClick: () => void;
  label: string;
  price: string;
  unit: string;
  foot: string;
  badge?: string;
  testId: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className={`relative text-left rounded-2xl border p-3.5 transition-all ${
        selected
          ? "border-primary bg-primary/5 ring-2 ring-primary/20"
          : "border-border bg-background hover:border-foreground/20"
      }`}
      aria-pressed={selected}
    >
      {badge && (
        <span className="absolute -top-2 right-3 text-[9px] uppercase tracking-wider font-bold bg-primary text-primary-foreground px-1.5 py-0.5 rounded">
          {badge}
        </span>
      )}
      <div className="flex items-center justify-between mb-1.5">
        <p className="text-xs font-semibold text-foreground uppercase tracking-wide">
          {label}
        </p>
        <div
          className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
            selected ? "border-primary bg-primary" : "border-border"
          }`}
        >
          {selected && <Check className="w-2.5 h-2.5 text-primary-foreground" />}
        </div>
      </div>
      <p className="text-foreground">
        <span className="text-xl font-bold">{price}</span>
        <span className="text-[11px] font-normal text-muted-foreground ml-1">
          {unit}
        </span>
      </p>
      <p className="text-[10px] text-muted-foreground mt-0.5">{foot}</p>
    </button>
  );
}
