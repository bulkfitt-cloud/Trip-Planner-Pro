import { useState } from "react";
import { TripFormData } from "@/lib/schema";
import { calculateTripFinances } from "@/lib/calculations";
import { useCostView, perTraveler } from "@/lib/costView";
import { CostViewToggle } from "./CostViewToggle";
import { format } from "date-fns";
import { Copy, Download, Printer, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";

interface TripSummaryProps {
  data: TripFormData;
}

const fmt = (val: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(val);

function buildSummaryText(data: TripFormData): string {
  const stats = calculateTripFinances(data);
  const tripDate = format(data.startDate, "MMMM d, yyyy");
  const travelerLabel = data.travelers === 1 ? "1 traveler" : `${data.travelers} travelers`;

  const lines = [
    `MyTravelPal — ${data.destination}`,
    ``,
    `Trip Details`,
    `  Departure:      ${tripDate}`,
    `  Length:         ${data.tripLength} days`,
    `  Travelers:      ${travelerLabel}`,
    `  Travel Style:   ${data.budgetStyle}`,
    ``,
    `Budget Summary`,
    `  Total Trip Cost:    ${fmt(stats.totalCost)}`,
    `  Already Saved:      ${fmt(data.amountSaved)}`,
    `  Still Needed:       ${fmt(stats.remainingNeeded)}`,
    ``,
    `Savings Goals`,
    `  Monthly:  ${fmt(stats.monthlySavings)}/month`,
    `  Weekly:   ${fmt(stats.weeklySavings)}/week`,
    `  Daily:    ${fmt(stats.dailySavings)}/day  (saving before the trip)`,
    ``,
    `On the Trip`,
    `  Daily Spending Budget:            ${fmt(stats.dailyAllowance)}/day  (group)`,
    `  Daily Spending Budget Per Person: ${fmt(stats.dailyAllowancePerPerson)}/day`,
    ``,
    `Key Dates`,
    `  Book flights by:  ${format(stats.flightDeadline, "MMMM d, yyyy")}`,
    `  Book lodging by:  ${format(stats.hotelDeadline, "MMMM d, yyyy")}`,
    ``,
    `Built with MyTravelPal`,
  ];

  return lines.join("\n");
}

export function TripSummary({ data }: TripSummaryProps) {
  const [copied, setCopied] = useState(false);
  const stats = calculateTripFinances(data);
  const summaryText = buildSummaryText(data);
  // The plain-text/copy export intentionally always shows group totals — it
  // is a shareable artefact and the recipients may be the other travelers.
  const { mode: costMode } = useCostView();
  const showShare = costMode === "individual" && data.travelers > 1;
  const per = (n: number) => perTraveler(n, data.travelers, costMode);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const el = document.createElement("textarea");
      el.value = summaryText;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  function handleDownload() {
    const filename = `mytravelpal-${data.destination
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}.txt`;
    const blob = new Blob([summaryText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handlePrint() {
    window.print();
  }

  const tripDate = format(data.startDate, "MMMM d, yyyy");

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden print:shadow-none"
    >
      {/* Header */}
      <div className="bg-primary/8 border-b border-border px-5 py-4 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Trip Summary</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Ready to share with your travel partner
          </p>
        </div>
        <div className="flex items-center gap-2 print:hidden flex-wrap">
          <CostViewToggle travelers={data.travelers} size="sm" />
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopy}
            className="gap-1.5 h-8 text-xs"
            data-testid="button-copy-summary"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Summary
              </>
            )}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownload}
            className="gap-1.5 h-8 text-xs"
            data-testid="button-download-summary"
          >
            <Download className="w-3.5 h-3.5" />
            Download
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="gap-1.5 h-8 text-xs"
            data-testid="button-print-summary"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save
          </Button>
        </div>
      </div>

      {/* Summary content */}
      <div className="p-5 space-y-4">
        {/* Destination & date headline */}
        <div>
          <p className="text-xl font-serif font-bold text-foreground">{data.destination}</p>
          <p className="text-sm text-muted-foreground mt-0.5">
            {tripDate} &middot; {data.tripLength} days &middot;{" "}
            {data.travelers} traveler{data.travelers > 1 ? "s" : ""} &middot; {data.budgetStyle}
          </p>
        </div>

        {/* Key numbers grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            {
              label: showShare ? "Your Share" : "Total Cost",
              value: fmt(per(stats.totalCost)),
              sub: showShare ? `${fmt(stats.totalCost)} group` : null,
            },
            {
              label: showShare ? "Your Still Needed" : "Still Needed",
              value: fmt(per(stats.remainingNeeded)),
              sub: showShare ? `${fmt(stats.remainingNeeded)} group` : null,
            },
            {
              label: showShare ? "Your Monthly" : "Monthly Goal",
              value: `${fmt(per(stats.monthlySavings))}/mo`,
              sub: showShare ? `${fmt(stats.monthlySavings)}/mo group` : null,
            },
            {
              label: "Per Person/Day",
              value: `${fmt(stats.dailyAllowancePerPerson)}/day`,
              sub: null,
            },
          ].map(({ label, value, sub }) => (
            <div key={label} className="bg-muted rounded-xl p-3 text-center">
              <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
              <p className="text-sm font-bold text-foreground tabular-nums">{value}</p>
              {sub && (
                <p className="text-[10px] text-muted-foreground/70 mt-0.5 tabular-nums">
                  {sub}
                </p>
              )}
            </div>
          ))}
        </div>

        {/* Savings breakdown row */}
        <div className="flex flex-wrap gap-x-6 gap-y-1 px-1">
          <div className="flex items-baseline gap-1.5">
            <span className="text-xs text-muted-foreground">Weekly</span>
            <span className="text-sm font-semibold text-foreground tabular-nums">
              {fmt(per(stats.weeklySavings))}/wk
            </span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xs text-muted-foreground">Daily (saving)</span>
            <span className="text-sm font-semibold text-foreground tabular-nums">
              {fmt(per(stats.dailySavings))}/day
            </span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xs text-muted-foreground">Group spend/day</span>
            <span className="text-sm font-semibold text-foreground tabular-nums">
              {fmt(stats.dailyAllowance)}/day
            </span>
          </div>
        </div>

        {/* Key dates */}
        <div className="flex flex-wrap gap-x-6 gap-y-1 border-t border-border pt-3 px-1">
          <div className="flex items-baseline gap-1.5">
            <span className="text-xs text-muted-foreground">Book flights by</span>
            <span className="text-xs font-semibold text-primary">
              {format(stats.flightDeadline, "MMM d, yyyy")}
            </span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xs text-muted-foreground">Book lodging by</span>
            <span className="text-xs font-semibold text-primary">
              {format(stats.hotelDeadline, "MMM d, yyyy")}
            </span>
          </div>
        </div>

        {/* Plain-text preview (collapsed) */}
        <details className="group print:hidden">
          <summary className="text-xs text-muted-foreground cursor-pointer hover:text-primary transition-colors select-none list-none flex items-center gap-1.5">
            <span className="group-open:hidden">Show plain text (for copying)</span>
            <span className="hidden group-open:inline">Hide plain text</span>
          </summary>
          <pre className="mt-2 p-3 bg-muted rounded-xl text-xs text-muted-foreground font-mono leading-relaxed overflow-x-auto whitespace-pre-wrap break-words">
            {summaryText}
          </pre>
        </details>
      </div>
    </motion.div>
  );
}
