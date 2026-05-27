import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { TripFormData, tripFormSchema, defaultTripData } from "@/lib/schema";
import { TripForm } from "@/components/TripForm";
import { PremiumTeaser } from "@/components/PremiumTeaser";
import { FreeResultScreen } from "@/components/FreeResultScreen";
import { motion } from "framer-motion";
import { PlaneTakeoff, Map, Loader2, CheckCircle2, LogIn, ShieldCheck, Bookmark, BookmarkCheck, FolderHeart, CreditCard } from "lucide-react";
import { BrandIcon, BRAND_TAGLINE } from "@/components/Logo";
import { PremiumBadge } from "@/components/PremiumBadge";
import { Link } from "wouter";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthState } from "@/lib/auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchCurrentTrip,
  saveCurrentTrip,
  getSavedTrip,
  createSavedTrip,
  updateSavedTrip,
} from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useUpgradeModal } from "@/lib/upgradeModal";
import { SectionPrintMode } from "@/lib/sections";

const Dashboard = lazy(() =>
  import("@/components/Dashboard").then((m) => ({ default: m.Dashboard })),
);
const Checklists = lazy(() =>
  import("@/components/Checklists").then((m) => ({ default: m.Checklists })),
);

function ResultsFallback() {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
      <div className="text-[#2F7A78] animate-pulse">
        <BrandIcon size={40} />
      </div>
      <p className="text-xs font-medium uppercase tracking-widest">Loading…</p>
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
  // "New trip" intent — set once on mount from ?new=1. When true, we skip
  // hydrating the working draft and clear the server-side draft so the
  // planner starts genuinely fresh.
  const [freshTripIntent, setFreshTripIntent] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("new") === "1";
  });
  const [calculatedData, setCalculatedData] = useState<TripFormData | null>(null);
  const [saveStatus, setSaveStatus] = useState<"saving" | "saved" | "error" | null>(null);
  const [activeSavedTripId, setActiveSavedTripId] = useState<string | null>(null);
  const [activeSavedTitle, setActiveSavedTitle] = useState<string | null>(null);
  // Tab is controlled so deep links like /?trip=ID#checklists can open the
  // Checklists tab on arrival.
  const [activeTab, setActiveTab] = useState<string>(() => {
    if (typeof window === "undefined") return "dashboard";
    return window.location.hash === "#checklists" ? "checklists" : "dashboard";
  });

  // Hash → tab + scroll. Runs on mount, whenever the hash changes, and again
  // once trip results are calculated (deep links like /?trip=ID#savings often
  // arrive before the saved trip + dashboard sections finish mounting, so the
  // scroll target doesn't exist yet on first pass).
  useEffect(() => {
    if (typeof window === "undefined") return;

    const sectionIdMap: Record<string, string> = {
      savings: "section-savings-tracker",
      timeline: "section-timeline",
      export: "section-export",
      budget: "section-budget",
      progress: "section-progress",
    };

    const apply = () => {
      const hash = window.location.hash.replace(/^#/, "");
      if (!hash) return;
      if (hash === "checklists") {
        setActiveTab("checklists");
        return;
      }
      const targetId = sectionIdMap[hash] ?? `section-${hash}`;
      setActiveTab("dashboard");

      // Bounded retry: poll up to ~3s for the target to mount, since the
      // dashboard sections may render after async trip data lands.
      let tries = 0;
      const maxTries = 30; // 30 × 100ms = 3s
      const tick = () => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
        if (++tries < maxTries) {
          setTimeout(tick, 100);
        }
      };
      requestAnimationFrame(tick);
    };

    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
    // Re-apply when calculatedData becomes available, so a deep link that
    // arrived before the trip loaded still scrolls once the sections exist.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calculatedData]);

  const { isSignedIn, isLoaded, user, signOut } = useAuthState();
  const isAdmin = useIsAdmin();
  const { toast } = useToast();
  const { entitlements, loaded: entLoaded } = useEntitlements();
  const { open: openUpgrade } = useUpgradeModal();
  const queryClient = useQueryClient();

  // Stripe redirects success → /upgrade-success. Here we only handle the
  // cancelled return.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const status = params.get("premium");
    if (status !== "cancelled") return;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Capture the *original* query intents at mount, before any other effect
  // (e.g. the ?premium=cancelled cleanup) mutates the URL. This is what the
  // premium-home redirect inspects, so the redirect can't race ahead of an
  // intent that's already been stripped.
  const initialIntentRef = useRef<{
    hasNew: boolean;
    hasTrip: boolean;
    hasUpgrade: boolean;
    hasPremium: boolean;
  } | null>(null);
  if (initialIntentRef.current === null) {
    if (typeof window === "undefined") {
      initialIntentRef.current = {
        hasNew: false,
        hasTrip: false,
        hasUpgrade: false,
        hasPremium: false,
      };
    } else {
      const p = new URLSearchParams(window.location.search);
      initialIntentRef.current = {
        hasNew: p.get("new") === "1",
        hasTrip: p.has("trip"),
        hasUpgrade: p.has("upgrade"),
        hasPremium: p.has("premium"),
      };
    }
  }

  // Premium home redirect: signed-in premium users landing on the bare planner
  // root should go to their personalized dashboard instead. Skip when they
  // arrived with an explicit intent (?new=1, ?trip=, ?upgrade=1, ?premium=…).
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isLoaded || !isSignedIn) return;
    if (!entLoaded || !entitlements.hasFullAccess) return;
    const intent = initialIntentRef.current!;
    if (intent.hasNew || intent.hasTrip || intent.hasUpgrade || intent.hasPremium) {
      return;
    }
    window.location.replace(`${basePath}/home`);
  }, [isLoaded, isSignedIn, entLoaded, entitlements.hasFullAccess]);

  const form = useForm<TripFormData>({
    resolver: zodResolver(tripFormSchema),
    defaultValues: defaultTripData,
  });

  // Detect ?trip=ID — when present, load that saved trip instead of the working draft
  const tripIdParam =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("trip")
      : null;

  const { data: requestedSavedTrip, isLoading: isLoadingSaved, error: savedTripError } = useQuery({
    queryKey: ["saved-trip", tripIdParam],
    queryFn: () => getSavedTrip(tripIdParam as string),
    enabled: isLoaded && !!isSignedIn && !!tripIdParam,
    retry: false,
  });

  // If ?trip=ID can't be loaded (deleted, not yours, or server error), inform the user and
  // clean the URL so the planner falls back to the working draft.
  useEffect(() => {
    if (!tripIdParam || !savedTripError) return;
    const err = savedTripError as Error & { status?: number };
    const notFound = err.status === 404 || err.status === 403;
    toast({
      title: notFound ? "Trip not found" : "Could not load trip",
      description: notFound
        ? "That saved trip is no longer available."
        : err.message,
      variant: "destructive",
    });
    const params = new URLSearchParams(window.location.search);
    params.delete("trip");
    const qs = params.toString();
    window.history.replaceState(
      {},
      "",
      window.location.pathname + (qs ? `?${qs}` : ""),
    );
    setActiveSavedTripId(null);
    setActiveSavedTitle(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedTripError, tripIdParam]);

  // Clear active-saved tracking whenever we leave saved-trip mode (no ?trip= param).
  // Prevents the Save button from accidentally overwriting a previously opened saved trip.
  useEffect(() => {
    if (!tripIdParam) {
      setActiveSavedTripId(null);
      setActiveSavedTitle(null);
    }
  }, [tripIdParam]);

  const { data: savedTrip, isLoading: isLoadingTrip } = useQuery({
    queryKey: ["current-trip"],
    queryFn: fetchCurrentTrip,
    enabled: isLoaded && !!isSignedIn && !tripIdParam && !freshTripIntent,
    retry: 1,
  });

  useEffect(() => {
    if (requestedSavedTrip) {
      try {
        const deserialized = deserializeTripData(
          requestedSavedTrip.data as Record<string, unknown>,
        );
        form.reset(deserialized);
        setCalculatedData(deserialized);
        setActiveSavedTripId(requestedSavedTrip.id);
        setActiveSavedTitle(requestedSavedTrip.title);
      } catch {
        toast({
          title: "Could not open trip",
          description: "Trip data appears to be invalid.",
          variant: "destructive",
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedSavedTrip]);

  useEffect(() => {
    if (freshTripIntent) return;
    if (!isLoaded || !isSignedIn) return;
    if (savedTrip && !tripIdParam) {
      try {
        const deserialized = deserializeTripData(savedTrip as Record<string, unknown>);
        form.reset(deserialized);
        setCalculatedData(deserialized);
      } catch {
        // Deserialization failed — show the empty form so the user can start fresh
      }
    }
  }, [savedTrip, tripIdParam, freshTripIntent, isLoaded, isSignedIn]);

  // Handle ?new=1: clear any working draft (server + local), reset the form
  // to defaults, drop the query param, then turn the flag off so future
  // loads behave normally. We wait for auth to load before running so we
  // know whether to also clear the server-side draft; we only drop the
  // guard after that work is done so a late `current-trip` fetch can't
  // re-hydrate the previous draft.
  useEffect(() => {
    if (!freshTripIntent || !isLoaded) return;
    let cancelled = false;

    form.reset(defaultTripData);
    setCalculatedData(null);
    setActiveSavedTripId(null);
    setActiveSavedTitle(null);

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      params.delete("new");
      const qs = params.toString();
      window.history.replaceState(
        {},
        "",
        window.location.pathname + (qs ? `?${qs}` : ""),
      );
    }

    const finish = async () => {
      if (isSignedIn) {
        // Stop any in-flight current-trip fetch and blank its cache so the
        // hydration effect can't apply stale data once the guard drops.
        await queryClient.cancelQueries({ queryKey: ["current-trip"] });
        queryClient.setQueryData(["current-trip"], null);
        try {
          await saveCurrentTrip(defaultTripData);
        } catch {
          // Non-fatal — the user can still plan a new trip locally. We
          // intentionally do NOT invalidate on failure: refetching would
          // pull the stale server draft back and undo the reset.
        }
      }
      if (!cancelled) setFreshTripIntent(false);
    };
    void finish();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freshTripIntent, isLoaded, isSignedIn]);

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

  const saveTripMutation = useMutation({
    mutationFn: async (data: TripFormData) => {
      if (activeSavedTripId) {
        await updateSavedTrip(activeSavedTripId, data, activeSavedTitle ?? undefined);
        return { id: activeSavedTripId, created: false };
      }
      const r = await createSavedTrip(data);
      return { id: r.id, created: true };
    },
    onSuccess: (r) => {
      setActiveSavedTripId(r.id);
      void queryClient.invalidateQueries({ queryKey: ["saved-trips"] });
      toast({
        title: r.created ? "Trip saved to My Trips" : "Trip updated",
        description: r.created
          ? "You can view and edit it anytime from My Trips."
          : "Your changes were saved.",
      });
    },
    onError: (err: Error & { status?: number }) => {
      if (err.status === 403) {
        openUpgrade("save_limit");
        return;
      }
      toast({
        title: "Could not save trip",
        description: err.message,
        variant: "destructive",
      });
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

  const showTripLoader =
    isLoaded &&
    isSignedIn &&
    ((tripIdParam && isLoadingSaved && !calculatedData) ||
      (!tripIdParam && isLoadingTrip));

  // Premium-redirect guard: a signed-in user who landed on the bare planner
  // root with no explicit intent (no ?new=1/?trip/?upgrade/?premium) is about
  // to be redirected to /home (or might be, once entitlements load).
  // Render a loader instead of the marketing hero so premium users never see
  // the landing page flash before the redirect fires.
  const intent = initialIntentRef.current!;
  const hasIntent =
    intent.hasNew || intent.hasTrip || intent.hasUpgrade || intent.hasPremium;
  const redirectPending =
    isLoaded &&
    isSignedIn &&
    !hasIntent &&
    (!entLoaded || entitlements.hasFullAccess);

  if (redirectPending) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-12 print:bg-white print:pb-0">
      <header className="bg-primary text-primary-foreground pt-3 pb-8 sm:pt-0 sm:py-12 px-4 sm:px-6 mb-6 text-center print:hidden relative">
        {/* Auth row — inline on mobile (so it can't overlap the hero), absolute on ≥sm. */}
        <div className="static sm:absolute sm:top-3 sm:right-4 flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end mb-4 sm:mb-0 max-w-full">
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
              {entitlements.isPremium && (
                <Link
                  href="/home"
                  className="text-xs font-semibold text-primary bg-white hover:bg-white/90 px-3 py-1.5 rounded-full shadow-sm transition-colors flex items-center gap-1.5"
                >
                  <Map className="w-3.5 h-3.5" />
                  Dashboard
                </Link>
              )}
              <Link
                href="/trips"
                className="text-xs font-semibold text-primary-foreground bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-full transition-colors flex items-center gap-1.5"
              >
                <FolderHeart className="w-3.5 h-3.5" />
                My Trips
              </Link>
              {entitlements.isPremium && (
                <PremiumBadge plan={entitlements.plan} />
              )}
              <Link
                href="/billing"
                className="text-xs font-semibold text-primary-foreground bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-full transition-colors flex items-center gap-1.5"
              >
                <CreditCard className="w-3.5 h-3.5" />
                {entitlements.isPremium ? "Billing" : "Upgrade"}
              </Link>
              {isAdmin && (
                <Link
                  href="/admin"
                  className="text-xs font-semibold text-primary-foreground bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-full transition-colors flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Admin</span>
                </Link>
              )}
              <button
                onClick={() => signOut({ redirectUrl: basePath || "/" })}
                className="text-xs font-semibold text-primary-foreground/80 hover:text-primary-foreground bg-transparent hover:bg-white/10 px-3 py-1.5 rounded-full transition-colors"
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

        <div className="max-w-4xl mx-auto flex flex-col items-center gap-3">
          <div
            className="text-primary-foreground drop-shadow-[0_2px_8px_rgba(0,0,0,0.18)]"
            data-testid="brand-hero-icon"
          >
            <BrandIcon
              size={72}
              className="sm:hidden"
              pinColor="#F6F1EB"
              pinDotColor="#C96B43"
            />
            <BrandIcon
              size={88}
              className="hidden sm:block"
              pinColor="#F6F1EB"
              pinDotColor="#C96B43"
            />
          </div>
          <div className="flex flex-col items-center gap-1.5 mt-1">
            <p className="text-primary-foreground text-xl sm:text-2xl font-serif font-bold tracking-tight">
              MyTravelPal
            </p>
            <p className="text-primary-foreground/90 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em]">
              {BRAND_TAGLINE}
            </p>
          </div>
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
            <div className="text-[#2F7A78] animate-pulse">
              <BrandIcon size={48} />
            </div>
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
        ) : entLoaded && !entitlements.hasFullAccess ? (
          // Free (non-grandfathered) users get the simplified flight-only
          // result screen plus a premium upgrade CTA. No dashboards, no
          // milestones, no widgets — by design.
          <FreeResultScreen
            data={calculatedData}
            onEdit={() => setCalculatedData(null)}
          />
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-5"
          >
            <div className="print:hidden">
              <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
                <button
                  onClick={() => setCalculatedData(null)}
                  className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors flex items-center gap-1"
                >
                  ← Edit trip details
                </button>
                {isLoaded && isSignedIn && (
                  <div className="flex items-center gap-2">
                    {activeSavedTripId && (
                      <span className="text-xs text-muted-foreground hidden sm:inline">
                        Editing saved trip
                      </span>
                    )}
                    <button
                      onClick={() => saveTripMutation.mutate(calculatedData)}
                      disabled={saveTripMutation.isPending}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/15 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-60"
                    >
                      {saveTripMutation.isPending ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : activeSavedTripId ? (
                        <BookmarkCheck className="w-3.5 h-3.5" />
                      ) : (
                        <Bookmark className="w-3.5 h-3.5" />
                      )}
                      {activeSavedTripId ? "Update saved trip" : "Save to My Trips"}
                    </button>
                  </div>
                )}
              </div>

              <Tabs
                value={activeTab}
                onValueChange={setActiveTab}
                className="w-full"
              >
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
                    <Dashboard
                      data={calculatedData}
                      onUpdateData={handleUpdateData}
                      savedTripId={activeSavedTripId}
                    />
                  </Suspense>
                </TabsContent>
                <TabsContent value="checklists" className="mt-0">
                  <Suspense fallback={<ResultsFallback />}>
                    <Checklists key={calculatedData.tripType} trip={calculatedData} />
                  </Suspense>
                </TabsContent>
              </Tabs>
            </div>

            <div className="hidden print:block space-y-8">
              <Suspense fallback={<ResultsFallback />}>
                <SectionPrintMode>
                  <Dashboard
                    data={calculatedData}
                    onUpdateData={handleUpdateData}
                    savedTripId={activeSavedTripId}
                  />
                </SectionPrintMode>
                <div className="print-page-break"></div>
                <Checklists key={calculatedData.tripType} trip={calculatedData} />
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
