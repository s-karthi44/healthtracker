import { NextResponse } from "next/server";
import { listHealthLogs, upsertHealthLog } from "@/lib/repositories";

export async function GET(req?: Request) {
  const daysParam = req ? new URL(req.url).searchParams.get("days") : null;
  const days = Number(daysParam ?? 30);
  return NextResponse.json({ logs: listHealthLogs(Number.isFinite(days) && days > 0 ? days : 30) });
}

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    if (!body.date || !/^\d{4}-\d{2}-\d{2}$/.test(String(body.date))) {
      return NextResponse.json({ error: "Valid YYYY-MM-DD date is required." }, { status: 400 });
    }
    const log = upsertHealthLog(body);
    return NextResponse.json({ log });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save daily health log" },
      { status: 400 }
    );
  }
}
