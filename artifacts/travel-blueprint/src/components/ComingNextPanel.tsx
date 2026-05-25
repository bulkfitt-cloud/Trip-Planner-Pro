import { type LucideIcon } from "lucide-react";

export function ComingNextPanel({
  icon: Icon,
  eyebrow,
  title,
  body,
}: {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  body: string;
}) {
  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 sm:px-6 py-12">
      <div className="max-w-md w-full bg-card rounded-3xl border border-border shadow-sm p-6 sm:p-8 text-center">
        <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
          <Icon className="w-7 h-7" />
        </div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground mb-1.5">
          {eyebrow}
        </p>
        <h2 className="font-serif font-bold text-xl sm:text-2xl text-foreground leading-tight mb-2">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground leading-relaxed">{body}</p>
      </div>
    </div>
  );
}
