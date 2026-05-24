import { User, Users } from "lucide-react";
import { useCostView } from "@/lib/costView";

type Props = {
  travelers: number;
  /** Compact variant — smaller padding, used inside cramped headers. */
  size?: "sm" | "md";
  className?: string;
};

/**
 * Segmented control letting the user flip between viewing trip totals as
 * "Your share" (default) or "Group total". Hidden automatically for solo
 * trips since the two views would be identical.
 */
export function CostViewToggle({
  travelers,
  size = "md",
  className = "",
}: Props) {
  const { mode, setMode } = useCostView();
  if (travelers <= 1) return null;

  const pad = size === "sm" ? "px-2 py-0.5" : "px-3 py-1.5";
  const text = size === "sm" ? "text-[10px]" : "text-xs";
  const icon = size === "sm" ? "w-3 h-3" : "w-3.5 h-3.5";

  return (
    <div
      role="tablist"
      aria-label="Cost display"
      className={`inline-flex rounded-full border border-border bg-card p-0.5 font-semibold shadow-sm ${text} ${className}`}
      data-testid="cost-view-toggle"
    >
      <button
        type="button"
        role="tab"
        aria-pressed={mode === "individual"}
        onClick={() => setMode("individual")}
        className={`inline-flex items-center gap-1 rounded-full transition-colors ${pad} ${
          mode === "individual"
            ? "bg-primary text-primary-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
        data-testid="toggle-cost-individual"
      >
        <User className={icon} />
        Your share
      </button>
      <button
        type="button"
        role="tab"
        aria-pressed={mode === "group"}
        onClick={() => setMode("group")}
        className={`inline-flex items-center gap-1 rounded-full transition-colors ${pad} ${
          mode === "group"
            ? "bg-primary text-primary-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
        data-testid="toggle-cost-group"
      >
        <Users className={icon} />
        Group total
      </button>
    </div>
  );
}
