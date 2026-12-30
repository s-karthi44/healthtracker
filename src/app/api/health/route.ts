import { NextResponse } from "next/server";
import { listHealthLogs, upsertHealthLog } from "@/lib/repositories";
import { isPgEnabled } from "@/lib/pg";
import { listHealthLogsPg, upsertHealthLogPg } from "@/lib/pgPulseRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function GET(req: Request) {
  const daysParam = new URL(req.url).searchParams.get("days");
  const days = Number(daysParam ?? 30);
  const safeDays = Number.isFinite(days) && days > 0 ? days : 30;
  if (isPgEnabled()) {
    return NextResponse.json({ logs: await listHealthLogsPg(resolveProfileIdFromRequest(req), safeDays) });
  }
  return NextResponse.json({ logs: listHealthLogs(safeDays) });
}

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    if (!body.date || !/^\d{4}-\d{2}-\d{2}$/.test(String(body.date))) {
      return NextResponse.json({ error: "Valid YYYY-MM-DD date is required." }, { status: 400 });
    }
    const log = isPgEnabled()
      ? await upsertHealthLogPg(resolveProfileIdFromRequest(req), body)
      : upsertHealthLog(body);
    return NextResponse.json({ log });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save daily health log" },
      { status: 400 }
    );
  }
}
