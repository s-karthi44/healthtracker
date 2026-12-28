import { NextResponse } from "next/server";
import { createWorkout, listWorkouts, type CreateWorkoutInput } from "@/lib/repositories";

export async function GET() {
  return NextResponse.json({ workouts: listWorkouts() });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as CreateWorkoutInput;
    if (!body.title?.trim()) {
      return NextResponse.json({ error: "Workout title is required." }, { status: 400 });
    }
    if (!Array.isArray(body.exercises) || body.exercises.length === 0) {
      return NextResponse.json({ error: "Workout must include at least one exercise." }, { status: 400 });
    }
    const workout = createWorkout(body);
    return NextResponse.json({ workout }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save workout" },
      { status: 400 }
    );
  }
}
