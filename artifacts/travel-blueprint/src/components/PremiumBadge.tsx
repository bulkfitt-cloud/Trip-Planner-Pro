import { Sparkles } from "lucide-react";
import type { BillingPlan } from "@/lib/api";

/**
 * Tiny inline pill marking a premium user. Two visual treatments:
 *  - `solid`  — high-contrast (white-on-primary), for placement on bright headers.
 *  - `subtle` — low-contrast for inline use on neutral backgrounds.
 */
export function PremiumBadge({
  plan,
  variant = "solid",
  className = "",
}: {
  plan?: BillingPlan | null;
  variant?: "solid" | "subtle";
  className?: string;
}) {
  const label =
    plan === "lifetime"
      ? "Premium · Lifetime"
      : plan === "monthly"
        ? "Premium · Monthly"
        : "Premium";

  const styles =
    variant === "solid"
      ? "bg-white/15 text-primary-foreground border-white/25 hover:bg-white/20"
      : "bg-primary/10 text-primary border-primary/20";

  return (
    <span
      className={`inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider border px-2 py-1 rounded-full ${styles} ${className}`}
      data-testid="badge-premium"
    >
      <Sparkles className="w-3 h-3" />
      {label}
    </span>
  );
}
