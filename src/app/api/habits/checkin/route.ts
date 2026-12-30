import { NextResponse } from "next/server";
import { toggleHabitCheckinPg } from "@/lib/fitnessOsPgRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { habitId?: string; date?: string; completed?: boolean };
    if (!body.habitId) return NextResponse.json({ error: "habitId is required." }, { status: 400 });
    const result = await toggleHabitCheckinPg({
      habitId: body.habitId,
      profileId: resolveProfileIdFromRequest(req),
      date: body.date,
      completed: body.completed,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to toggle check-in" },
      { status: 400 }
    );
  }
}
