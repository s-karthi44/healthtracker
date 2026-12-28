import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { buildCoachContext, generateProactiveInsights } from "@/lib/coach";
import { addCoachInteraction, listCoachMessages } from "@/lib/repositories";

export async function GET() {
  const db = getDb();
  const ctx = buildCoachContext(db);
  return NextResponse.json({
    messages: listCoachMessages(),
    insights: generateProactiveInsights(ctx),
    readiness: ctx.readiness,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { message?: string };
    if (!body.message?.trim()) {
      return NextResponse.json({ error: "message is required." }, { status: 400 });
    }
    const result = await addCoachInteraction(body.message);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Coach failed to reply" },
      { status: 500 }
    );
  }
}
