import { User, Users } from "lucide-react";
import { useSavingsGoal } from "@/lib/savingsGoal";

type Props = {
  travelers: number;
  size?: "sm" | "md";
  className?: string;
};

/**
 * Segmented control letting the user choose whether their savings goal tracks
 * "My share" (default) or the "Full group" total. Bound to the shared
 * savings-goal context, so changing it here updates Home, Plan, and Save at
 * once. Hidden for solo trips, where the two are identical.
 */
export function SavingForToggle({ travelers, size = "md", className = "" }: Props) {
  const { basis, setBasis } = useSavingsGoal();
  if (travelers <= 1) return null;

  const pad = size === "sm" ? "px-2.5 py-1" : "px-3 py-1.5";
  const text = size === "sm" ? "text-[11px]" : "text-xs";
  const icon = size === "sm" ? "w-3 h-3" : "w-3.5 h-3.5";

  return (
    <div
      role="tablist"
      aria-label="Saving for"
      className={`inline-flex rounded-full border border-border bg-card p-0.5 font-semibold shadow-sm ${text} ${className}`}
      data-testid="saving-for-toggle"
    >
      <button
        type="button"
        role="tab"
        aria-pressed={basis === "share"}
        onClick={() => setBasis("share")}
        className={`inline-flex items-center gap-1 rounded-full transition-colors ${pad} ${
          basis === "share"
            ? "bg-primary text-primary-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
        data-testid="toggle-saving-share"
      >
        <User className={icon} />
        My share
      </button>
      <button
        type="button"
        role="tab"
        aria-pressed={basis === "group"}
        onClick={() => setBasis("group")}
        className={`inline-flex items-center gap-1 rounded-full transition-colors ${pad} ${
          basis === "group"
            ? "bg-primary text-primary-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
        data-testid="toggle-saving-group"
      >
        <Users className={icon} />
        Full group
      </button>
    </div>
  );
}
