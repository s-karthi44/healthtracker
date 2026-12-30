import { NextResponse } from "next/server";
import { deleteMealPg, updateMealPg } from "@/lib/fitnessOsPgRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const meal = await updateMealPg(id, resolveProfileIdFromRequest(req), body);
    return NextResponse.json({ meal });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update meal" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    await deleteMealPg(id, resolveProfileIdFromRequest(req));
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete meal" },
      { status: 400 }
    );
  }
}
