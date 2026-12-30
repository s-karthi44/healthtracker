import { NextResponse } from "next/server";
import { createHabitPg } from "@/lib/fitnessOsPgRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function POST(req: Request) {
  try {
    const profileId = resolveProfileIdFromRequest(req);
    const body = await req.json();
    const habit = await createHabitPg(profileId, body);
    return NextResponse.json({ habit }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create habit" },
      { status: 400 }
    );
  }
}
