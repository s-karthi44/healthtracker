import { NextResponse } from "next/server";
import { deleteWorkout, getWorkoutById } from "@/lib/repositories";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const workout = getWorkoutById(id);
  if (!workout) {
    return NextResponse.json({ error: "Workout not found." }, { status: 404 });
  }
  return NextResponse.json({ workout });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const deleted = deleteWorkout(id);
  if (!deleted) {
    return NextResponse.json({ error: "Workout not found." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
