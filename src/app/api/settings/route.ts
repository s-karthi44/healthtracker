import { NextResponse } from "next/server";
import { getSettings, updateSettings } from "@/lib/repositories";
import { isPgEnabled } from "@/lib/pg";
import { getSettingsPg, updateSettingsPg } from "@/lib/pgPulseRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function GET(req: Request) {
  const settings = isPgEnabled()
    ? await getSettingsPg(resolveProfileIdFromRequest(req))
    : getSettings();
  return NextResponse.json({
    settings,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  });
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const settings = isPgEnabled()
      ? await updateSettingsPg(resolveProfileIdFromRequest(req), body)
      : updateSettings(body);
    return NextResponse.json({
      settings,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update settings" },
      { status: 400 }
    );
  }
}
