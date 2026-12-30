import { NextResponse } from "next/server";
import { createSleepLog, deleteSleepLog, listSleepLogs } from "@/lib/repositories";
import { isPgEnabled } from "@/lib/pg";
import { createSleepLogPg, deleteSleepLogPg, listSleepLogsPg } from "@/lib/pgPulseRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function GET(req: Request) {
  const daysParam = new URL(req.url).searchParams.get("days");
  const days = Number(daysParam ?? 30);
  const safeDays = Number.isFinite(days) && days > 0 ? days : 30;
  if (isPgEnabled()) {
    return NextResponse.json({ logs: await listSleepLogsPg(resolveProfileIdFromRequest(req), safeDays) });
  }
  return NextResponse.json({ logs: listSleepLogs(safeDays) });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (!body.date || !body.bedtime || !body.wake_time) {
      return NextResponse.json({ error: "date, bedtime, and wake_time are required." }, { status: 400 });
    }
    const sleep = isPgEnabled()
      ? await createSleepLogPg(resolveProfileIdFromRequest(req), body)
      : createSleepLog(body);
    return NextResponse.json({ sleep }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to log sleep" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id query param is required." }, { status: 400 });
  const ok = isPgEnabled()
    ? await deleteSleepLogPg(resolveProfileIdFromRequest(req), id)
    : deleteSleepLog(id);
  if (!ok) return NextResponse.json({ error: "Sleep log not found." }, { status: 404 });
  return NextResponse.json({ deleted: true });
}
