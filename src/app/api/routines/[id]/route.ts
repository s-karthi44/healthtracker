import { NextResponse } from "next/server";
import {
  deleteRoutine,
  duplicateRoutine,
  getRoutineById,
  updateRoutine,
} from "@/lib/repositories";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const routine = getRoutineById(id);
  if (!routine) {
    return NextResponse.json({ error: "Routine not found." }, { status: 404 });
  }
  return NextResponse.json({ routine });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const routine = updateRoutine(id, body);
    if (!routine) {
      return NextResponse.json({ error: "Routine not found." }, { status: 404 });
    }
    return NextResponse.json({ routine });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update routine" },
      { status: 400 }
    );
  }
}

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const routine = duplicateRoutine(id);
  if (!routine) {
    return NextResponse.json({ error: "Routine not found." }, { status: 404 });
  }
  return NextResponse.json({ routine }, { status: 201 });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const deleted = deleteRoutine(id);
  if (!deleted) {
    return NextResponse.json({ error: "Routine not found." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
