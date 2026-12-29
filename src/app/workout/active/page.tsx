import { AppShell } from "@/components/AppShell";
import { ActiveWorkoutPageLoader } from "@/components/PageLoaders";

export default function ActiveWorkoutPage() {
  return (
    <AppShell>
      <ActiveWorkoutPageLoader />
    </AppShell>
  );
}
