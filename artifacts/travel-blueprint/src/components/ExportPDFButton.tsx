import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Download, Loader2, Sparkles, Lock } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import type { TripFormData } from "@/lib/schema";

const FREE_EXPORT_KEY = "mytravelpal-free-export-used";

function hasUsedFreeExport(): boolean {
  try {
    return localStorage.getItem(FREE_EXPORT_KEY) === "1";
  } catch {
    return false;
  }
}

function markFreeExportUsed() {
  try {
    localStorage.setItem(FREE_EXPORT_KEY, "1");
  } catch {
    // ignore
  }
}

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
  isPremium?: boolean;
}

export function ExportPDFButton({ data, isPremium = false }: ExportPDFButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);

  async function handleClick() {
    setError(null);
    if (!isPremium && hasUsedFreeExport()) {
      setShowUpgrade(true);
      return;
    }
    setLoading(true);
    try {
      await generateAndDownload(data);
      if (!isPremium) markFreeExportUsed();
    } catch (err) {
      console.error("PDF export failed", err);
      setError("Something went wrong — please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button
        onClick={handleClick}
        disabled={loading}
        size="sm"
        className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm"
        data-testid="button-export-pdf"
      >
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Building your PDF…
          </>
        ) : (
          <>
            <Download className="w-4 h-4" />
            Export Travel Blueprint PDF
          </>
        )}
      </Button>
      {error && (
        <p className="text-xs text-red-600 mt-1.5">{error}</p>
      )}

      <AnimatePresence>
        {showUpgrade && (
          <PremiumUpgradeWall onClose={() => setShowUpgrade(false)} />
        )}
      </AnimatePresence>
    </>
  );
}

function PremiumUpgradeWall({ onClose }: { onClose: () => void }) {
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
              <Lock className="w-6 h-6" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-widest opacity-90 mb-1">
              Premium feature
            </p>
            <h3 className="text-xl font-serif font-bold leading-tight">
              You've used your free Travel Blueprint export
            </h3>
          </div>
        </div>

        <div className="p-6">
          <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
            Upgrade to Premium for unlimited trip planning and exports — plus
            everything we're rolling out next.
          </p>

          <ul className="space-y-2.5 mb-5">
            {[
              "Unlimited PDF exports for every trip",
              "Save unlimited trips with full history",
              "Destination-specific budget guides",
              "Group cost splitter for friends and family",
              "Early access to new premium features",
            ].map((feature) => (
              <li key={feature} className="flex items-start gap-2.5 text-sm">
                <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <span className="text-foreground">{feature}</span>
              </li>
            ))}
          </ul>

          <div className="bg-primary/5 border border-primary/15 rounded-xl p-3 mb-4">
            <p className="text-xs text-muted-foreground leading-relaxed">
              <span className="font-semibold text-foreground">Coming soon.</span>{" "}
              Premium isn't open for purchase yet — we're polishing it. Join the
              early access list and we'll let you know the moment it launches.
            </p>
          </div>

          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={onClose}
              className="flex-1 text-sm"
            >
              Maybe later
            </Button>
            <Button
              onClick={onClose}
              className="flex-1 text-sm bg-primary hover:bg-primary/90"
            >
              <Sparkles className="w-4 h-4 mr-1.5" />
              Notify me
            </Button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
