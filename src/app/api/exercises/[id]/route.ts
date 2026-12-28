import { NextResponse } from "next/server";
import {
  deleteOrArchiveExercise,
  getExerciseDetail,
  updateExercise,
} from "@/lib/repositories";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const detail = getExerciseDetail(id);
  if (!detail) {
    return NextResponse.json({ error: "Exercise not found." }, { status: 404 });
  }
  return NextResponse.json(detail);
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const exercise = updateExercise(id, body);
    if (!exercise) {
      return NextResponse.json({ error: "Exercise not found." }, { status: 404 });
    }
    return NextResponse.json({ exercise });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update exercise" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const result = deleteOrArchiveExercise(id);
  if (!result) {
    return NextResponse.json({ error: "Exercise not found." }, { status: 404 });
  }
  return NextResponse.json(result);
}
