import { NextResponse } from "next/server";
import { deleteOrArchiveExercise, getExerciseDetail, updateExercise } from "@/lib/repositories";
import { isPgEnabled } from "@/lib/pg";
import { deleteOrArchiveExercisePg, getExerciseDetailPg, updateExercisePg } from "@/lib/pgPulseRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const detail = isPgEnabled()
    ? await getExerciseDetailPg(resolveProfileIdFromRequest(req), id)
    : getExerciseDetail(id);
  if (!detail) return NextResponse.json({ error: "Exercise not found." }, { status: 404 });
  return NextResponse.json(detail);
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as Record<string, unknown>;
    const normalized: Record<string, unknown> = { ...body };
    if (typeof body.is_archived === "boolean") {
      normalized.is_archived = body.is_archived ? 1 : 0;
    }
    const exercise = isPgEnabled() ? await updateExercisePg(id, normalized) : updateExercise(id, normalized);
    if (!exercise) return NextResponse.json({ error: "Exercise not found." }, { status: 404 });
    return NextResponse.json({ exercise });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update exercise" },
      { status: 400 }
    );
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const result = isPgEnabled() ? await deleteOrArchiveExercisePg(id) : deleteOrArchiveExercise(id);
  if (!result) return NextResponse.json({ error: "Exercise not found." }, { status: 404 });
  return NextResponse.json(result);
}
