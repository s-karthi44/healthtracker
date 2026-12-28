import { AppShell } from "@/components/AppShell";
import { ExerciseLibrary } from "@/components/ExerciseLibrary";
import { listExercises } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default function ExercisesPage() {
  const exercises = listExercises({ includeArchived: false });
  return (
    <AppShell>
      <ExerciseLibrary initialExercises={exercises} />
    </AppShell>
  );
}
