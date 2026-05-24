import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Download, Loader2, Sparkles, Lock } from "lucide-react";
import type { TripFormData } from "@/lib/schema";
import { useEntitlements } from "@/hooks/useEntitlements";
import { useUpgradeModal } from "@/lib/upgradeModal";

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
  const { open: openUpgrade } = useUpgradeModal();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const postExportTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (postExportTimer.current) {
        clearTimeout(postExportTimer.current);
        postExportTimer.current = null;
      }
    };
  }, []);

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

    // Free user, already used their export → upgrade modal (no PDF generated).
    if (entitlements.freeExportUsed) {
      openUpgrade("export_limit");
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
      // First free export delivered — gently surface the upgrade modal.
      // Delayed slightly so the download "Saved" flash feels resolved first.
      if (postExportTimer.current) clearTimeout(postExportTimer.current);
      postExportTimer.current = setTimeout(() => {
        postExportTimer.current = null;
        openUpgrade("post_first_export");
      }, 700);
    } catch (err) {
      // If recording failed because they already used it (race), show
      // upgrade modal but PDF already downloaded — still a good outcome.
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
    </>
  );
}
