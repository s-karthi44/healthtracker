import { NextResponse } from "next/server";
import { createExercise, listExercises } from "@/lib/repositories";
import type { Equipment, ExerciseType, MuscleGroup } from "@/lib/types";

export async function GET(req?: Request) {
  const searchParams = req ? new URL(req.url).searchParams : null;
  const exercises = listExercises({
    search: searchParams?.get("search") ?? undefined,
    muscle_group: searchParams?.get("muscle_group") ?? undefined,
    equipment: searchParams?.get("equipment") ?? undefined,
    includeArchived: searchParams?.get("includeArchived") === "true",
  });
  return NextResponse.json({ exercises });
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
    const exercise = createExercise({
      name: body.name,
      muscle_group: body.muscle_group ?? "Full Body",
      equipment: body.equipment ?? "Other",
      exercise_type: body.exercise_type ?? "weight_reps",
      instructions: body.instructions,
      notes: body.notes,
    });
    return NextResponse.json({ exercise }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid exercise payload" },
      { status: 400 }
    );
  }
}
