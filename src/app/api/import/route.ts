import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { importJsonBackup } from "@/lib/backup";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      mode?: "restore" | "merge";
      preserveSettings?: boolean;
      payload?: unknown;
    };
    const mode = body.mode === "merge" ? "merge" : "restore";
    const db = getDb();
    const result = importJsonBackup(db, body.payload, {
      mode,
      preserveSettings: body.preserveSettings,
    });
    return NextResponse.json({ ok: true, mode, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import JSON backup" },
      { status: 400 }
    );
  }
}
