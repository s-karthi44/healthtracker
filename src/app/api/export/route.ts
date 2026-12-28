import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { exportHealthCsv, exportJsonBackup, exportWorkoutsCsv } from "@/lib/backup";
import { getSettings } from "@/lib/repositories";

export async function GET(req?: Request) {
  const format = (req ? new URL(req.url).searchParams.get("format") : null) ?? "json";
  const db = getDb();
  const settings = getSettings();

  if (format === "workouts-csv") {
    const csv = exportWorkoutsCsv(db, settings.weight_unit, settings.distance_unit);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="pulselift-workouts.csv"',
      },
    });
  }

  if (format === "health-csv") {
    const csv = exportHealthCsv(db, settings.weight_unit);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="pulselift-health.csv"',
      },
    });
  }

  const backup = exportJsonBackup(db);
  return NextResponse.json(backup, {
    status: 200,
    headers: {
      "Content-Disposition": 'attachment; filename="pulselift-backup.json"',
    },
  });
}
