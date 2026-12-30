import { NextResponse } from "next/server";
import { createRoutine, listFoldersAndRoutines, type RoutineExerciseInput } from "@/lib/repositories";
import { isPgEnabled } from "@/lib/pg";
import { createRoutinePg, listFoldersAndRoutinesPg } from "@/lib/pgPulseRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function GET(req: Request) {
  if (isPgEnabled()) {
    return NextResponse.json(await listFoldersAndRoutinesPg(resolveProfileIdFromRequest(req)));
  }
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
    if (!body.name?.trim()) return NextResponse.json({ error: "Routine name is required." }, { status: 400 });
    if (!Array.isArray(body.exercises)) return NextResponse.json({ error: "exercises array is required." }, { status: 400 });

    const input = { name: body.name, folder_id: body.folder_id ?? null, notes: body.notes, exercises: body.exercises };
    const routine = isPgEnabled()
      ? await createRoutinePg(resolveProfileIdFromRequest(req), input)
      : createRoutine(input);
    return NextResponse.json({ routine }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create routine" },
      { status: 400 }
    );
  }
}
