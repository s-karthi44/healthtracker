import { NextResponse } from "next/server";
import { getDashboardSummary } from "@/lib/repositories";
import { isPgEnabled } from "@/lib/pg";
import { getDashboardSummaryPg } from "@/lib/pgPulseRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function GET(req: Request) {
  try {
    if (isPgEnabled()) {
      const profileId = resolveProfileIdFromRequest(req);
      const summary = await getDashboardSummaryPg(profileId);
      return NextResponse.json(summary);
    }
    const summary = getDashboardSummary();
    return NextResponse.json(summary);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load dashboard" },
      { status: 500 }
    );
  }
}
