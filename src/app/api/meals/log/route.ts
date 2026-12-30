import { NextResponse } from "next/server";
import { deleteMealLogPg, logMealPg } from "@/lib/fitnessOsPgRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const log = await logMealPg(resolveProfileIdFromRequest(req), body);
    return NextResponse.json({ log }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to log meal" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id query param is required." }, { status: 400 });
    await deleteMealLogPg(id, resolveProfileIdFromRequest(req));
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete meal log" },
      { status: 400 }
    );
  }
}
