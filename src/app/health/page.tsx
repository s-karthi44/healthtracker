import { AppShell } from "@/components/AppShell";
import { HealthVitals } from "@/components/HealthVitals";
import { getSettings, listHealthLogs } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default function HealthPage() {
  const logs = listHealthLogs(30);
  const settings = getSettings();

  return (
    <AppShell>
      <HealthVitals initialLogs={logs} weightUnit={settings.weight_unit} />
    </AppShell>
  );
}
