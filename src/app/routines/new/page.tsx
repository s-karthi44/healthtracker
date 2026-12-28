import { AppShell } from "@/components/AppShell";
import { RoutineEditor } from "@/components/RoutineEditor";
import { getSettings, listExercises, listFoldersAndRoutines } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default function NewRoutinePage() {
  const { folders } = listFoldersAndRoutines();
  const exercises = listExercises({ includeArchived: false });
  const settings = getSettings();

  return (
    <AppShell>
      <RoutineEditor
        folders={folders}
        exercises={exercises}
        weightUnit={settings.weight_unit}
      />
    </AppShell>
  );
}
