import { AppShell } from "@/components/AppShell";
import { ComingNextPanel } from "@/components/ComingNextPanel";
import { MoreHorizontal } from "lucide-react";

export default function MoreTab() {
  return (
    <AppShell>
      <ComingNextPanel
        icon={MoreHorizontal}
        eyebrow="More"
        title="Tools, sharing, and account settings."
        body="Export PDF, print, copy summary, group expense splitter, billing, profile, and sign out will live here in the next update."
      />
    </AppShell>
  );
}
