import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { getDb, resetDbForTests } from "@/lib/db";
import {
  exportJsonBackup,
  exportWorkoutsCsv,
  exportHealthCsv,
  importJsonBackup,
} from "@/lib/backup";

let tempDir: string;
let dbPath: string;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pulselift-backup-"));
  dbPath = path.join(tempDir, "test.db");
  process.env.PULSE_DB_PATH = dbPath;
  resetDbForTests(dbPath);
});

afterEach(() => {
  resetDbForTests();
  delete process.env.PULSE_DB_PATH;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("JSON backup export and import", () => {
  it("rejects malformed backup payload without mutating database", () => {
    const db = getDb();
    const beforeCount = (db.prepare("SELECT COUNT(*) as c FROM exercise_templates").get() as { c: number }).c;

    expect(() =>
      importJsonBackup(db, { schema_version: 999, workouts: "bad" }, { mode: "restore" })
    ).toThrow();

    const afterCount = (db.prepare("SELECT COUNT(*) as c FROM exercise_templates").get() as { c: number }).c;
    expect(afterCount).toBe(beforeCount);
  });

  it("supports Full Restore and Merge upsert with daily_health_logs date conflict resolution", () => {
    const db = getDb();
    // Insert a local health log for 2026-12-20 with older timestamp
    db.prepare(
      `INSERT INTO daily_health_logs (id, date, weight_kg, resting_hr, steps, notes, updated_at)
       VALUES (?, '2026-12-20', 75.0, 60, 5000, 'older', '2026-12-20T08:00:00Z')`
    ).run(crypto.randomUUID());

    // Insert a local sleep log that should survive merge
    const localSleepId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO sleep_logs (id, date, bedtime, wake_time, duration_minutes, score, notes, created_at)
       VALUES (?, '2026-12-19', '23:00', '07:00', 480, 88, 'local', '2026-12-19T07:00:00Z')`
    ).run(localSleepId);

    const backup = exportJsonBackup(db);
    // Modify backup payload: newer health log on same date, plus an extra sleep log
    const incomingHealthId = crypto.randomUUID();
    const incomingSleepId = crypto.randomUUID();
    backup.daily_health_logs = [
      {
        id: incomingHealthId,
        date: "2026-12-20",
        weight_kg: 74.4,
        resting_hr: 57,
        hrv_ms: 62,
        spo2_pct: 98,
        breathing_rate: 14,
        steps: 9200,
        water_ml: 2400,
        calories: 2100,
        protein_g: 155,
        cardio_load: 6,
        energy_score: 8,
        notes: "newer",
        updated_at: "2026-12-20T20:00:00Z",
      },
    ];
    backup.sleep_logs = [
      {
        id: incomingSleepId,
        date: "2026-12-20",
        bedtime: "23:15",
        wake_time: "06:45",
        duration_minutes: 450,
        rem_minutes: 95,
        deep_minutes: 85,
        light_minutes: 250,
        awake_minutes: 20,
        score: 86,
        notes: "merged sleep",
        created_at: "2026-12-20T06:50:00Z",
      },
    ];

    // Merge mode keeps local 12-19 sleep and updates 12-20 health because updated_at is newer
    importJsonBackup(db, backup, { mode: "merge", preserveSettings: true });

    const sleeps = db.prepare("SELECT date FROM sleep_logs ORDER BY date ASC").all() as Array<{ date: string }>;
    expect(sleeps.map((s) => s.date)).toEqual(["2026-12-19", "2026-12-20"]);

    const h20 = db.prepare("SELECT weight_kg, notes FROM daily_health_logs WHERE date = '2026-12-20'").get() as {
      weight_kg: number;
      notes: string;
    };
    expect(h20.weight_kg).toBe(74.4);
    expect(h20.notes).toBe("newer");

    // Full Restore wipes local-only 12-19 sleep and leaves only backup's 12-20 sleep
    importJsonBackup(db, backup, { mode: "restore" });
    const sleepsAfterRestore = db.prepare("SELECT date FROM sleep_logs").all() as Array<{ date: string }>;
    expect(sleepsAfterRestore.map((s) => s.date)).toEqual(["2026-12-20"]);
  });
});

describe("CSV export escaping", () => {
  it("quotes commas/quotes/newlines and neutralizes spreadsheet formula prefixes", () => {
    const db = getDb();
    db.prepare(
      `INSERT INTO daily_health_logs (id, date, weight_kg, resting_hr, steps, notes, updated_at)
       VALUES (?, '2026-12-21', 73.5, 58, 8400, '=SUM(A1:A2), "quoted"\nline2', '2026-12-21T10:00:00Z')`
    ).run(crypto.randomUUID());

    const healthCsv = exportHealthCsv(db, "kg");
    expect(healthCsv).toContain("'=SUM(A1:A2)");
    expect(healthCsv).toContain('""quoted""');

    const wId = crypto.randomUUID();
    const weId = crypto.randomUUID();
    db.prepare(
      "INSERT INTO workouts (id, routine_id, title, notes, started_at, ended_at, duration_seconds, total_volume_kg, created_at) VALUES (?, NULL, '+Danger, Title', 'note', '2026-12-21T10:00:00Z', '2026-12-21T10:45:00Z', 2700, 1000, '2026-12-21T10:45:00Z')"
    ).run(wId);
    db.prepare(
      "INSERT INTO workout_exercises (id, workout_id, exercise_id, sort_order, notes) VALUES (?, ?, 'ex-bench-press', 0, '')"
    ).run(weId, wId);
    db.prepare(
      "INSERT INTO workout_sets (id, workout_exercise_id, set_order, set_type, weight_kg, reps, is_completed, is_pr) VALUES (?, ?, 1, 'normal', 100, 10, 1, 1)"
    ).run(crypto.randomUUID(), weId);

    const workoutCsv = exportWorkoutsCsv(db, "kg", "km");
    expect(workoutCsv).toContain("'+Danger, Title");
    expect(workoutCsv).toContain("Barbell Bench Press");
  });
});
