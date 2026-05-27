import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Loader2,
  Plus,
  Copy,
  Trash2,
  MapPin,
  CalendarDays,
  Users,
  Wallet,
  ArrowRight,
  Lock,
  Sparkles,
  ArrowLeft,
} from "lucide-react";
import { motion } from "framer-motion";
import { format, formatDistanceToNow } from "date-fns";
import { BrandIcon } from "@/components/Logo";
import {
  listSavedTrips,
  duplicateSavedTrip,
  deleteSavedTrip,
  type SavedTripRecord,
} from "@/lib/api";
import { useAuthState } from "@/lib/auth";
import { setActiveTripId } from "@/lib/activeTrip";
import { useToast } from "@/hooks/use-toast";
import { useUpgradeModal } from "@/lib/upgradeModal";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { calculateTripFinances } from "@/lib/calculations";
import { tripFormSchema, type TripFormData } from "@/lib/schema";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function tryDeserialize(
  raw: Record<string, unknown>,
): TripFormData | null {
  try {
    return tripFormSchema.parse({
      ...raw,
      startDate: new Date(raw.startDate as string),
    });
  } catch {
    return null;
  }
}

function moneyFmt(n: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

function TripCard({
  trip,
  onOpen,
  onDuplicate,
  onDelete,
  isDuplicating,
}: {
  trip: SavedTripRecord;
  onOpen: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  isDuplicating: boolean;
}) {
  const parsed = useMemo(() => tryDeserialize(trip.data), [trip.data]);
  const stats = parsed ? calculateTripFinances(parsed) : null;
  const fundedPct =
    stats && stats.totalCost > 0
      ? Math.min(
          100,
          Math.round(
            ((parsed!.amountSaved + stats.totalPaid) / stats.totalCost) * 100,
          ),
        )
      : 0;

  const startDate = trip.start_date ? new Date(trip.start_date) : null;
  const isPast = startDate ? startDate.getTime() < Date.now() : false;

  let statusLabel = "Planning";
  let statusBadgeClass = "bg-muted text-muted-foreground";
  if (fundedPct >= 100) {
    statusLabel = "Funded";
    statusBadgeClass = "bg-emerald-100 text-emerald-700";
  } else if (fundedPct >= 60) {
    statusLabel = "On Track";
    statusBadgeClass = "bg-teal-100 text-teal-700";
  } else if (fundedPct >= 30) {
    statusLabel = "Saving";
    statusBadgeClass = "bg-amber-100 text-amber-700";
  }
  if (isPast) {
    statusLabel = "Past Trip";
    statusBadgeClass = "bg-slate-100 text-slate-600";
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="group bg-card rounded-2xl border border-border shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col"
    >
      {/* Header — destination hero */}
      <div className="relative p-5 bg-gradient-to-br from-primary/95 via-primary to-[#0B2540] text-primary-foreground">
        <div className="absolute top-3 right-3">
          <span
            className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-1 rounded-full ${statusBadgeClass}`}
          >
            {statusLabel}
          </span>
        </div>
        <div className="flex items-center gap-2 text-primary-foreground/70 text-xs font-medium uppercase tracking-wider mb-1">
          <MapPin className="w-3 h-3" />
          {parsed?.tripType ?? "Trip"}
        </div>
        <h3
          className="font-serif font-bold leading-tight line-clamp-2 pr-16"
          style={{
            fontSize: trip.destination.length > 24 ? "1.25rem" : "1.5rem",
          }}
        >
          {trip.destination}
        </h3>
        <div className="mt-2 flex items-center gap-3 text-xs text-primary-foreground/80">
          {startDate && (
            <span className="flex items-center gap-1">
              <CalendarDays className="w-3 h-3" />
              {format(startDate, "MMM d, yyyy")}
            </span>
          )}
          {parsed && (
            <span className="flex items-center gap-1">
              <Users className="w-3 h-3" />
              {parsed.travelers}
            </span>
          )}
          {parsed && (
            <span className="flex items-center gap-1">
              <Wallet className="w-3 h-3" />
              {parsed.budgetStyle}
            </span>
          )}
        </div>
      </div>

      {/* Body — progress */}
      <div className="px-5 pt-4 pb-3 flex-1">
        {stats ? (
          <>
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Funded
              </span>
              <span className="text-sm font-bold text-foreground">
                {fundedPct}%
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  · {moneyFmt(stats.totalCost)} total
                </span>
              </span>
            </div>
            <div className="h-2 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-primary transition-[width] duration-500"
                style={{ width: `${fundedPct}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              {stats.remainingNeeded > 0
                ? `${moneyFmt(stats.remainingNeeded)} left to save`
                : "Fully funded — ready to book"}
            </p>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">
            Trip data could not be loaded.
          </p>
        )}
      </div>

      {/* Footer — actions */}
      <div className="px-5 pb-4 pt-2 border-t border-border flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">
          Updated {formatDistanceToNow(new Date(trip.updated_at))} ago
        </span>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => onDuplicate(trip.id)}
            disabled={isDuplicating}
            aria-label="Duplicate trip"
            title="Duplicate"
          >
            {isDuplicating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
            onClick={() => onDelete(trip.id)}
            aria-label="Delete trip"
            title="Delete"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
          <button
            type="button"
            onClick={() => onOpen(trip.id)}
            className="ml-1 inline-flex items-center gap-1 text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/15 px-3 py-1.5 rounded-lg transition-colors"
          >
            Open
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>
    </motion.div>
  );
}

