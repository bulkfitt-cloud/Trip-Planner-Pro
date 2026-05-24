import { Lock, Sparkles, BookmarkCheck, FileText, ListChecks, TrendingUp } from "lucide-react";
import { motion } from "framer-motion";

const FEATURES = [
  {
    icon: FileText,
    title: "Unlimited Travel Blueprints",
    blurb: "Export a polished PDF for every trip — as many as you want.",
  },
  {
    icon: BookmarkCheck,
    title: "Saved Trips",
    blurb: "Keep every trip you plan, with full history and quick reload.",
  },
  {
    icon: ListChecks,
    title: "Premium Checklists",
    blurb: "Deeper prep checklists tailored to destination and trip style.",
  },
  {
    icon: TrendingUp,
    title: "Live Savings Tracker",
    blurb:
      "Live progress bars, pacing insights, and a monthly target that keeps you on schedule.",
  },
];

interface PremiumLockedFeaturesProps {
  isPremium: boolean;
  onUpgrade?: () => void;
}

export function PremiumLockedFeatures({ isPremium, onUpgrade }: PremiumLockedFeaturesProps) {
  if (isPremium) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/5 via-background to-background p-5 print:hidden"
      data-testid="premium-locked-features"
    >
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Sparkles className="w-4 h-4 text-primary" />
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              Coming with Premium
            </p>
          </div>
          <h3 className="text-lg font-serif font-bold text-foreground">
            Plan more, save more
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Lifetime access — $19 one-time
          </p>
        </div>
        {onUpgrade && (
          <button
            onClick={onUpgrade}
            className="text-xs font-medium text-primary hover:underline shrink-0"
            data-testid="link-upgrade-locked-features"
          >
            Upgrade →
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {FEATURES.map((feature) => {
          const Icon = feature.icon;
          return (
            <div
              key={feature.title}
              className="relative rounded-xl border border-border/60 bg-card/60 p-3 overflow-hidden"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-semibold text-foreground">
                      {feature.title}
                    </p>
                    <Lock className="w-3 h-3 text-muted-foreground shrink-0" />
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed mt-0.5">
                    {feature.blurb}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}
