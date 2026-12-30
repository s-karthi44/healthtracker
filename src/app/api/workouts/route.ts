import { NextResponse } from "next/server";
import { createWorkout, listWorkouts, type CreateWorkoutInput } from "@/lib/repositories";
import { isPgEnabled } from "@/lib/pg";
import { createWorkoutPg, listWorkoutsPg } from "@/lib/pgPulseRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function GET(req: Request) {
  if (isPgEnabled()) {
    return NextResponse.json({ workouts: await listWorkoutsPg(resolveProfileIdFromRequest(req)) });
  }
  return NextResponse.json({ workouts: listWorkouts() });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as CreateWorkoutInput;
    if (!body.title?.trim()) return NextResponse.json({ error: "Workout title is required." }, { status: 400 });
    if (!Array.isArray(body.exercises) || body.exercises.length === 0) {
      return NextResponse.json({ error: "Workout must include at least one exercise." }, { status: 400 });
    }
    const workout = isPgEnabled()
      ? await createWorkoutPg(resolveProfileIdFromRequest(req), body)
      : createWorkout(body);
    return NextResponse.json({ workout }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save workout" },
      { status: 400 }
    );
  }
}
