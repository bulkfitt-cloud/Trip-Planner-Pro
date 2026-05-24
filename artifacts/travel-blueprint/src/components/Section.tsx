import { useContext } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { SectionPrintModeContext, useSection } from "@/lib/sections";
import type { ReactNode } from "react";

const cardVariants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0 },
};

type Props = {
  id: string;
  title: string;
  icon?: LucideIcon;
  defaultOpen?: boolean;
  /** Optional element rendered next to the title (e.g. badge). */
  badge?: ReactNode;
  /** When provided, replaces the default body padding wrapper. */
  bodyClassName?: string;
  /** Tighten/loosen padding for compact sections. */
  className?: string;
  children: ReactNode;
};

/**
 * A collapsible card section. Outer shell matches the rest of the dashboard
 * (bg-card rounded-2xl border shadow-sm); the header is a button-in-h3
 * accordion control with a chevron that animates the body open/closed via
 * framer-motion.
 *
 * Each Section registers itself with the SectionsProvider so the sticky
 * SectionNav and "Expand all / Collapse all" controls can drive it.
 *
 * When rendered inside a <SectionPrintMode> wrapper (e.g. the hidden print
 * copy of the Dashboard), the section renders as a static, fully-expanded
 * card with no interactive header, no DOM ids, and no provider registration
 * — so the print output is always complete and never produces duplicate ids.
 */
export function Section({
  id,
  title,
  icon: Icon,
  defaultOpen = false,
  badge,
  bodyClassName,
  className = "",
  children,
}: Props) {
  const printMode = useContext(SectionPrintModeContext);

  if (printMode) {
    return (
      <div
        className={`bg-card rounded-2xl shadow-sm border border-border overflow-hidden ${className}`}
      >
        <div className="flex items-center gap-2 px-4 sm:px-5 py-3.5 sm:py-4">
          {Icon && <Icon className="w-4 h-4 text-primary shrink-0" />}
          <h3 className="text-sm font-semibold text-foreground m-0">{title}</h3>
          {badge && <span className="shrink-0 ml-1">{badge}</span>}
        </div>
        <div
          className={
            bodyClassName ??
            "px-4 sm:px-5 pb-4 sm:pb-5 pt-1 border-t border-border/60"
          }
        >
          {children}
        </div>
      </div>
    );
  }

  return <InteractiveSection
    id={id}
    title={title}
    icon={Icon}
    defaultOpen={defaultOpen}
    badge={badge}
    bodyClassName={bodyClassName}
    className={className}
  >{children}</InteractiveSection>;
}

function InteractiveSection({
  id,
  title,
  icon: Icon,
  defaultOpen = false,
  badge,
  bodyClassName,
  className = "",
  children,
}: Props) {
  const { open, toggle } = useSection(id, title, defaultOpen);
  const headerId = `section-h-${id}`;
  const bodyId = `section-b-${id}`;

  return (
    <motion.div
      id={`section-${id}`}
      variants={cardVariants}
      className={`bg-card rounded-2xl shadow-sm border border-border overflow-hidden scroll-mt-24 ${className}`}
      data-testid={`section-${id}`}
    >
      {/* WAI-ARIA accordion pattern: button nested inside an h3. */}
      <h3 className="m-0">
        <button
          type="button"
          id={headerId}
          onClick={toggle}
          aria-expanded={open}
          aria-controls={bodyId}
          className="w-full flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 text-left hover:bg-muted/30 active:bg-muted/40 transition-colors"
          data-testid={`section-toggle-${id}`}
        >
          <span className="flex items-center gap-2 min-w-0 flex-1">
            {Icon && <Icon className="w-4 h-4 text-primary shrink-0" />}
            <span className="text-sm font-semibold text-foreground truncate">
              {title}
            </span>
            {badge && <span className="shrink-0">{badge}</span>}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="body"
            id={bodyId}
            role="region"
            aria-labelledby={headerId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div
              className={
                bodyClassName ??
                "px-4 sm:px-5 pb-4 sm:pb-5 pt-1 border-t border-border/60"
              }
            >
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
