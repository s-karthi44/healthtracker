import { AppShell } from "@/components/AppShell";
import { TodayHub } from "@/components/TodayHub";
import { getDashboardSummary } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const summary = getDashboardSummary();
  return (
    <AppShell>
      <TodayHub initialData={summary} />
    </AppShell>
  );
}
