import { NextResponse } from "next/server";
import { deleteWorkout, getWorkoutById } from "@/lib/repositories";
import { isPgEnabled } from "@/lib/pg";
import { deleteWorkoutPg, getWorkoutByIdPg } from "@/lib/pgPulseRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const workout = isPgEnabled()
    ? await getWorkoutByIdPg(resolveProfileIdFromRequest(req), id)
    : getWorkoutById(id);
  if (!workout) return NextResponse.json({ error: "Workout not found." }, { status: 404 });
  return NextResponse.json({ workout });
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const deleted = isPgEnabled()
    ? await deleteWorkoutPg(resolveProfileIdFromRequest(req), id)
    : deleteWorkout(id);
  if (!deleted) return NextResponse.json({ error: "Workout not found." }, { status: 404 });
  return NextResponse.json({ deleted: true });
}
