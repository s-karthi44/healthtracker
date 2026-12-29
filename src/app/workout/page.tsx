import { AppShell } from "@/components/AppShell";
import { WorkoutPageLoader } from "@/components/PageLoaders";

export default function WorkoutPage() {
  return (
    <AppShell>
      <WorkoutPageLoader />
    </AppShell>
  );
}
