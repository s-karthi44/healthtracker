import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { buildCoachContext, generateProactiveInsights } from "@/lib/coach";
import { addCoachInteraction, listCoachMessages } from "@/lib/repositories";
import { isPgEnabled } from "@/lib/pg";
import { addCoachInteractionPg, getCoachPageDataPg } from "@/lib/pgPulseRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function GET(req: Request) {
  if (isPgEnabled()) {
    return NextResponse.json(await getCoachPageDataPg(resolveProfileIdFromRequest(req)));
  }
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
  let body: { message?: string };
  try {
    body = (await req.json()) as { message?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body?.message?.trim()) {
    return NextResponse.json({ error: "message is required." }, { status: 400 });
  }

  try {
    const result = isPgEnabled()
      ? await addCoachInteractionPg(resolveProfileIdFromRequest(req), body.message)
      : await addCoachInteraction(body.message);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Coach failed to reply" },
      { status: 500 }
    );
  }
}
