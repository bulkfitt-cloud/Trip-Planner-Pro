import { useEffect } from "react";
import { useLocation } from "wouter";
import { Loader2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import MyTripsPage from "@/pages/MyTripsPage";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useAuthState } from "@/lib/auth";

export default function TripsTab() {
  const [, setLocation] = useLocation();
  const { isSignedIn, isLoaded } = useAuthState();
  const { entitlements, loaded: entLoaded } = useEntitlements();

  // Free (non-grandfathered) users don't have saved trips — send them home.
  useEffect(() => {
    if (entLoaded && isSignedIn && !entitlements.hasFullAccess) {
      setLocation("/");
    }
  }, [entLoaded, isSignedIn, entitlements.hasFullAccess, setLocation]);

  if (isLoaded && isSignedIn && entLoaded && !entitlements.hasFullAccess) {
    return (
      <AppShell>
        <div className="flex min-h-[60dvh] items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <MyTripsPage />
    </AppShell>
  );
}
