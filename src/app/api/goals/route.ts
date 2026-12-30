import { NextResponse } from "next/server";
import { createGoalPg } from "@/lib/fitnessOsPgRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const goal = await createGoalPg(resolveProfileIdFromRequest(req), body);
    return NextResponse.json({ goal }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create goal" },
      { status: 400 }
    );
  }
}
