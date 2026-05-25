import { AppShell } from "@/components/AppShell";
import { ComingNextPanel } from "@/components/ComingNextPanel";
import { PiggyBank } from "lucide-react";

export default function SaveTab() {
  return (
    <AppShell>
      <ComingNextPanel
        icon={PiggyBank}
        eyebrow="Save"
        title="Your financial control center is coming here."
        body="Savings plan, live tracker, already-paid amounts, trip progress, and the affordability check will move into this tab in the next update."
      />
    </AppShell>
  );
}
