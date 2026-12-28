import { NextResponse } from "next/server";
import { createRoutine, listFoldersAndRoutines, type RoutineExerciseInput } from "@/lib/repositories";

export async function GET() {
  return NextResponse.json(listFoldersAndRoutines());
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      name?: string;
      folder_id?: string | null;
      notes?: string;
      exercises?: RoutineExerciseInput[];
    };
    if (!body.name?.trim()) {
      return NextResponse.json({ error: "Routine name is required." }, { status: 400 });
    }
    if (!Array.isArray(body.exercises)) {
      return NextResponse.json({ error: "exercises array is required." }, { status: 400 });
    }
    const routine = createRoutine({
      name: body.name,
      folder_id: body.folder_id ?? null,
      notes: body.notes,
      exercises: body.exercises,
    });
    return NextResponse.json({ routine }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create routine" },
      { status: 400 }
    );
  }
}
