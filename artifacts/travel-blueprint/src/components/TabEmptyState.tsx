import { Link } from "wouter";
import { Plus, type LucideIcon } from "lucide-react";

interface TabEmptyStateProps {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  body: string;
}

/**
 * Shown inside Plan / Save / More when the signed-in user has no saved trip
 * yet. Drives them to create one.
 */
export function TabEmptyState({
  icon: Icon,
  eyebrow,
  title,
  body,
}: TabEmptyStateProps) {
  return (
    <div className="max-w-md mx-auto mt-10 px-2">
      <div className="bg-card border border-border rounded-3xl p-6 sm:p-8 text-center shadow-sm">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary/10 text-primary mb-4">
          <Icon className="w-6 h-6" />
        </div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground mb-2">
          {eyebrow}
        </p>
        <h2 className="font-serif font-bold text-xl sm:text-2xl text-foreground mb-2">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground leading-relaxed mb-5">
          {body}
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-semibold px-4 py-2.5 rounded-xl hover:bg-primary/90 active:scale-95 transition-all text-sm"
        >
          <Plus className="w-4 h-4" /> Plan your first trip
        </Link>
      </div>
    </div>
  );
}
