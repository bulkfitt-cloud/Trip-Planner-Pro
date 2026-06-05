import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Download, Loader2 } from "lucide-react";
import type { TripFormData } from "@/lib/schema";

export async function generateAndDownloadBlueprint(data: TripFormData) {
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

/**
 * PDF export — available to everyone with no sign-in or premium gate.
 * The heavy renderer chunk is only loaded on click.
 */
export function ExportPDFButton({ data }: ExportPDFButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setError(null);
    setLoading(true);
    try {
      await generateAndDownloadBlueprint(data);
    } catch (err) {
      console.error("PDF export failed", err);
      setError("Something went wrong — please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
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
          <Download className="w-4 h-4" />
        )}
        {loading ? "Building your PDF…" : "Export Travel Blueprint PDF"}
      </Button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
