import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { exportHealthCsv, exportJsonBackup, exportWorkoutsCsv } from "@/lib/backup";
import { getSettings } from "@/lib/repositories";
import { isPgEnabled } from "@/lib/pg";
import { exportHealthCsvPg, exportJsonPg, exportWorkoutsCsvPg, getSettingsPg } from "@/lib/pgPulseRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function GET(req: Request) {
  const format = new URL(req.url).searchParams.get("format") ?? "json";

  if (isPgEnabled()) {
    const pid = resolveProfileIdFromRequest(req);
    const settings = await getSettingsPg(pid);
    if (format === "workouts-csv") {
      const csv = await exportWorkoutsCsvPg(pid, settings.weight_unit, settings.distance_unit);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="pulselift-workouts.csv"',
        },
      });
    }
    if (format === "health-csv") {
      const csv = await exportHealthCsvPg(pid, settings.weight_unit);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="pulselift-health.csv"',
        },
      });
    }
    const backup = await exportJsonPg(pid);
    return NextResponse.json(backup, {
      status: 200,
      headers: { "Content-Disposition": 'attachment; filename="pulselift-backup.json"' },
    });
  }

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
    headers: { "Content-Disposition": 'attachment; filename="pulselift-backup.json"' },
  });
}
