import { useState, useEffect, lazy, Suspense } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { TripFormData, tripFormSchema, defaultTripData } from "@/lib/schema";
import { TripForm } from "@/components/TripForm";
import { PremiumTeaser } from "@/components/PremiumTeaser";
import { motion } from "framer-motion";
import { PlaneTakeoff, Map, Loader2, CheckCircle2, LogIn, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthState } from "@/lib/auth";
import { useQuery, useMutation } from "@tanstack/react-query";
import { fetchCurrentTrip, saveCurrentTrip } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useEntitlements } from "@/hooks/useEntitlements";

const Dashboard = lazy(() =>
  import("@/components/Dashboard").then((m) => ({ default: m.Dashboard })),
);
const Checklists = lazy(() =>
  import("@/components/Checklists").then((m) => ({ default: m.Checklists })),
);

function ResultsFallback() {
  return (
    <div className="flex items-center justify-center py-16">
      <Loader2 className="w-6 h-6 animate-spin text-primary" />
    </div>
  );
}

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function deserializeTripData(data: Record<string, unknown>): TripFormData {
  return tripFormSchema.parse({
    ...data,
    startDate: new Date(data.startDate as string),
  });
}

export default function Home() {
  const [calculatedData, setCalculatedData] = useState<TripFormData | null>(null);
  const [saveStatus, setSaveStatus] = useState<"saving" | "saved" | "error" | null>(null);

  const { isSignedIn, isLoaded, user, signOut } = useAuthState();
  const isAdmin = useIsAdmin();
  const { toast } = useToast();
  const { refresh: refreshEntitlements } = useEntitlements();

  // Handle Stripe Checkout return: ?premium=success or ?premium=cancelled.
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const params = new URLSearchParams(window.location.search);
    const status = params.get("premium");
    if (!status) return undefined;

    if (status === "success") {
      toast({
        title: "Welcome to Premium!",
        description:
          "Your MyTravelPal Premium lifetime access is active. Enjoy unlimited Travel Blueprints.",
      });
      // Webhook may take a moment — poll briefly to pick up the new status.
      void refreshEntitlements();
      const t1 = setTimeout(() => void refreshEntitlements(), 1500);
      const t2 = setTimeout(() => void refreshEntitlements(), 4000);
      // Clean the URL without reloading.
      params.delete("premium");
      params.delete("session_id");
      const qs = params.toString();
      window.history.replaceState(
        {},
        "",
        window.location.pathname + (qs ? `?${qs}` : ""),
      );
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }

    if (status === "cancelled") {
      toast({
        title: "Checkout cancelled",
        description: "No charge was made. You can upgrade any time.",
      });
      params.delete("premium");
      const qs = params.toString();
      window.history.replaceState(
        {},
        "",
        window.location.pathname + (qs ? `?${qs}` : ""),
      );
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const form = useForm<TripFormData>({
    resolver: zodResolver(tripFormSchema),
    defaultValues: defaultTripData,
  });

  const { data: savedTrip, isLoading: isLoadingTrip } = useQuery({
    queryKey: ["current-trip"],
    queryFn: fetchCurrentTrip,
    enabled: isLoaded && !!isSignedIn,
    retry: 1,
  });

  useEffect(() => {
    if (savedTrip) {
      try {
        const deserialized = deserializeTripData(savedTrip as Record<string, unknown>);
        form.reset(deserialized);
        setCalculatedData(deserialized);
      } catch {
        // Deserialization failed — show the empty form so the user can start fresh
      }
    }
  }, [savedTrip]);

  const saveMutation = useMutation({
    mutationFn: (data: TripFormData) => saveCurrentTrip(data),
    onMutate: () => setSaveStatus("saving"),
    onSuccess: () => {
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus(null), 2500);
    },
    onError: () => {
      setSaveStatus("error");
      setTimeout(() => setSaveStatus(null), 3000);
    },
  });

  function onSubmit(data: TripFormData) {
    setCalculatedData(data);
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (isSignedIn) {
      saveMutation.mutate(data);
    }
  }

  function handleUpdateData(data: TripFormData) {
    setCalculatedData(data);
    if (isSignedIn) {
      saveMutation.mutate(data);
    }
  }

  const showTripLoader = isLoaded && isSignedIn && isLoadingTrip;

  return (
    <div className="min-h-screen bg-background pb-12 print:bg-white print:pb-0">
      <header className="bg-primary text-primary-foreground py-8 sm:py-12 px-4 sm:px-6 mb-6 text-center print:hidden relative">
        {/* Auth row */}
        <div className="absolute top-3 right-3 sm:right-4 flex items-center gap-2 flex-wrap justify-end">
          {isLoaded && isSignedIn && (
            <>
              <span className="hidden sm:inline text-xs text-primary-foreground/60 truncate max-w-[160px]">
                {user?.emailAddresses[0]?.emailAddress}
              </span>
              {saveStatus === "saving" && (
                <span className="text-xs text-primary-foreground/70 flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span className="hidden sm:inline">Saving…</span>
                </span>
              )}
              {saveStatus === "saved" && (
                <span className="text-xs text-primary-foreground/70 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span className="hidden sm:inline">Saved</span>
                </span>
              )}
              {saveStatus === "error" && (
                <span className="text-xs text-red-200 hidden sm:inline">Save failed</span>
              )}
              {isAdmin && (
                <Link
                  href="/admin"
                  className="text-xs text-primary-foreground/75 hover:text-primary-foreground border border-primary-foreground/20 hover:border-primary-foreground/50 px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1"
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span className="hidden sm:inline">Admin</span>
                </Link>
              )}
              <button
                onClick={() => signOut({ redirectUrl: basePath || "/" })}
                className="text-xs text-primary-foreground/75 hover:text-primary-foreground border border-primary-foreground/20 hover:border-primary-foreground/50 px-2.5 py-1 rounded-lg transition-colors"
              >
                Sign out
              </button>
            </>
          )}
          {isLoaded && !isSignedIn && (
            <a
              href={`${basePath}/sign-in`}
              className="text-xs text-primary-foreground/75 hover:text-primary-foreground border border-primary-foreground/20 hover:border-primary-foreground/50 px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1"
            >
              <LogIn className="w-3 h-3" />
              Sign in to save
            </a>
          )}
        </div>

        <div className="max-w-4xl mx-auto flex flex-col items-center gap-4">
          <div className="bg-white/10 p-4 rounded-full inline-block backdrop-blur-sm">
            <PlaneTakeoff className="w-8 h-8" />
          </div>
          <p className="text-primary-foreground/60 text-sm font-medium uppercase tracking-widest">
            MyTravelPal
          </p>
          <h1 className="text-3xl md:text-5xl font-serif font-bold tracking-tight max-w-xl leading-tight">
            Stop guessing how much your dream trip will cost.
          </h1>
          <p className="text-primary-foreground/75 max-w-md text-base md:text-lg leading-relaxed">
            MyTravelPal helps you calculate, save, and confidently plan
            your next trip without overspending.
          </p>
          <a
            href="#planner"
            className="mt-2 inline-flex items-center gap-2 bg-white text-primary font-semibold px-6 py-3 rounded-xl shadow-md hover:bg-white/90 active:scale-95 transition-all duration-150 text-sm md:text-base"
          >
            <PlaneTakeoff className="w-4 h-4" />
            Build My Trip Plan
          </a>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6">
        {showTripLoader ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-muted-foreground">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm">Loading your saved trip…</p>
          </div>
        ) : !calculatedData ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div
              id="planner"
              className="bg-card shadow-xl rounded-2xl p-4 sm:p-8 border border-border"
            >
              <h2 className="text-xl sm:text-2xl font-serif font-bold mb-4 text-foreground flex items-center gap-2">
                <Map className="w-6 h-6 text-primary" />
                Plan Your Next Adventure
              </h2>
              {isLoaded && !isSignedIn && (
                <div className="mb-5 p-3 rounded-xl bg-primary/5 border border-primary/15 flex items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Sign in</span>{" "}
                    to save your trip and access it from any device.
                  </p>
                  <a
                    href={`${basePath}/sign-in`}
                    className="shrink-0 text-xs font-semibold text-primary hover:text-primary/80 underline underline-offset-2"
                  >
                    Sign in
                  </a>
                </div>
              )}
              <TripForm form={form} onSubmit={onSubmit} />
            </div>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-5"
          >
            <div className="print:hidden">
              <button
                onClick={() => setCalculatedData(null)}
                className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors flex items-center gap-1 mb-4"
              >
                ← Edit trip details
              </button>

              <Tabs defaultValue="dashboard" className="w-full">
                <TabsList className="grid w-full grid-cols-2 max-w-md mx-auto mb-8 bg-muted/50 p-1">
                  <TabsTrigger
                    value="dashboard"
                    className="rounded-xl data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                  >
                    Dashboard
                  </TabsTrigger>
                  <TabsTrigger
                    value="checklists"
                    className="rounded-xl data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                  >
                    Checklists
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="dashboard" className="mt-0">
                  <Suspense fallback={<ResultsFallback />}>
                    <Dashboard data={calculatedData} onUpdateData={handleUpdateData} />
                  </Suspense>
                </TabsContent>
                <TabsContent value="checklists" className="mt-0">
                  <Suspense fallback={<ResultsFallback />}>
                    <Checklists key={calculatedData.tripType} tripType={calculatedData.tripType} />
                  </Suspense>
                </TabsContent>
              </Tabs>
            </div>

            <div className="hidden print:block space-y-8">
              <Suspense fallback={<ResultsFallback />}>
                <Dashboard data={calculatedData} onUpdateData={handleUpdateData} />
                <div className="print-page-break"></div>
                <Checklists key={calculatedData.tripType} tripType={calculatedData.tripType} />
              </Suspense>
            </div>
          </motion.div>
        )}

        <div className="mt-8 print:hidden">
          <PremiumTeaser />
        </div>
      </main>
    </div>
  );
}
