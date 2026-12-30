import { NextResponse } from "next/server";
import { updateWeeklySplitDayPg } from "@/lib/fitnessOsPgRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function PUT(req: Request) {
  try {
    const body = (await req.json()) as { day_index?: number; split_title?: string; exercises?: string[] };
    if (typeof body.day_index !== "number") {
      return NextResponse.json({ error: "day_index is required." }, { status: 400 });
    }
    const split = await updateWeeklySplitDayPg(resolveProfileIdFromRequest(req), {
      day_index: body.day_index,
      split_title: body.split_title,
      exercises: body.exercises,
    });
    return NextResponse.json({ split });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update weekly split" },
      { status: 400 }
    );
  }
}
