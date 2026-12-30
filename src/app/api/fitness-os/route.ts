import { NextResponse } from "next/server";
import {
  getFitnessOsSnapshotPg,
  updateMacroTargetsPg,
  updatePrBenchmarkPg,
} from "@/lib/fitnessOsPgRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function GET(req: Request) {
  try {
    const profileId = resolveProfileIdFromRequest(req);
    const month = new URL(req.url).searchParams.get("month");
    const snapshot = await getFitnessOsSnapshotPg(profileId, month);
    return NextResponse.json(snapshot);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load Fitness OS" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const profileId = resolveProfileIdFromRequest(req);
    const body = (await req.json()) as {
      macroTargets?: {
        daily_calorie_goal?: number;
        daily_protein_goal?: number;
        daily_carbs_goal?: number;
        daily_fat_goal?: number;
      };
      prBenchmark?: {
        lift_key: "bench" | "squat" | "deadlift";
        current_kg?: number;
        target_kg?: number;
      };
    };

    if (body.macroTargets) {
      const macroTargets = await updateMacroTargetsPg(profileId, body.macroTargets);
      return NextResponse.json({ macroTargets });
    }
    if (body.prBenchmark) {
      const prBenchmark = await updatePrBenchmarkPg(profileId, body.prBenchmark);
      return NextResponse.json({ prBenchmark });
    }
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update Fitness OS settings" },
      { status: 400 }
    );
  }
}
