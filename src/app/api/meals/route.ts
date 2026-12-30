import { NextResponse } from "next/server";
import { createMealPg } from "@/lib/fitnessOsPgRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const meal = await createMealPg(resolveProfileIdFromRequest(req), body);
    return NextResponse.json({ meal }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create meal" },
      { status: 400 }
    );
  }
}
