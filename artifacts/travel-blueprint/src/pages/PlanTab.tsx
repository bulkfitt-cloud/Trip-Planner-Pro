import { AppShell } from "@/components/AppShell";
import { ComingNextPanel } from "@/components/ComingNextPanel";
import { Map } from "lucide-react";

export default function PlanTab() {
  return (
    <AppShell>
      <ComingNextPanel
        icon={Map}
        eyebrow="Plan"
        title="Trip planning lives here next."
        body="Budget overview, cost breakdown, booking timeline, and your checklist will move into this tab in the next update. Nothing is going away — we're just giving each one room to breathe."
      />
    </AppShell>
  );
}
