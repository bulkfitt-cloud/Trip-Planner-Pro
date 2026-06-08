import { useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { motion } from "framer-motion";
import {
  X,
  Sparkles,
  Check,
  Infinity as InfinityIcon,
  BookmarkPlus,
  LayoutDashboard,
  Target,
  TrendingUp,
  Wallet,
  CalendarClock,
  FileDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Free-tier trip-calculation limit modals. Surfaced after the 2nd, 3rd and 4th
 * completed calculations (warnings of escalating tone) and as a hard paywall on
 * the blocked 5th attempt. Copy follows the product spec; tone stays warm and
 * encouraging rather than punishing.
 */
export type CalcLimitLevel = "halfway" | "lastLeft" | "used" | "blocked";

const PREMIUM_FEATURES: { icon: typeof InfinityIcon; label: string }[] = [
  { icon: InfinityIcon, label: "Unlimited Trip Calculations" },
  { icon: BookmarkPlus, label: "Save Unlimited Trips" },
  { icon: LayoutDashboard, label: "Trip Dashboard" },
  { icon: Target, label: "Savings Goal Planner" },
  { icon: TrendingUp, label: "Trip Progress Tracking" },
  { icon: Wallet, label: "\u201CCan I Afford This Trip?\u201D Analysis" },
  { icon: CalendarClock, label: "Booking Timeline" },
  { icon: FileDown, label: "PDF Export" },
];

type Copy = {
  eyebrow: string;
  title: string;
  body: string;
  showFeatures: boolean;
  dismissCta: string | null;
};

function getCopy(level: CalcLimitLevel): Copy {
  switch (level) {
    case "halfway":
      return {
        eyebrow: "Free plan",
        title: "You\u2019ve Used 2 of 4 Free Trip Calculations",
        body: "You\u2019re halfway through your free trip calculations. Upgrade to Premium anytime to unlock unlimited trip planning and all MyTravelPal features.",
        showFeatures: true,
        dismissCta: "Continue Free",
      };
    case "lastLeft":
      return {
        eyebrow: "Free plan",
        title: "Only 1 Free Trip Calculation Left",
        body: "You have one free calculation remaining. Upgrade to Premium to keep planning without limits.",
        showFeatures: false,
        dismissCta: "Use Last Free Calculation",
      };
    case "used":
    case "blocked":
    default:
      return {
        eyebrow: "Free plan",
        title: "You\u2019ve Used All 4 Free Trip Calculations",
        body: "To calculate more trips, upgrade to MyTravelPal Premium and unlock unlimited planning.",
        showFeatures: true,
        dismissCta: null,
      };
  }
}

export function CalcLimitModal({
  level,
  onClose,
}: {
  level: CalcLimitLevel;
  onClose: () => void;
}) {
  const [, setLocation] = useLocation();
  const copy = getCopy(level);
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

  function handleUpgrade() {
    onClose();
    setLocation("/billing");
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
          data-testid="button-calc-limit-close"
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
          <h2
            className="text-[22px] sm:text-2xl font-serif font-bold text-foreground leading-tight"
            data-testid="text-calc-limit-title"
          >
            {copy.title}
          </h2>
          <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
            {copy.body}
          </p>
        </div>

        {copy.showFeatures && (
          <div className="px-6 pt-5 pb-1">
            <ul className="space-y-2.5">
              {PREMIUM_FEATURES.map(({ icon: Icon, label }) => (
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
        )}

        <div className="px-6 pt-5 pb-6 flex flex-col gap-2">
          <Button
            ref={primaryBtnRef}
            onClick={handleUpgrade}
            className="w-full h-11 text-sm bg-primary hover:bg-primary/90 gap-1.5 rounded-xl font-semibold"
            data-testid="button-calc-limit-upgrade"
          >
            <Sparkles className="w-4 h-4" />
            Upgrade to Premium
          </Button>
          {copy.dismissCta && (
            <button
              onClick={onClose}
              className="w-full h-11 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors rounded-xl"
              data-testid="button-calc-limit-dismiss"
            >
              {copy.dismissCta}
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
