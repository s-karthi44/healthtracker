import { AppShell } from "@/components/AppShell";
import { TodayPageLoader } from "@/components/PageLoaders";

export default function HomePage() {
  return (
    <AppShell>
      <TodayPageLoader />
    </AppShell>
  );
}
