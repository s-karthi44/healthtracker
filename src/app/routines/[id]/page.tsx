import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { RoutineEditor } from "@/components/RoutineEditor";
import {
  getRoutineById,
  getSettings,
  listExercises,
  listFoldersAndRoutines,
} from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default async function EditRoutinePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const routine = getRoutineById(id);
  if (!routine) notFound();

  const { folders } = listFoldersAndRoutines();
  const exercises = listExercises({ includeArchived: false });
  const settings = getSettings();

  return (
    <AppShell>
      <RoutineEditor
        routine={routine}
        folders={folders}
        exercises={exercises}
        weightUnit={settings.weight_unit}
      />
    </AppShell>
  );
}
