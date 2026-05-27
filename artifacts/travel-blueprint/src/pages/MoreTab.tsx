import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Loader2,
  Download,
  Printer,
  Copy as CopyIcon,
  Users,
  CreditCard,
  UserCircle,
  Settings,
  LogOut,
  ChevronRight,
  Check,
  MoreHorizontal,
  type LucideIcon,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TabEmptyState } from "@/components/TabEmptyState";
import { ExportPDFButton } from "@/components/ExportPDFButton";
import { useActiveTrip } from "@/lib/useActiveTrip";
import { useAuthState } from "@/lib/auth";
import { useEntitlements } from "@/hooks/useEntitlements";
import type { TripFormData } from "@/lib/schema";
import { calculateTripFinances } from "@/lib/calculations";
import { format } from "date-fns";

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

function buildSummary(data: TripFormData): string {
  const stats = calculateTripFinances(data);
  return [
    `My Travel Plan — ${data.destination}`,
    `${format(data.startDate, "MMM d, yyyy")} • ${data.tripLength} days • ${data.travelers} traveler${data.travelers > 1 ? "s" : ""}`,
    `Total cost: ${fmt(stats.totalCost)}`,
    `Already saved: ${fmt(data.amountSaved)}`,
    `Remaining: ${fmt(stats.remainingNeeded)}`,
    `Save ${fmt(stats.monthlySavings)}/month to be ready by departure.`,
    `Powered by MyTravelPal`,
  ].join("\n");
}

interface MenuItemProps {
  icon: LucideIcon;
  label: string;
  hint?: string;
  onClick?: () => void;
  href?: string;
  destructive?: boolean;
  trailing?: React.ReactNode;
  disabled?: boolean;
}

function MenuItem({
  icon: Icon,
  label,
  hint,
  onClick,
  href,
  destructive,
  trailing,
  disabled,
}: MenuItemProps) {
  const inner = (
    <div
      className={`flex items-center gap-3 px-4 py-3.5 ${disabled ? "opacity-50" : "hover:bg-muted/60 active:bg-muted"} transition-colors`}
    >
      <div
        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
          destructive
            ? "bg-red-50 text-red-600"
            : "bg-primary/10 text-primary"
        }`}
      >
        <Icon className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0">
        <p
          className={`text-sm font-semibold ${destructive ? "text-red-700" : "text-foreground"}`}
        >
          {label}
        </p>
        {hint && (
          <p className="text-xs text-muted-foreground truncate">{hint}</p>
        )}
      </div>
      {trailing ?? (
        <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
      )}
    </div>
  );

  if (disabled) {
    return <div className="block">{inner}</div>;
  }
  if (href) {
    return (
      <Link href={href} className="block">
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className="block w-full text-left">
      {inner}
    </button>
  );
}

function MenuGroup({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      {title && (
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground px-1 mb-2">
          {title}
        </h2>
      )}
      <div className="bg-card border border-border rounded-2xl overflow-hidden divide-y divide-border">
        {children}
      </div>
    </section>
  );
}

/**
 * MORE tab — clean tools / settings menu.
 * Sections: Sharing (Export PDF, Print, Copy Summary), Trip Tools (Group
 * Splitter), Account (Billing, Profile), Sign out.
 */
export default function MoreTab() {
  const [, setLocation] = useLocation();
  const { isLoaded, isSignedIn, user, signOut } = useAuthState();
  const { entitlements } = useEntitlements();
  const { isLoading, parsed } = useActiveTrip();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      setLocation("/sign-in?redirect=/more");
    }
  }, [isLoaded, isSignedIn, setLocation]);

  if (!isLoaded || isLoading) {
    return (
      <AppShell>
        <div className="flex min-h-[60dvh] items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      </AppShell>
    );
  }

  const handlePrint = () => window.print();
  const handleCopy = async () => {
    if (!parsed) return;
    try {
      await navigator.clipboard.writeText(buildSummary(parsed));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };
  const handleSignOut = async () => {
    await signOut({ redirectUrl: "/" });
  };

  const email = user?.emailAddresses?.[0]?.emailAddress ?? "";

  return (
    <AppShell>
      <div className="max-w-2xl mx-auto px-3 sm:px-0 py-4 sm:py-6 space-y-5">
        <header className="px-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground mb-1">
            More
          </p>
          <h1 className="font-serif font-bold text-2xl sm:text-3xl text-foreground">
            Tools &amp; account
          </h1>
        </header>

        {!parsed ? (
          <TabEmptyState
            icon={MoreHorizontal}
            eyebrow="Sharing"
            title="No trip to share yet."
            body="Plan a trip and you'll be able to export it as a PDF, print it, or copy a summary from here."
          />
        ) : (
          <MenuGroup title="Sharing">
            <div className="px-4 py-3.5 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
                <Download className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  Export Travel Blueprint PDF
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  Full one-page summary you can save or share.
                </p>
              </div>
              <ExportPDFButton data={parsed} />
            </div>
            <MenuItem
              icon={Printer}
              label="Print / Save as PDF"
              hint="Opens your browser print dialog."
              onClick={handlePrint}
            />
            <MenuItem
              icon={CopyIcon}
              label="Copy Summary"
              hint="Quick text summary to paste anywhere."
              onClick={handleCopy}
              trailing={
                copied ? (
                  <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Copied
                  </span>
                ) : undefined
              }
            />
          </MenuGroup>
        )}

        <MenuGroup title="Trip tools">
          <MenuItem
            icon={Users}
            label="Group Expense Splitter"
            hint={
              entitlements.isPremium
                ? "Open from the Save tab to manage splits."
                : "Premium feature — see the Save tab to learn more."
            }
            href="/save"
          />
        </MenuGroup>

        <MenuGroup title="Account">
          <MenuItem
            icon={CreditCard}
            label="Billing &amp; subscription"
            hint={
              entitlements.isPremium
                ? "Premium — manage payment method"
                : "Free plan — upgrade for premium tools"
            }
            href="/billing"
          />
          <MenuItem
            icon={UserCircle}
            label="Profile"
            hint={email || "Manage your account"}
            href="/billing"
          />
          <MenuItem
            icon={Settings}
            label="Settings"
            hint="Notifications, currency, and preferences — coming soon."
            disabled
            trailing={
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Soon
              </span>
            }
          />
        </MenuGroup>

        <MenuGroup>
          <MenuItem
            icon={LogOut}
            label="Sign out"
            destructive
            onClick={handleSignOut}
            trailing={<span />}
          />
        </MenuGroup>

        <p className="text-center text-xs text-muted-foreground pt-2">
          MyTravelPal — travel planning made simple.
        </p>
      </div>
    </AppShell>
  );
}
