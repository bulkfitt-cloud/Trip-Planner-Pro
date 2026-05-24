import { useSections, scrollToSection } from "@/lib/sections";
import { Maximize2, Minimize2 } from "lucide-react";

/**
 * Sticky mini-navigation that lives just under the dashboard heading.
 * Renders one chip per registered section and lets the user jump to it
 * (and auto-opens the section if it's currently collapsed). Also exposes
 * the global "Expand all / Collapse all" controls.
 */
export function SectionNav() {
  const { order, sections, setOpen, openAll, closeAll } = useSections();

  if (order.length === 0) return null;

  const allOpen = order.every((id) => sections[id]?.open);

  return (
    <div
      className="sticky top-0 z-20 -mx-2 sm:-mx-0 bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70 border-b border-border/60 print:hidden"
      data-testid="section-nav"
    >
      <div className="flex items-center gap-2 px-2 sm:px-1 py-2">
        <div
          className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto scrollbar-none"
          style={{ scrollbarWidth: "none" }}
        >
          {order.map((id) => {
            const s = sections[id];
            if (!s) return null;
            const isOpen = s.open;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setOpen(id, true);
                  // Defer the scroll so the open animation has a frame to
                  // start expanding before we compute the target position.
                  requestAnimationFrame(() => scrollToSection(id));
                }}
                className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors border ${
                  isOpen
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-muted-foreground border-border hover:text-foreground"
                }`}
                data-testid={`nav-chip-${id}`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isOpen ? "bg-primary-foreground/80" : "bg-muted-foreground/40"
                  }`}
                />
                {s.title}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={allOpen ? closeAll : openAll}
          className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground px-2 py-1 rounded-md hover:bg-muted/40 transition-colors"
          aria-label={allOpen ? "Collapse all sections" : "Expand all sections"}
          data-testid="button-toggle-all-sections"
        >
          {allOpen ? (
            <>
              <Minimize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Collapse all</span>
            </>
          ) : (
            <>
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Expand all</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
