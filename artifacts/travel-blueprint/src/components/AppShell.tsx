import { type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import {
  Home as HomeIcon,
  Map,
  PiggyBank,
  Calculator,
  type LucideIcon,
} from "lucide-react";
import { BrandIcon } from "@/components/Logo";
import { AccountMenu } from "@/components/AccountMenu";
import { useEntitlements } from "@/hooks/useEntitlements";

type TabDef = {
  href: string;
  label: string;
  icon: LucideIcon;
  matches: (path: string) => boolean;
};

// Premium users get the full dashboard experience: Home, Plan, Save.
const PREMIUM_TABS: TabDef[] = [
  {
    href: "/",
    label: "Home",
    icon: HomeIcon,
    matches: (p) => p === "/" || p === "",
  },
  {
    href: "/plan",
    label: "Plan",
    icon: Map,
    matches: (p) => p.startsWith("/plan"),
  },
  {
    href: "/save",
    label: "Save",
    icon: PiggyBank,
    matches: (p) => p.startsWith("/save"),
  },
];

// Free / signed-out users get the calculator + results only — no Home
// dashboard, no Save tab. The first tab is the calculator, labeled "Calculate".
const FREE_TABS: TabDef[] = [
  {
    href: "/",
    label: "Calculate",
    icon: Calculator,
    matches: (p) => p === "/" || p === "" || p.startsWith("/calculate"),
  },
  {
    href: "/plan",
    label: "Plan",
    icon: Map,
    matches: (p) => p.startsWith("/plan"),
  },
];

function useTabs(): TabDef[] {
  const { entitlements } = useEntitlements();
  return entitlements.hasFullAccess ? PREMIUM_TABS : FREE_TABS;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const tabs = useTabs();
  return (
    <div className="min-h-screen bg-background sm:pl-60">
      <DesktopSidebar location={location} tabs={tabs} />
      <div className="pb-20 sm:pb-0">{children}</div>
      <MobileBottomNav location={location} tabs={tabs} />
    </div>
  );
}

function DesktopSidebar({
  location,
  tabs,
}: {
  location: string;
  tabs: TabDef[];
}) {
  return (
    <aside
      aria-label="Primary navigation"
      className="hidden sm:flex fixed inset-y-0 left-0 w-60 bg-card border-r border-border flex-col px-4 py-6 z-40"
    >
      <Link
        href="/"
        className="flex items-center gap-2 px-2 mb-8 group"
        aria-label="MyTravelPal home"
      >
        <BrandIcon className="w-8 h-8 text-primary" />
        <div className="leading-tight">
          <p className="font-serif font-bold text-base text-foreground">
            MyTravelPal
          </p>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
            Travel planner
          </p>
        </div>
      </Link>

      <nav className="flex flex-col gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.matches(location);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-foreground/80 hover:bg-muted hover:text-foreground"
              }`}
              aria-current={active ? "page" : undefined}
            >
              <Icon className="w-5 h-5" />
              {tab.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto pt-4 border-t border-border">
        <AccountMenu variant="sidebar" />
      </div>
    </aside>
  );
}

function MobileBottomNav({
  location,
  tabs,
}: {
  location: string;
  tabs: TabDef[];
}) {
  return (
    <nav
      aria-label="Primary navigation"
      className="sm:hidden fixed bottom-0 inset-x-0 z-50 bg-card border-t border-border pb-[env(safe-area-inset-bottom,0)] print:hidden"
    >
      <ul
        className="grid"
        style={{
          gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))`,
        }}
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.matches(location);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold uppercase tracking-wider transition-colors ${
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                aria-current={active ? "page" : undefined}
              >
                <Icon className={`w-5 h-5 ${active ? "" : "opacity-80"}`} />
                {tab.label}
              </Link>
            </li>
          );
        })}
        <li>
          <AccountMenu variant="compact" />
        </li>
      </ul>
    </nav>
  );
}
