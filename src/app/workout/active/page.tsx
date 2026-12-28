import { AppShell } from "@/components/AppShell";
import { WorkoutLogger, type PrefillWorkoutInput } from "@/components/WorkoutLogger";
import {
  getRoutineById,
  getSettings,
  getWorkoutById,
  listExercises,
} from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default async function ActiveWorkoutPage({
  searchParams,
}: {
  searchParams: Promise<{ routineId?: string; repeatWorkoutId?: string }>;
}) {
  const params = await searchParams;
  const exercises = listExercises({ includeArchived: false });
  const settings = getSettings();

  let prefill: PrefillWorkoutInput | null = null;

  if (params.routineId) {
    const routine = getRoutineById(params.routineId);
    if (routine) {
      prefill = {
        routine_id: routine.id,
        title: routine.name,
        notes: routine.notes,
        exercises: (routine.exercises ?? []).map((re) => ({
          exercise_id: re.exercise_id,
          exercise_name: re.exercise_name ?? "Exercise",
          exercise_type: re.exercise_type ?? "weight_reps",
          rest_seconds: re.rest_seconds ?? 90,
          sets: Array.from({ length: Math.max(1, re.target_sets || 3) }, () => ({
            set_type: "normal",
            weight_kg: re.target_weight_kg ?? null,
            reps: re.target_reps ?? null,
            duration_seconds: null,
            distance_meters: null,
          })),
        })),
      };
    }
  } else if (params.repeatWorkoutId) {
    const past = getWorkoutById(params.repeatWorkoutId);
    if (past) {
      prefill = {
        routine_id: past.routine_id,
        title: past.title,
        notes: past.notes,
        exercises: (past.exercises ?? []).map((we) => ({
          exercise_id: we.exercise_id,
          exercise_name: we.exercise_name ?? "Exercise",
          exercise_type: we.exercise_type ?? "weight_reps",
          rest_seconds: 90,
          sets: we.sets.map((s) => ({
            set_type: s.set_type,
            weight_kg: s.weight_kg,
            reps: s.reps,
            duration_seconds: s.duration_seconds,
            distance_meters: s.distance_meters,
          })),
        })),
      };
    }
  }

  return (
    <AppShell>
      <WorkoutLogger
        exercises={exercises}
        weightUnit={settings.weight_unit}
        distanceUnit={settings.distance_unit}
        prefill={prefill}
      />
    </AppShell>
  );
}
