import { useLocation } from "wouter";
import { LogIn, LogOut, CreditCard, User } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useAuthState } from "@/lib/auth";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function initialFrom(email: string | undefined): string {
  if (!email) return "";
  return email.charAt(0).toUpperCase();
}

/**
 * Global account control. Lives in the AppShell so signing in / out is
 * reachable from every tab (Home, Plan, Save, Compare) on both desktop and
 * mobile — not just the calculator hero. `variant` tunes the trigger to its
 * surroundings: a full-width row in the desktop sidebar, a compact icon button
 * in the mobile bottom nav.
 */
export function AccountMenu({
  variant = "sidebar",
}: {
  variant?: "sidebar" | "compact";
}) {
  const [, setLocation] = useLocation();
  const { isLoaded, isSignedIn, user, signOut } = useAuthState();

  const email = user?.emailAddresses[0]?.emailAddress;
  const initial = initialFrom(email);

  // Signed out → a direct sign-in entry point (no menu needed).
  if (isLoaded && !isSignedIn) {
    if (variant === "compact") {
      return (
        <a
          href={`${basePath}/sign-in`}
          className="flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Sign in"
        >
          <LogIn className="w-5 h-5 opacity-80" />
          Sign in
        </a>
      );
    }
    return (
      <a
        href={`${basePath}/sign-in`}
        className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-foreground/80 hover:bg-muted hover:text-foreground transition-colors"
      >
        <LogIn className="w-5 h-5" />
        Sign in
      </a>
    );
  }

  // While auth is still resolving for a returning user, render a neutral
  // placeholder so the control doesn't flash between states.
  if (!isLoaded) {
    if (variant === "compact") {
      return (
        <div className="flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <User className="w-5 h-5 opacity-50" />
          Account
        </div>
      );
    }
    return (
      <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-muted-foreground">
        <User className="w-5 h-5" />
        Account
      </div>
    );
  }

  const trigger =
    variant === "compact" ? (
      <button
        type="button"
        aria-label="Account menu"
        className="flex w-full flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card rounded-lg"
      >
        <span className="grid h-5 w-5 place-items-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
          {initial || <User className="h-3.5 w-3.5" />}
        </span>
        Account
      </button>
    ) : (
      <button
        type="button"
        aria-label="Account menu"
        className="flex w-full items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-foreground/80 hover:bg-muted hover:text-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
      >
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">
          {initial || <User className="h-4 w-4" />}
        </span>
        <span className="min-w-0 flex-1 truncate text-left">
          {email || "Account"}
        </span>
      </button>
    );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent
        align={variant === "compact" ? "center" : "start"}
        side="top"
        sideOffset={8}
        className="w-56 rounded-2xl"
      >
        {email && (
          <>
            <DropdownMenuLabel className="truncate text-xs font-normal text-muted-foreground">
              {email}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem
          className="cursor-pointer rounded-xl"
          onSelect={() => setLocation("/billing")}
        >
          <CreditCard className="mr-2 h-4 w-4" />
          Billing &amp; plan
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="cursor-pointer rounded-xl text-destructive focus:text-destructive"
          onSelect={() => {
            void signOut({ redirectUrl: basePath || "/" });
          }}
        >
          <LogOut className="mr-2 h-4 w-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
