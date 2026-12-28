import { NextResponse } from "next/server";
import { getDashboardSummary } from "@/lib/repositories";

export async function GET() {
  try {
    const summary = getDashboardSummary();
    return NextResponse.json(summary);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load dashboard" },
      { status: 500 }
    );
  }
}
