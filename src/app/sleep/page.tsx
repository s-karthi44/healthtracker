import { AppShell } from "@/components/AppShell";
import { SleepTracker } from "@/components/SleepTracker";
import { getSettings, listSleepLogs } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default function SleepPage() {
  const logs = listSleepLogs(90);
  const settings = getSettings();

  return (
    <AppShell>
      <SleepTracker initialLogs={logs} sleepGoalHours={settings.sleep_hours_goal} />
    </AppShell>
  );
}
