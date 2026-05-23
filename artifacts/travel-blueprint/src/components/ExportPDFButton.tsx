import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Download, Loader2, Sparkles, Lock, Check } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import type { TripFormData } from "@/lib/schema";
import { useEntitlements } from "@/hooks/useEntitlements";
import { startCheckout } from "@/lib/api";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

async function generateAndDownload(data: TripFormData) {
  // Lazy-load the heavy PDF chunk only when the user clicks.
  const [{ pdf }, { TravelBlueprintPDF }] = await Promise.all([
    import("@react-pdf/renderer"),
    import("@/lib/pdf/TravelBlueprintPDF"),
  ]);

  const blob = await pdf(<TravelBlueprintPDF data={data} />).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeName = data.destination
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  a.href = url;
  a.download = `mytravelpal-${safeName || "trip"}-blueprint.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface ExportPDFButtonProps {
  data: TripFormData;
}

export function ExportPDFButton({ data }: ExportPDFButtonProps) {
  const { entitlements, refresh, consumeFreeExport, isSignedIn, isAuthLoaded } =
    useEntitlements();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [justExported, setJustExported] = useState(false);

  async function handleClick() {
    setError(null);

    // Not signed in → bounce to sign-in (server tracks the free export).
    if (isAuthLoaded && !isSignedIn) {
      const returnTo = encodeURIComponent(
        window.location.pathname + window.location.search,
      );
      window.location.href = `${basePath}/sign-in?redirect_url=${returnTo}`;
      return;
    }

    // Premium users: unlimited exports.
    if (entitlements.isPremium) {
      setLoading(true);
      try {
        await generateAndDownload(data);
      } catch (err) {
        console.error("PDF export failed", err);
        setError("Something went wrong — please try again.");
      } finally {
        setLoading(false);
      }
      return;
    }

    // Free user, already used their export → upgrade wall.
    if (entitlements.freeExportUsed) {
      setShowUpgrade(true);
      return;
    }

    // Free user, first export: generate first, THEN record (so failures
    // don't burn the quota).
    setLoading(true);
    try {
      await generateAndDownload(data);
    } catch (err) {
      console.error("PDF export failed", err);
      setError("Something went wrong — please try again.");
      setLoading(false);
      return;
    }
    try {
      await consumeFreeExport();
      setJustExported(true);
    } catch (err) {
      // If recording failed because they already used it (race), show
      // upgrade wall but PDF already downloaded — still a good outcome.
      console.warn("Could not record export:", err);
      await refresh();
    } finally {
      setLoading(false);
    }
  }

  const buttonLabel = (() => {
    if (loading) return "Building your PDF…";
    if (isAuthLoaded && !isSignedIn) return "Sign in to export PDF";
    if (entitlements.isPremium) return "Export Travel Blueprint PDF";
    if (entitlements.freeExportUsed) return "Unlock unlimited exports";
    return "Export Travel Blueprint PDF (Free)";
  })();

  const ButtonIcon =
    isAuthLoaded && !isSignedIn
      ? Lock
      : entitlements.isPremium
        ? Download
        : entitlements.freeExportUsed
          ? Lock
          : Download;

  return (
    <>
      <div className="flex flex-col items-end gap-1">
        <Button
          onClick={handleClick}
          disabled={loading}
          size="sm"
          className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm"
          data-testid="button-export-pdf"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ButtonIcon className="w-4 h-4" />
          )}
          {buttonLabel}
        </Button>
        {isAuthLoaded && isSignedIn && !entitlements.isPremium && !entitlements.freeExportUsed && (
          <p className="text-[10px] text-muted-foreground">
            1 free Travel Blueprint included
          </p>
        )}
        {isAuthLoaded && isSignedIn && entitlements.isPremium && (
          <p className="text-[10px] text-primary font-medium flex items-center gap-1">
            <Sparkles className="w-2.5 h-2.5" /> Premium · unlimited exports
          </p>
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>

      <AnimatePresence>
        {showUpgrade && (
          <PremiumUpgradeWall onClose={() => setShowUpgrade(false)} />
        )}
        {justExported && !entitlements.isPremium && (
          <FreeExportUsedToast onClose={() => setJustExported(false)} />
        )}
      </AnimatePresence>
    </>
  );
}

function FreeExportUsedToast({ onClose }: { onClose: () => void }) {
  return (
    <motion.div
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-sm bg-card border border-border shadow-xl rounded-xl p-4 print:hidden"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-full bg-green-100 flex items-center justify-center shrink-0">
          <Check className="w-5 h-5 text-green-600" />
        </div>
        <div className="flex-1">
          <p className="text-sm font-semibold text-foreground">
            Travel Blueprint downloaded
          </p>
          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
            That was your free export. Upgrade to Premium any time for unlimited
            Travel Blueprints.
          </p>
        </div>
        <button
          onClick={onClose}
          className="text-muted-foreground hover:text-foreground text-xs"
          aria-label="Dismiss"
        >
          ✕
        </button>
      </div>
    </motion.div>
  );
}

function PremiumUpgradeWall({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [comingSoon, setComingSoon] = useState(false);

  async function handleUpgrade() {
    setBusy(true);
    const result = await startCheckout();
    if ("url" in result) {
      window.location.href = result.url;
      return;
    }
    setComingSoon(true);
    setBusy(false);
  }

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm print:hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        className="relative w-full max-w-md bg-card rounded-2xl shadow-2xl border border-border overflow-hidden"
        initial={{ opacity: 0, scale: 0.92, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.92, y: 16 }}
        transition={{ duration: 0.22 }}
      >
        {/* Header band */}
        <div className="bg-gradient-to-br from-primary to-primary/80 px-6 py-7 text-primary-foreground relative">
          <div className="absolute -top-4 -right-4 w-24 h-24 bg-white/10 rounded-full" />
          <div className="absolute top-10 right-8 w-12 h-12 bg-white/10 rounded-full" />
          <div className="relative">
            <div className="w-12 h-12 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center mb-3">
              <Sparkles className="w-6 h-6" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-widest opacity-90 mb-1">
              MyTravelPal Premium
            </p>
            <h3 className="text-xl font-serif font-bold leading-tight">
              Unlock Unlimited Travel Blueprints
            </h3>
            <p className="text-xs opacity-90 mt-2">
              Founding Member Lifetime Access
            </p>
          </div>
        </div>

        <div className="p-6">
          <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
            You've used your free Travel Blueprint. Upgrade to MyTravelPal
            Premium to plan unlimited trips, export unlimited PDFs, and save
            your travel plans for future trips.
          </p>

          <ul className="space-y-2.5 mb-5">
            {[
              "Unlimited printable Travel Blueprints",
              "Unlimited saved trips",
              "Advanced budget insights",
              "Premium travel preparation checklists",
              "Future premium features included",
            ].map((feature) => (
              <li key={feature} className="flex items-start gap-2.5 text-sm">
                <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <span className="text-foreground">{feature}</span>
              </li>
            ))}
          </ul>

          <div className="bg-primary/5 border border-primary/15 rounded-xl p-3 mb-4 flex items-baseline justify-between">
            <div>
              <p className="text-2xl font-bold text-foreground">
                $19
                <span className="text-sm font-normal text-muted-foreground ml-1">
                  one-time
                </span>
              </p>
              <p className="text-[11px] text-muted-foreground">
                Lifetime access · no subscription
              </p>
            </div>
            <span className="text-[10px] uppercase tracking-wider font-bold bg-primary text-primary-foreground px-2 py-1 rounded">
              Founding price
            </span>
          </div>

          {comingSoon && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-3">
              <p className="text-xs text-amber-900 leading-relaxed">
                <span className="font-semibold">Almost ready!</span> Payments
                aren't live yet — we're finishing the launch. Check back soon
                and you'll be among the first to upgrade.
              </p>
            </div>
          )}

          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={onClose}
              className="flex-1 text-sm"
              disabled={busy}
            >
              Maybe Later
            </Button>
            <Button
              onClick={handleUpgrade}
              disabled={busy || comingSoon}
              className="flex-[1.4] text-sm bg-primary hover:bg-primary/90 gap-1.5"
              data-testid="button-upgrade-premium"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              Upgrade for $19 Lifetime Access
            </Button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
