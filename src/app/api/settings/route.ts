import { NextResponse } from "next/server";
import { getSettings, updateSettings } from "@/lib/repositories";

export async function GET() {
  return NextResponse.json({
    settings: getSettings(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  });
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const settings = updateSettings(body);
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
