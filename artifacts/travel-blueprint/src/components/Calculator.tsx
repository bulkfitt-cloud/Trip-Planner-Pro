import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocation } from "wouter";
import { motion } from "framer-motion";
import {
  PlaneTakeoff,
  Map,
  Loader2,
  CheckCircle2,
  LogIn,
  ShieldCheck,
  CreditCard,
  ArrowRight,
} from "lucide-react";
import { TripFormData, tripFormSchema, defaultTripData } from "@/lib/schema";
import {
  OnboardingFlow,
  clearOnboardingUiState,
} from "@/components/onboarding/OnboardingFlow";
import { BrandIcon, BRAND_TAGLINE } from "@/components/Logo";
import { PremiumBadge } from "@/components/PremiumBadge";
import { AppShell } from "@/components/AppShell";
import { useAuthState } from "@/lib/auth";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useCalcLimitModal } from "@/lib/calcLimitModal";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchCurrentTrip,
  saveCurrentTrip,
  listSavedTrips,
  createSavedTrip,
  updateSavedTrip,
} from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { saveLocalDraft, loadLocalDraft, clearLocalDraft } from "@/lib/localDraft";
import { saveFormDraft, loadFormDraft, clearFormDraft } from "@/lib/formDraft";
import { format, addDays } from "date-fns";

/**
 * CALCULATOR — marketing hero + trip calculator form.
 *
 * Flow:
 *   1. Marketing hero + calculator form.
 *   2. Signed-in users see a one-card shortcut to their most recent saved
 *      trip and the billing / admin pills (no extra navigation pages).
 *   3. On submit we persist the trip to localStorage (works for everyone)
 *      and to the server draft (signed-in only), then navigate to /plan.
 *
 * This is the landing surface for free / signed-out users (the "Calculate"
 * tab) and the destination of "Calculate New Trip" for premium users
 * (`/calculate`).
 */

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function deserializeTripData(data: Record<string, unknown>): TripFormData {
  const parsed = tripFormSchema.parse({
    ...data,
    startDate: new Date(data.startDate as string),
    returnDate: data.returnDate
      ? new Date(data.returnDate as string)
      : undefined,
  });
  // Trips saved before the date-range picker have no returnDate — derive it
  // from the persisted startDate + tripLength so the range loads correctly.
  if (!parsed.returnDate) {
    parsed.returnDate = addDays(parsed.startDate, parsed.tripLength);
  }
  return parsed;
}

