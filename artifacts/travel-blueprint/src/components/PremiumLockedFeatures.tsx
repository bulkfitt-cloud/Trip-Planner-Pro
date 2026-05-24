import {
  Lock,
  Sparkles,
  FileDown,
  Wand2,
  BookmarkPlus,
  LineChart,
  Users,
  ArrowRight,
} from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { useUpgradeModal } from "@/lib/upgradeModal";
import type { UpgradeTrigger } from "@/components/UpgradeModal";

interface PremiumLockedFeaturesProps {
  isPremium: boolean;
}

type LockedFeature = {
  id: string;
  icon: typeof FileDown;
  title: string;
  blurb: string;
  trigger: UpgradeTrigger;
  preview: React.ReactNode;
};

export function PremiumLockedFeatures({ isPremium }: PremiumLockedFeaturesProps) {
  const { open } = useUpgradeModal();
  if (isPremium) return null;

  const features: LockedFeature[] = [
    {
      id: "exports",
      icon: FileDown,
      title: "Unlimited exports",
      blurb: "Export a polished PDF blueprint for every trip — as many as you want.",
      trigger: "export_limit",
      preview: <ExportsPreview />,
    },
    {
      id: "ai",
      icon: Wand2,
      title: "AI recommendations",
      blurb: "Smart nudges that find the fastest way to fund your trip on time.",
      trigger: "generic",
      preview: <AIPreview />,
    },
    {
      id: "saving",
      icon: BookmarkPlus,
      title: "Multi-trip saving",
      blurb: "Keep every trip you plan with full history and quick reload.",
      trigger: "save_limit",
      preview: <SavingPreview />,
    },
    {
      id: "analytics",
      icon: LineChart,
      title: "Advanced analytics",
      blurb: "See pacing, category trends, and where your money really goes.",
      trigger: "generic",
      preview: <AnalyticsPreview />,
    },
    {
      id: "shared",
      icon: Users,
      title: "Shared planning",
      blurb: "Plan alongside your travel partners and split expenses cleanly.",
      trigger: "generic",
      preview: <SharedPreview />,
    },
  ];

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/5 via-background to-background p-4 sm:p-5 print:hidden"
      data-testid="premium-locked-features"
      aria-labelledby="premium-locked-heading"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 mb-1">
            <Sparkles className="w-4 h-4 text-primary" />
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
              Premium preview
            </p>
          </div>
          <h3
            id="premium-locked-heading"
            className="text-lg font-serif font-bold text-foreground leading-tight"
          >
            Plan more, save more
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            A peek at what's inside. Lifetime access — $19 one-time.
          </p>
        </div>
        <Button
          size="sm"
          className="h-9 gap-1.5 shrink-0"
          onClick={() => open("generic")}
          data-testid="button-unlock-premium-header"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Unlock Premium
        </Button>
      </div>

      {/* Feature grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {features.map((f) => (
          <FeatureCard
            key={f.id}
            feature={f}
            onUnlock={() => open(f.trigger)}
          />
        ))}
      </div>
    </motion.section>
  );
}

function FeatureCard({
  feature,
  onUnlock,
}: {
  feature: LockedFeature;
  onUnlock: () => void;
}) {
  const Icon = feature.icon;
  return (
    <div
      className="group relative rounded-xl border border-border bg-card overflow-hidden flex flex-col"
      data-testid={`card-locked-${feature.id}`}
    >
      {/* Blurred preview */}
      <div className="relative h-24 bg-muted/40 border-b border-border overflow-hidden">
        <div
          className="absolute inset-0 p-3 select-none pointer-events-none [filter:blur(2.5px)] opacity-80"
          aria-hidden
        >
          {feature.preview}
        </div>
        {/* Soft fade over the blur for extra premium feel */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-card/85 via-card/20 to-transparent pointer-events-none"
          aria-hidden
        />
        {/* Lock chip */}
        <div className="absolute top-2 right-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-background/90 border border-border text-[10px] font-semibold uppercase tracking-wider text-muted-foreground backdrop-blur-sm">
          <Lock className="w-3 h-3" />
          Locked
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 p-3 flex flex-col gap-2">
        <div className="flex items-start gap-2">
          <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
            <Icon className="w-3.5 h-3.5 text-primary" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground leading-tight">
              {feature.title}
            </p>
            <p className="text-[11px] text-muted-foreground leading-relaxed mt-0.5">
              {feature.blurb}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onUnlock}
          className="mt-auto self-start inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-primary hover:underline"
          data-testid={`button-unlock-${feature.id}`}
        >
          Unlock Premium
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

/* ---------- Tiny mock previews — purely decorative, blurred in card ---------- */

function ExportsPreview() {
  return (
    <div className="flex gap-1.5 h-full">
      {["Bali_Blueprint", "Tokyo_Plan", "Paris_Trip"].map((name, i) => (
        <div
          key={name}
          className="flex-1 rounded-md bg-background border border-border p-1.5 flex flex-col gap-1"
          style={{ transform: `translateY(${i * 2}px)` }}
        >
          <div className="h-1 w-3/4 rounded bg-primary/60" />
          <div className="h-0.5 w-full rounded bg-muted-foreground/30" />
          <div className="h-0.5 w-5/6 rounded bg-muted-foreground/30" />
          <div className="h-0.5 w-2/3 rounded bg-muted-foreground/30" />
          <p className="text-[7px] text-muted-foreground mt-auto truncate">
            {name}.pdf
          </p>
        </div>
      ))}
    </div>
  );
}

function AIPreview() {
  const tips = [
    "Shift flights 2 weeks for ~18% off",
    "Trim lodging to stay on pace",
    "Add $120/month to fund by July",
  ];
  return (
    <div className="flex flex-col gap-1.5">
      {tips.map((t, i) => (
        <div
          key={i}
          className="flex items-start gap-1.5 rounded-md bg-background border border-border px-2 py-1"
        >
          <Sparkles className="w-2.5 h-2.5 text-primary shrink-0 mt-0.5" />
          <p className="text-[9px] text-foreground/90 leading-tight truncate">
            {t}
          </p>
        </div>
      ))}
    </div>
  );
}

function SavingPreview() {
  const trips = [
    { name: "Bali", date: "Mar 2026", color: "bg-emerald-400" },
    { name: "Tokyo", date: "Sep 2026", color: "bg-sky-400" },
    { name: "Paris", date: "Dec 2026", color: "bg-amber-400" },
  ];
  return (
    <div className="flex flex-col gap-1">
      {trips.map((t) => (
        <div
          key={t.name}
          className="flex items-center justify-between rounded-md bg-background border border-border px-2 py-1"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span className={`w-1.5 h-1.5 rounded-full ${t.color}`} />
            <p className="text-[10px] font-semibold text-foreground truncate">
              {t.name}
            </p>
          </div>
          <p className="text-[9px] text-muted-foreground tabular-nums">
            {t.date}
          </p>
        </div>
      ))}
    </div>
  );
}

function AnalyticsPreview() {
  const bars = [40, 65, 30, 80, 55, 90, 70];
  return (
    <div className="flex items-end gap-1 h-full pt-2">
      {bars.map((h, i) => (
        <div
          key={i}
          className="flex-1 rounded-sm bg-gradient-to-t from-primary/70 to-primary/40"
          style={{ height: `${h}%` }}
        />
      ))}
    </div>
  );
}

function SharedPreview() {
  const people = [
    { initials: "AL", color: "bg-emerald-100 text-emerald-800" },
    { initials: "JD", color: "bg-sky-100 text-sky-800" },
    { initials: "SM", color: "bg-amber-100 text-amber-800" },
  ];
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex -space-x-1.5">
        {people.map((p) => (
          <span
            key={p.initials}
            className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[9px] font-bold border-2 border-background ${p.color}`}
          >
            {p.initials}
          </span>
        ))}
      </div>
      <div className="rounded-md bg-background border border-border px-2 py-1">
        <p className="text-[9px] text-foreground/90 leading-tight">
          <span className="font-semibold">Jordan</span> added a flight estimate
        </p>
      </div>
    </div>
  );
}
