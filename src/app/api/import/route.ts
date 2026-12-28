import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { importJsonBackup } from "@/lib/backup";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      mode?: unknown;
      preserveSettings?: boolean;
      payload?: unknown;
    };
    if (body.mode !== "restore" && body.mode !== "merge") {
      return NextResponse.json(
        { error: "mode is required and must be 'restore' or 'merge'." },
        { status: 400 }
      );
    }
    const db = getDb();
    const result = importJsonBackup(db, body.payload, {
      mode: body.mode,
      preserveSettings: body.preserveSettings,
    });
    return NextResponse.json({ ok: true, mode: body.mode, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import JSON backup" },
      { status: 400 }
    );
  }
}