export function Calculator() {
  const [, setLocation] = useLocation();
  const { isSignedIn, isLoaded, user, signOut } = useAuthState();
  const isAdmin = useIsAdmin();
  const { toast } = useToast();
  const { entitlements, loaded: entLoaded, recordCalculation } =
    useEntitlements();
  const { open: openCalcLimit } = useCalcLimitModal();
  const queryClient = useQueryClient();

  // Free-tier calculation gating only applies to signed-in users without full
  // access (premium / grandfathered are unlimited; signed-out users have no
  // per-account counter to enforce against).
  const isFreeLimited =
    !!isSignedIn && entLoaded && !entitlements.hasFullAccess;
  const calcRemaining = Math.max(
    0,
    entitlements.freeCalculationsLimit - entitlements.freeCalculationsUsed,
  );
  const [saveStatus, setSaveStatus] =
    useState<"saving" | "saved" | "error" | null>(null);
  // `hydrated` gates the auto-save subscription so we only persist genuine user
  // edits (never the transient default/reset values during initial hydration).
  const [hydrated, setHydrated] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);

  // Handle the ?premium=cancelled return from Stripe.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("premium") !== "cancelled") return;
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

  const form = useForm<TripFormData>({
    resolver: zodResolver(tripFormSchema),
    defaultValues: defaultTripData,
  });

  // Hydrate the form from: server draft (signed-in) -> local draft -> defaults.
  // Run-once guard so the user typing into the form isn't fought by an
  // async hydrate that arrives a moment later.
  const hydratedRef = useRef(false);
  // "Calculate New Trip" intent: the entry points that should start a brand-new
  // trip (dashboard quick action, empty state, Compare) navigate here with
  // `?new=1`. That tells us to ignore any existing draft/link and force a fresh
  // saved record on submit, so calculating a second trip never overwrites the
  // first. "Edit trip" navigates to plain /calculate and keeps the link.
  const isNewTrip =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("new") === "1";
  // "Edit trip" intent: the Plan page links the local draft to the trip being
  // edited and navigates here with `?edit=1`. We hydrate from that draft (ahead
  // of the server "last worked on" draft) so the form is pre-filled with the
  // exact trip the user chose, show an "Update Trip" button, and update that
  // same record in place on submit.
  const isEditTrip =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("edit") === "1";
  const forceNewRef = useRef(false);
  const { data: serverDraft } = useQuery({
    queryKey: ["current-trip"],
    queryFn: fetchCurrentTrip,
    enabled: isLoaded && !!isSignedIn,
    retry: 1,
  });
  useEffect(() => {
    if (hydratedRef.current) return;
    if (!isLoaded) return;
    // New-trip intent: clear the slate so submitting creates a new saved trip
    // instead of editing whatever the draft was last linked to.
    if (isNewTrip) {
      clearLocalDraft();
      clearFormDraft();
      clearOnboardingUiState();
      form.reset(defaultTripData);
      forceNewRef.current = true;
      hydratedRef.current = true;
      setHydrated(true);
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
      return;
    }
    // In-progress draft restore: if the user has uncommitted calculator inputs
    // (auto-saved while typing), restore them ahead of any saved/server data so
    // a refresh / tab-suspend never loses work. Edit mode keeps its `?edit=1`
    // param and the local draft's `tripId` link, so the restored form still
    // updates the right trip in place on submit.
    const inProgress = loadFormDraft();
    if (inProgress) {
      form.reset(inProgress);
      hydratedRef.current = true;
      setHydrated(true);
      return;
    }
    // Edit-trip intent: hydrate from the trip-linked local draft immediately,
    // ahead of (and without waiting for) the server draft.
    if (isEditTrip) {
      const local = loadLocalDraft();
      if (local) {
        form.reset(local.data);
        hydratedRef.current = true;
        setHydrated(true);
        return;
      }
      // No local draft to edit — fall through to normal hydration below.
    }
    if (isSignedIn && serverDraft === undefined) return; // still loading
    try {
      if (isSignedIn && serverDraft) {
        form.reset(deserializeTripData(serverDraft as Record<string, unknown>));
        hydratedRef.current = true;
        setHydrated(true);
        return;
      }
      const local = loadLocalDraft();
      if (local) {
        form.reset(local.data);
      }
      hydratedRef.current = true;
      setHydrated(true);
    } catch {
      hydratedRef.current = true;
      setHydrated(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, isSignedIn, serverDraft, isNewTrip, isEditTrip]);

  // Auto-save in-progress calculator inputs (debounced) so progress survives a
  // refresh, a suspended tab, or stepping away. Subscribes only after the
  // initial hydrate so the restored/default values aren't written back first.
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!hydrated) return;
    const sub = form.watch(() => {
      if (draftTimer.current) clearTimeout(draftTimer.current);
      draftTimer.current = setTimeout(() => {
        saveFormDraft(form.getValues());
        setDraftSaved(true);
        if (draftHideTimer.current) clearTimeout(draftHideTimer.current);
        draftHideTimer.current = setTimeout(() => setDraftSaved(false), 1800);
      }, 500);
    });
    return () => {
      sub.unsubscribe();
      if (draftTimer.current) clearTimeout(draftTimer.current);
      if (draftHideTimer.current) clearTimeout(draftHideTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  // Server-side draft persistence (signed-in only). Local draft is always saved.
  const saveDraftMutation = useMutation({
    mutationFn: (data: TripFormData) => saveCurrentTrip(data),
    onMutate: () => setSaveStatus("saving"),
    onSuccess: () => {
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus(null), 2000);
    },
    onError: () => {
      setSaveStatus("error");
      setTimeout(() => setSaveStatus(null), 2500);
    },
  });

  // Signed-in shortcut: latest saved trip.
  const { data: tripsList } = useQuery({
    queryKey: ["saved-trips"],
    queryFn: listSavedTrips,
    enabled: isLoaded && !!isSignedIn,
  });
  const latestSavedTrip =
    tripsList?.trips && tripsList.trips.length > 0
      ? [...tripsList.trips].sort(
          (a, b) =>
            new Date(b.updated_at).getTime() -
            new Date(a.updated_at).getTime(),
        )[0]
      : null;

  // Keep the canonical saved trip in sync with the latest calculation so the
  // Save tab, the live savings tracker, and the dashboard shortcut all reflect
  // the newest numbers (one source of truth). The trip being edited is
  // identified by the *stable* link the local draft carries (`tripId`), so a
  // recalculation always updates the right record in place — never the wrong
  // same-destination trip. A brand-new trip is created and its id is written
  // back into the draft (inside mutationFn, so it survives this page
  // unmounting on navigation). The free-tier trip cap (403) is swallowed — the
  // local/server draft still carries the latest numbers and the user can
  // upgrade via the explicit Save button.
  const persistSavedTripMutation = useMutation({
    mutationFn: async (data: TripFormData) => {
      const trips = tripsList?.trips ?? [];
      const draft = loadLocalDraft();

      // New-trip intent (came from "Calculate New Trip"): always create a fresh
      // record, even if it shares a destination with an existing trip, so the
      // user ends up with two distinct saved trips.
      if (forceNewRef.current) {
        try {
          const created = await createSavedTrip(data);
          saveLocalDraft(data, created.id);
        } catch (err) {
          if ((err as { status?: number }).status !== 403) throw err;
        } finally {
          forceNewRef.current = false;
        }
        return;
      }

      if (draft?.tripId) {
        // The draft is linked to a specific trip — that id is authoritative.
        // Update it directly (no list-membership precheck, so a stale cache
        // never causes us to pick the wrong same-destination trip). Only a
        // genuine 404 means the link is dead and we should recreate.
        try {
          const rec = trips.find((t) => t.id === draft.tripId);
          await updateSavedTrip(draft.tripId, data, rec?.title ?? undefined);
          saveLocalDraft(data, draft.tripId);
          return;
        } catch (err) {
          if ((err as { status?: number }).status !== 404) throw err;
          // Link is dead — fall through and create a fresh trip.
        }
      }

      // Unlinked draft (no live link): always create a fresh record rather than
      // adopting a same-destination trip. Adopting by destination risked
      // silently overwriting an existing trip — e.g. after a capped (403)
      // new-trip attempt left the draft unlinked. Creating (or hitting the cap
      // again) never mutates a prior trip, so the user can't lose one.
      try {
        const created = await createSavedTrip(data);
        saveLocalDraft(data, created.id);
      } catch (err) {
        if ((err as { status?: number }).status !== 403) throw err;
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["saved-trips"] });
    },
  });

  async function onSubmit(data: TripFormData) {
    // Fast pre-block when we already know the free user is exhausted, so the
    // paywall appears instantly without a network round-trip.
    if (entLoaded && !entitlements.hasFullAccess && !entitlements.calculationsAllowed) {
      openCalcLimit("blocked");
      return;
    }
    // Always save locally so the Plan/Save tabs hydrate even when signed-out.
    // Preserves the existing trip link so recalculating keeps editing the same
    // saved trip — EXCEPT for a "Calculate New Trip" flow, where the draft must
    // be explicitly unlinked (null) so the Plan tab never resolves (or a
    // recalculation never overwrites) the previously edited trip while the new
    // record is still being created.
    saveLocalDraft(data, forceNewRef.current ? null : undefined);
    // Signed-in users also get a server-side draft so it's available on
    // other devices, plus an upsert of the canonical saved trip so every
    // surface (Save tab, savings tracker, dashboard) stays in sync. Guard
    // against a duplicate create from a double-submit before the first
    // resolves.
    if (isSignedIn) {
      saveDraftMutation.mutate(data);
      void queryClient.invalidateQueries({ queryKey: ["current-trip"] });
      if (!persistSavedTripMutation.isPending) {
        persistSavedTripMutation.mutate(data);
      }
    }
    // Account for the calculation against the free limit. The backend is the
    // source of truth (premium / grandfathered are a no-op), so we always defer
    // to it for any signed-in user whose full access we haven't already
    // confirmed — this closes the enforcement gap while entitlements load.
    const knownFullAccess = entLoaded && entitlements.hasFullAccess;
    if (isSignedIn && !knownFullAccess) {
      try {
        const ent = await recordCalculation();
        const used = ent.freeCalculationsUsed;
        if (ent.hasFullAccess) {
          // Unlimited — no warning.
        } else if (used === 2) {
          openCalcLimit("halfway");
        } else if (used === 3) {
          openCalcLimit("lastLeft");
        } else if (used >= 4) {
          openCalcLimit("used");
        }
      } catch (err) {
        // 403 = raced past the limit: block and stay on the calculator. Other
        // errors fail open (network hiccup shouldn't strand a paying-intent
        // user) and fall through to the plan.
        if ((err as { status?: number }).status === 403) {
          openCalcLimit("blocked");
          return;
        }
      }
    }
    // Completed calculation — the trip is committed to the local draft (and, for
    // signed-in users, the saved trip), so the temporary in-progress draft is no
    // longer needed.
    clearFormDraft();
    clearOnboardingUiState();
    setLocation("/plan");
  }

  function handleBuildTripPlan() {
    // Out of free calculations → straight to the paywall.
    if (isFreeLimited && calcRemaining <= 0) {
      openCalcLimit("blocked");
      return;
    }
    // Free users with calculations left start a brand-new blank calculator.
    if (isFreeLimited) {
      setLocation("/calculate?new=1");
      return;
    }
    // Everyone else: scroll down to the form already on this page.
    document
      .getElementById("planner")
      ?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <AppShell>
      <div className="min-h-screen bg-background pb-12">
        <header className="bg-primary text-primary-foreground pt-3 pb-8 sm:pt-0 sm:py-12 px-4 sm:px-6 mb-6 text-center relative">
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
                {entitlements.isPremium && (
                  <PremiumBadge plan={entitlements.plan} />
                )}
                <a
                  href={`${basePath}/billing`}
                  className="text-xs font-semibold text-primary-foreground bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-full transition-colors flex items-center gap-1.5"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  {entitlements.isPremium ? "Billing" : "Upgrade"}
                </a>
                {isAdmin && (
                  <a
                    href={`${basePath}/admin`}
                    className="text-xs font-semibold text-primary-foreground bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-full transition-colors flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Admin</span>
                  </a>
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
            <button
              type="button"
              onClick={handleBuildTripPlan}
              data-testid="button-build-trip-plan"
              className="mt-2 inline-flex items-center gap-2 bg-white text-primary font-semibold px-6 py-3 rounded-xl shadow-md hover:bg-white/90 active:scale-95 transition-all duration-150 text-sm md:text-base"
            >
              <PlaneTakeoff className="w-4 h-4" />
              {isFreeLimited && calcRemaining <= 0
                ? "Upgrade to Keep Planning"
                : "Build My Trip Plan"}
            </button>
            {isFreeLimited && (
              <p
                className="text-primary-foreground/80 text-sm mt-1"
                data-testid="text-calc-remaining"
              >
                {calcRemaining > 0
                  ? `You have ${calcRemaining} of ${entitlements.freeCalculationsLimit} free trip calculations remaining.`
                  : "You\u2019ve used all 4 free trip calculations."}
              </p>
            )}
          </div>
        </header>

        <main className="max-w-4xl mx-auto px-4 sm:px-6 space-y-5">
          {/* Saved-trip shortcut for signed-in users with at least one trip. */}
          {isLoaded && isSignedIn && latestSavedTrip && (
            <motion.button
              type="button"
              onClick={() => {
                try {
                  const parsed = deserializeTripData(
                    latestSavedTrip.data as Record<string, unknown>,
                  );
                  // Link the draft to this trip so editing it updates the
                  // right saved record in place.
                  saveLocalDraft(parsed, latestSavedTrip.id);
                  setLocation("/plan");
                } catch {
                  toast({
                    title: "Could not open trip",
                    description: "Trip data appears to be invalid.",
                    variant: "destructive",
                  });
                }
              }}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="group w-full text-left bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-sm hover:border-primary/40 hover:shadow-md transition-all"
            >
              <div className="flex items-center gap-3">
                <div className="shrink-0 w-10 h-10 rounded-full bg-primary/10 text-primary grid place-items-center">
                  <Map className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-muted-foreground">
                    Pick up where you left off
                  </p>
                  <p className="font-serif font-bold text-base text-foreground truncate">
                    {latestSavedTrip.title || "Your saved trip"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Last updated{" "}
                    {format(new Date(latestSavedTrip.updated_at), "MMM d, yyyy")}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
              </div>
            </motion.button>
          )}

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
              {/* Mount the wizard only after hydration: the ?new=1 branch
                  clears the persisted wizard state in the hydration effect,
                  and the wizard snapshots localStorage when it mounts — so
                  mounting early would resurrect the stale step (e.g. Review)
                  and write it right back. */}
              {hydrated ? (
                <OnboardingFlow
                  form={form}
                  onSubmit={onSubmit}
                  submitLabel={isEditTrip ? "Update Trip" : undefined}
                  startAtReview={isEditTrip}
                />
              ) : (
                <div className="flex justify-center py-10">
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                </div>
              )}
              <div
                className="h-5 mt-2 flex items-center justify-center"
                aria-live="polite"
              >
                {draftSaved && (
                  <span
                    className="text-xs text-muted-foreground inline-flex items-center gap-1"
                    data-testid="text-draft-saved"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    Draft saved
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground text-center mt-3">
                After you calculate, your full plan opens on the Plan tab.{" "}
                <span className="hidden sm:inline">See your budget overview and a full cost breakdown.</span>
              </p>
            </div>
          </motion.div>
        </main>
      </div>
    </AppShell>
  );
}
