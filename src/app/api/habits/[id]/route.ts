import { NextResponse } from "next/server";
import { deleteHabitPg, updateHabitPg } from "@/lib/fitnessOsPgRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const habit = await updateHabitPg(id, resolveProfileIdFromRequest(req), body);
    return NextResponse.json({ habit });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update habit" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    await deleteHabitPg(id, resolveProfileIdFromRequest(req));
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete habit" },
      { status: 400 }
    );
  }
}
