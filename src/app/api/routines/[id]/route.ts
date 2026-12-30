import { NextResponse } from "next/server";
import { deleteRoutine, duplicateRoutine, getRoutineById, updateRoutine } from "@/lib/repositories";
import { isPgEnabled } from "@/lib/pg";
import { deleteRoutinePg, duplicateRoutinePg, getRoutineByIdPg, updateRoutinePg } from "@/lib/pgPulseRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const routine = isPgEnabled()
    ? await getRoutineByIdPg(resolveProfileIdFromRequest(req), id)
    : getRoutineById(id);
  if (!routine) return NextResponse.json({ error: "Routine not found." }, { status: 404 });
  return NextResponse.json({ routine });
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const routine = isPgEnabled()
      ? await updateRoutinePg(resolveProfileIdFromRequest(req), id, body)
      : updateRoutine(id, body);
    if (!routine) return NextResponse.json({ error: "Routine not found." }, { status: 404 });
    return NextResponse.json({ routine });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update routine" },
      { status: 400 }
    );
  }
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const routine = isPgEnabled()
    ? await duplicateRoutinePg(resolveProfileIdFromRequest(req), id)
    : duplicateRoutine(id);
  if (!routine) return NextResponse.json({ error: "Routine not found." }, { status: 404 });
  return NextResponse.json({ routine }, { status: 201 });
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const deleted = isPgEnabled()
    ? await deleteRoutinePg(resolveProfileIdFromRequest(req), id)
    : deleteRoutine(id);
  if (!deleted) return NextResponse.json({ error: "Routine not found." }, { status: 404 });
  return NextResponse.json({ deleted: true });
}
