import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { getDb, resetDbForTests, withTransaction } from "@/lib/db";
import { seedDatabaseIfEmpty } from "@/lib/seed";
import { recomputeExercisePRs, getPreviousExerciseSets, getExerciseStatsAndHistory } from "@/lib/pr";

let tempDir: string;
let dbPath: string;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pulselift-db-"));
  dbPath = path.join(tempDir, "test.db");
  process.env.PULSE_DB_PATH = dbPath;
  resetDbForTests(dbPath);
});

afterEach(() => {
  resetDbForTests();
  delete process.env.PULSE_DB_PATH;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("SQLite initialization and idempotent seed", () => {
  it("seeds exercises, starter folder, and routines idempotently", () => {
    const db = getDb();
    const initialCount = (db.prepare("SELECT COUNT(*) as c FROM exercise_templates").get() as { c: number }).c;
    expect(initialCount).toBeGreaterThanOrEqual(40);

    seedDatabaseIfEmpty(db);
    const afterSecondSeed = (db.prepare("SELECT COUNT(*) as c FROM exercise_templates").get() as { c: number }).c;
    expect(afterSecondSeed).toBe(initialCount);

    const routineCount = (db.prepare("SELECT COUNT(*) as c FROM routines").get() as { c: number }).c;
    expect(routineCount).toBe(3);
  });
});

describe("PR computation and deletion recomputation", () => {
  function insertWorkout(
    exerciseId: string,
    startedAt: string,
    sets: Array<{ set_type?: string; weight_kg?: number | null; reps?: number | null; duration_seconds?: number | null; distance_meters?: number | null; is_completed?: number }>
  ): string {
    const db = getDb();
    const workoutId = crypto.randomUUID();
    const weId = crypto.randomUUID();

    withTransaction(db, () => {
      db.prepare(
        "INSERT INTO workouts (id, routine_id, title, notes, started_at, ended_at, duration_seconds, total_volume_kg, created_at) VALUES (?, NULL, ?, '', ?, ?, 1800, 0, ?)"
      ).run(workoutId, "Test Session", startedAt, startedAt, startedAt);

      db.prepare(
        "INSERT INTO workout_exercises (id, workout_id, exercise_id, sort_order, notes) VALUES (?, ?, ?, 0, '')"
      ).run(weId, workoutId, exerciseId);

      sets.forEach((s, idx) => {
        db.prepare(
          "INSERT INTO workout_sets (id, workout_exercise_id, set_order, set_type, weight_kg, reps, duration_seconds, distance_meters, rpe, is_completed, is_pr) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 0)"
        ).run(
          crypto.randomUUID(),
          weId,
          idx + 1,
          s.set_type ?? "normal",
          s.weight_kg ?? null,
          s.reps ?? null,
          s.duration_seconds ?? null,
          s.distance_meters ?? null,
          s.is_completed ?? 1
        );
      });
    });

    recomputeExercisePRs(db, [exerciseId]);
    return workoutId;
  }

  it("marks best weight/1RM as PR and recomputes cleanly after deleting newer workout", () => {
    const db = getDb();
    const bench = db
      .prepare("SELECT id FROM exercise_templates WHERE name = 'Barbell Bench Press'")
      .get() as { id: string };

    const w1 = insertWorkout(bench.id, "2026-12-01T10:00:00Z", [
      { set_type: "warmup", weight_kg: 120, reps: 1 }, // warmup never PR
      { set_type: "normal", weight_kg: 80, reps: 8 },
    ]);

    const w2 = insertWorkout(bench.id, "2026-12-05T10:00:00Z", [
      { set_type: "normal", weight_kg: 90, reps: 6 },
    ]);

    const prSetsBeforeDelete = db
      .prepare(
        `SELECT ws.weight_kg, we.workout_id FROM workout_sets ws
         JOIN workout_exercises we ON we.id = ws.workout_exercise_id
         WHERE we.exercise_id = ? AND ws.is_pr = 1`
      )
      .all(bench.id) as Array<{ weight_kg: number; workout_id: string }>;

    expect(prSetsBeforeDelete.length).toBe(1);
    expect(prSetsBeforeDelete[0].workout_id).toBe(w2);
    expect(prSetsBeforeDelete[0].weight_kg).toBe(90);

    // Delete heavier workout w2 and recompute
    db.prepare("DELETE FROM workouts WHERE id = ?").run(w2);
    recomputeExercisePRs(db, [bench.id]);

    const prSetsAfterDelete = db
      .prepare(
        `SELECT ws.weight_kg, we.workout_id FROM workout_sets ws
         JOIN workout_exercises we ON we.id = ws.workout_exercise_id
         WHERE we.exercise_id = ? AND ws.is_pr = 1`
      )
      .all(bench.id) as Array<{ weight_kg: number; workout_id: string }>;

    expect(prSetsAfterDelete.length).toBe(1);
    expect(prSetsAfterDelete[0].workout_id).toBe(w1);
    expect(prSetsAfterDelete[0].weight_kg).toBe(80);
  });

  it("computes PRs and history for bodyweight, duration, and distance_duration exercises", () => {
    const db = getDb();
    const pullUp = db.prepare("SELECT id FROM exercise_templates WHERE exercise_type = 'bodyweight_reps' LIMIT 1").get() as { id: string };
    const plank = db.prepare("SELECT id FROM exercise_templates WHERE exercise_type = 'duration' LIMIT 1").get() as { id: string };
    const run = db.prepare("SELECT id FROM exercise_templates WHERE exercise_type = 'distance_duration' LIMIT 1").get() as { id: string };

    insertWorkout(pullUp.id, "2026-12-02T10:00:00Z", [{ weight_kg: 0, reps: 12 }]);
    insertWorkout(plank.id, "2026-12-02T10:00:00Z", [{ duration_seconds: 95 }]);
    insertWorkout(run.id, "2026-12-02T10:00:00Z", [{ distance_meters: 5000, duration_seconds: 1500 }]);

    const pullStats = getExerciseStatsAndHistory(db, pullUp.id);
    expect(pullStats.prs.maxReps).toBe(12);

    const plankStats = getExerciseStatsAndHistory(db, plank.id);
    expect(plankStats.prs.maxDurationSeconds).toBe(95);

    const runStats = getExerciseStatsAndHistory(db, run.id);
    expect(runStats.prs.maxDistanceMeters).toBe(5000);
    expect(runStats.prs.bestPaceSecPerKm).toBeCloseTo(300, 1);

    const prevPull = getPreviousExerciseSets(db, pullUp.id);
    expect(prevPull[0].reps).toBe(12);
  });

  it("ranks bodyweight_reps (0kgx50 > 1kgx1), distance_duration (5000m null > 4999m), and recomputes after deleting earlier PR workout", () => {
    const db = getDb();
    const pullUp = db.prepare("SELECT id FROM exercise_templates WHERE exercise_type = 'bodyweight_reps' LIMIT 1").get() as { id: string };
    const run = db.prepare("SELECT id FROM exercise_templates WHERE exercise_type = 'distance_duration' LIMIT 1").get() as { id: string };
    const squat = db.prepare("SELECT id FROM exercise_templates WHERE name = 'Barbell Back Squat'").get() as { id: string };

    insertWorkout(pullUp.id, "2026-12-03T10:00:00Z", [
      { weight_kg: 1, reps: 1 },
      { weight_kg: 0, reps: 50 },
    ]);
    const pullPr = db
      .prepare("SELECT ws.reps FROM workout_sets ws JOIN workout_exercises we ON we.id = ws.workout_exercise_id WHERE we.exercise_id = ? AND ws.is_pr = 1")
      .get(pullUp.id) as { reps: number };
    expect(pullPr.reps).toBe(50);

    insertWorkout(run.id, "2026-12-03T11:00:00Z", [
      { distance_meters: 4999, duration_seconds: 1500 },
      { distance_meters: 5000, duration_seconds: null },
    ]);
    const runPr = db
      .prepare("SELECT ws.distance_meters FROM workout_sets ws JOIN workout_exercises we ON we.id = ws.workout_exercise_id WHERE we.exercise_id = ? AND ws.is_pr = 1")
      .get(run.id) as { distance_meters: number };
    expect(runPr.distance_meters).toBe(5000);

    // Earlier workout holds PR; delete earlier workout and confirm later workout gets PR
    const wEarlier = insertWorkout(squat.id, "2026-12-01T10:00:00Z", [{ weight_kg: 140, reps: 5 }]);
    const wLater = insertWorkout(squat.id, "2026-12-04T10:00:00Z", [{ weight_kg: 120, reps: 5 }]);

    db.prepare("DELETE FROM workouts WHERE id = ?").run(wEarlier);
    recomputeExercisePRs(db, [squat.id]);

    const squatPr = db
      .prepare("SELECT we.workout_id, ws.weight_kg FROM workout_sets ws JOIN workout_exercises we ON we.id = ws.workout_exercise_id WHERE we.exercise_id = ? AND ws.is_pr = 1")
      .get(squat.id) as { workout_id: string; weight_kg: number };
    expect(squatPr.workout_id).toBe(wLater);
    expect(squatPr.weight_kg).toBe(120);
  });
});
