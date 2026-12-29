import { AppShell } from "@/components/AppShell";
import { WorkoutDetailPageLoader } from "@/components/PageLoaders";

export default function WorkoutDetailQueryPage() {
  return (
    <AppShell>
      <WorkoutDetailPageLoader />
    </AppShell>
  );
}
