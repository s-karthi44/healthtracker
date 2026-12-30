import { NextResponse } from "next/server";
import { createPhysiqueCheckInPg, deletePhysiqueCheckInPg } from "@/lib/fitnessOsPgRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const checkin = await createPhysiqueCheckInPg(resolveProfileIdFromRequest(req), body);
    return NextResponse.json({ checkin }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create physique check-in" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id query param is required." }, { status: 400 });
    await deletePhysiqueCheckInPg(id, resolveProfileIdFromRequest(req));
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete physique check-in" },
      { status: 400 }
    );
  }
}
