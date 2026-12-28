import { AppShell } from "@/components/AppShell";
import { WorkoutHub } from "@/components/WorkoutHub";
import { getSettings, listFoldersAndRoutines, listWorkouts } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default function WorkoutPage() {
  const workouts = listWorkouts(50);
  const { folders, routines } = listFoldersAndRoutines();
  const settings = getSettings();

  return (
    <AppShell>
      <WorkoutHub
        workouts={workouts}
        routines={routines}
        folders={folders}
        weightUnit={settings.weight_unit}
      />
    </AppShell>
  );
}
