import { AppShell } from "@/components/AppShell";
import { SettingsPanel } from "@/components/SettingsPanel";
import { getSettings } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  const settings = getSettings();

  return (
    <AppShell>
      <SettingsPanel
        initialSettings={settings}
        geminiConfigured={Boolean(process.env.GEMINI_API_KEY?.trim())}
      />
    </AppShell>
  );
}
