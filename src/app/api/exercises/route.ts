import { NextResponse } from "next/server";
import { createExercise, listExercises } from "@/lib/repositories";
import { isPgEnabled } from "@/lib/pg";
import { createExercisePg, listExercisesPg } from "@/lib/pgPulseRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";
import type { Equipment, ExerciseType, MuscleGroup } from "@/lib/types";

const ALLOWED_MUSCLES: MuscleGroup[] = [
  "Chest", "Back", "Legs", "Shoulders", "Arms", "Core", "Full Body", "Cardio",
];
const ALLOWED_EQUIPMENTS: Equipment[] = [
  "Barbell", "Dumbbell", "Machine", "Cable", "Bodyweight", "Kettlebell", "Cardio", "Other",
];
const ALLOWED_TYPES: ExerciseType[] = [
  "weight_reps", "bodyweight_reps", "duration", "distance_duration",
];

export async function GET(req: Request) {
  const searchParams = new URL(req.url).searchParams;
  const filters = {
    search: searchParams.get("search") ?? undefined,
    muscle_group: searchParams.get("muscle_group") ?? undefined,
    equipment: searchParams.get("equipment") ?? undefined,
    includeArchived: searchParams.get("includeArchived") === "true",
  };
  if (isPgEnabled()) {
    const exercises = await listExercisesPg(resolveProfileIdFromRequest(req), filters);
    return NextResponse.json({ exercises });
  }
  return NextResponse.json({ exercises: listExercises(filters) });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      name?: string;
      muscle_group?: MuscleGroup;
      equipment?: Equipment;
      exercise_type?: ExerciseType;
      instructions?: string;
      notes?: string;
    };
    if (!body.name?.trim()) {
      return NextResponse.json({ error: "Exercise name is required." }, { status: 400 });
    }
    const mg = body.muscle_group ?? "Full Body";
    const eq = body.equipment ?? "Other";
    const et = body.exercise_type ?? "weight_reps";
    if (!ALLOWED_MUSCLES.includes(mg)) {
      return NextResponse.json({ error: "Invalid muscle_group." }, { status: 400 });
    }
    if (!ALLOWED_EQUIPMENTS.includes(eq)) {
      return NextResponse.json({ error: "Invalid equipment." }, { status: 400 });
    }
    if (!ALLOWED_TYPES.includes(et)) {
      return NextResponse.json({ error: "Invalid exercise_type." }, { status: 400 });
    }

    const input = {
      name: body.name,
      muscle_group: mg,
      equipment: eq,
      exercise_type: et,
      instructions: body.instructions,
      notes: body.notes,
    };

    const exercise = isPgEnabled()
      ? await createExercisePg(resolveProfileIdFromRequest(req), input)
      : createExercise(input);
    return NextResponse.json({ exercise }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid exercise payload" },
      { status: 400 }
    );
  }
}