export default function MyTripsPage() {
  const [, setLocation] = useLocation();
  const { isSignedIn, isLoaded } = useAuthState();
  const { toast } = useToast();
  const { open: openUpgrade } = useUpgradeModal();
  const queryClient = useQueryClient();
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  // Open a trip: persist the selected ID so Home/Plan/Save all switch to it,
  // then navigate to Home (the daily snapshot for that trip).
  const handleOpenTrip = (id: string) => {
    setActiveTripId(id);
    setLocation("/home");
  };

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      setLocation("/sign-in?redirect=/trips");
    }
  }, [isLoaded, isSignedIn, setLocation]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["saved-trips"],
    queryFn: listSavedTrips,
    enabled: isLoaded && !!isSignedIn,
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => duplicateSavedTrip(id),
    onMutate: (id) => setDuplicatingId(id),
    onSuccess: () => {
      toast({
        title: "Trip duplicated",
        description: "A copy was added to your saved trips.",
      });
      void queryClient.invalidateQueries({ queryKey: ["saved-trips"] });
    },
    onError: (err: Error & { status?: number; body?: string }) => {
      if (err.status === 403) {
        openUpgrade("duplicate_limit");
        return;
      }
      toast({
        title: "Could not duplicate",
        description: err.message,
        variant: "destructive",
      });
    },
    onSettled: () => setDuplicatingId(null),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteSavedTrip(id),
    onSuccess: () => {
      toast({ title: "Trip deleted" });
      void queryClient.invalidateQueries({ queryKey: ["saved-trips"] });
    },
    onError: (err: Error) => {
      toast({
        title: "Could not delete",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  if (!isLoaded || (isLoaded && !isSignedIn)) {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  const trips = data?.trips ?? [];
  const isPremium = data?.isPremium ?? false;
  const limit = data?.limit ?? null;
  const atCap = limit !== null && trips.length >= limit;

  return (
    <div className="min-h-screen bg-background pb-16">
      {/* Header */}
      <header className="bg-gradient-to-br from-primary via-primary to-[#0B2540] text-primary-foreground px-4 sm:px-6 py-8 sm:py-10">
        <div className="max-w-5xl mx-auto">
          <Link
            href={data?.isPremium ? "/home" : "/"}
            className="inline-flex items-center gap-1.5 text-xs text-primary-foreground/70 hover:text-primary-foreground transition-colors mb-4"
          >
            <ArrowLeft className="w-3 h-3" />
            {data?.isPremium ? "Back to dashboard" : "Back to planner"}
          </Link>
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 mb-2 text-primary-foreground">
                <BrandIcon size={28} pinColor="#F6F1EB" pinDotColor="#C96B43" />
                <p className="text-sm font-serif font-bold tracking-tight">
                  MyTravelPal
                </p>
              </div>
              <h1 className="text-3xl sm:text-4xl font-serif font-bold tracking-tight">
                My Trips
              </h1>
              <p className="text-primary-foreground/75 text-sm mt-1.5">
                {trips.length === 0
                  ? "Save your first trip to start your travel library."
                  : `${trips.length} ${trips.length === 1 ? "trip" : "trips"} saved${
                      limit !== null ? ` of ${limit}` : ""
                    }`}
              </p>
            </div>
            <Link
              href="/?new=1"
              className="inline-flex items-center gap-2 bg-white text-primary font-semibold px-4 py-2.5 rounded-xl shadow-sm hover:bg-white/90 active:scale-95 transition-all text-sm self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              New trip
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 mt-6">
        {/* Cap banner for free users */}
        {!isPremium && (
          <div
            className={`mb-6 rounded-2xl border p-4 flex items-start gap-3 ${
              atCap
                ? "bg-amber-50 border-amber-200"
                : "bg-primary/5 border-primary/15"
            }`}
          >
            <div
              className={`shrink-0 mt-0.5 ${
                atCap ? "text-amber-600" : "text-primary"
              }`}
            >
              {atCap ? (
                <Lock className="w-5 h-5" />
              ) : (
                <Sparkles className="w-5 h-5" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground">
                {atCap
                  ? "You've reached your free trip limit."
                  : "Free plan · 1 saved trip"}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Upgrade to Premium for unlimited saved trips, plus live spending
                tracking, shared planning, and editable packing lists.
              </p>
            </div>
            <Link
              href="/?upgrade=1"
              className="shrink-0 text-xs font-semibold text-primary hover:underline underline-offset-2 self-center"
            >
              Learn more
            </Link>
          </div>
        )}

        {/* Trips grid */}
        {isLoading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : error ? (
          <div className="text-center py-16 text-muted-foreground">
            <p className="text-sm">Could not load your trips. Please try again.</p>
          </div>
        ) : trips.length === 0 ? (
          <div className="text-center py-16 px-6 bg-card border border-border rounded-2xl">
            <div className="inline-block p-4 bg-primary/10 rounded-2xl mb-4 text-primary">
              <BrandIcon size={32} />
            </div>
            <h2 className="text-lg font-serif font-bold text-foreground">
              No trips saved yet
            </h2>
            <p className="text-sm text-muted-foreground mt-1.5 max-w-sm mx-auto">
              Build a trip blueprint on the planner, then click Save Trip to add
              it to your library.
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex items-center gap-2 bg-primary text-primary-foreground font-semibold px-4 py-2.5 rounded-xl shadow-sm hover:bg-primary/90 active:scale-95 transition-all text-sm"
            >
              <Plus className="w-4 h-4" />
              Plan a trip
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {trips.map((trip) => (
              <TripCard
                key={trip.id}
                trip={trip}
                onOpen={handleOpenTrip}
                onDuplicate={(id) => duplicateMutation.mutate(id)}
                onDelete={(id) => setPendingDelete(id)}
                isDuplicating={duplicatingId === trip.id}
              />
            ))}
          </div>
        )}
      </main>

      <AlertDialog
        open={!!pendingDelete}
        onOpenChange={(o) => !o && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this trip?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the trip and all of its data. This
              action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (pendingDelete) {
                  deleteMutation.mutate(pendingDelete);
                  setPendingDelete(null);
                }
              }}
            >
              Delete trip
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
