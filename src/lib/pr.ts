import type { DatabaseSync } from "node:sqlite";
import type { ExerciseType, SetType } from "./types";
import { computeEpley1RM, computeSetVolumeKg, toLocalIsoDate } from "./units";
import { withTransaction } from "./db";

interface CandidateSetRow {
  set_id: string;
  exercise_id: string;
  exercise_type: ExerciseType;
  started_at: string;
  set_type: SetType;
  weight_kg: number | null;
  reps: number | null;
  duration_seconds: number | null;
  distance_meters: number | null;
  is_completed: number;
}

function rankScore(row: CandidateSetRow): number {
  switch (row.exercise_type) {
    case "weight_reps": {
      const w = row.weight_kg ?? 0;
      const r = row.reps ?? 0;
      const e1rm = computeEpley1RM(w, r);
      return e1rm * 10000 + w * 100 + r;
    }
    case "bodyweight_reps": {
      const added = Math.max(0, row.weight_kg ?? 0);
      const r = Math.max(0, row.reps ?? 0);
      // 70 kg baseline ensures bodyweight-only volume/reps (e.g. 0kg x 50) outranks 1kg x 1
      return (70 + added) * r;
    }
    case "duration":
      return row.duration_seconds ?? 0;
    case "distance_duration": {
      const dist = row.distance_meters ?? 0;
      const dur = Math.min(row.duration_seconds ?? 999_999, 999_999);
      return dist * 1_000_000_000 - dur;
    }
  }
}

export function recomputeExercisePRs(db: DatabaseSync, exerciseIds: string[]): void {
  const uniqueIds = Array.from(new Set(exerciseIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  withTransaction(db, () => {
    const clearStmt = db.prepare(
      `UPDATE workout_sets SET is_pr = 0
       WHERE workout_exercise_id IN (
         SELECT id FROM workout_exercises WHERE exercise_id = ?
       )`
    );
    const selectStmt = db.prepare(
      `SELECT
         ws.id AS set_id,
         we.exercise_id,
         et.exercise_type,
         w.started_at,
         ws.set_type,
         ws.weight_kg,
         ws.reps,
         ws.duration_seconds,
         ws.distance_meters,
         ws.is_completed
       FROM workout_sets ws
       JOIN workout_exercises we ON we.id = ws.workout_exercise_id
       JOIN workouts w ON w.id = we.workout_id
       JOIN exercise_templates et ON et.id = we.exercise_id
       WHERE we.exercise_id = ?
         AND ws.is_completed = 1
         AND ws.set_type != 'warmup'
       ORDER BY w.started_at ASC, ws.set_order ASC`
    );
    const markPrStmt = db.prepare("UPDATE workout_sets SET is_pr = 1 WHERE id = ?");

    for (const exerciseId of uniqueIds) {
      clearStmt.run(exerciseId);
      const rows = selectStmt.all(exerciseId) as unknown as CandidateSetRow[];
      if (rows.length === 0) continue;

      let best: CandidateSetRow | null = null;
      let bestRank = -Infinity;
      for (const row of rows) {
        const hasValue =
          (row.exercise_type === "weight_reps" && (row.weight_kg ?? 0) > 0 && (row.reps ?? 0) > 0) ||
          (row.exercise_type === "bodyweight_reps" && (row.reps ?? 0) > 0) ||
          (row.exercise_type === "duration" && (row.duration_seconds ?? 0) > 0) ||
          (row.exercise_type === "distance_duration" && (row.distance_meters ?? 0) > 0);

        if (!hasValue) continue;
        const score = rankScore(row);
        if (score > bestRank) {
          bestRank = score;
          best = row;
        }
      }

      if (best) {
        markPrStmt.run(best.set_id);
      }
    }
  });
}

export function getPreviousExerciseSets(
  db: DatabaseSync,
  exerciseId: string,
  excludeWorkoutId?: string
): Array<{
  set_order: number;
  set_type: SetType;
  weight_kg: number | null;
  reps: number | null;
  duration_seconds: number | null;
  distance_meters: number | null;
}> {
  const latestWe = (
    excludeWorkoutId
      ? db
          .prepare(
            `SELECT we.id FROM workout_exercises we
             JOIN workouts w ON w.id = we.workout_id
             WHERE we.exercise_id = ? AND w.id != ?
             ORDER BY w.started_at DESC LIMIT 1`
          )
          .get(exerciseId, excludeWorkoutId)
      : db
          .prepare(
            `SELECT we.id FROM workout_exercises we
             JOIN workouts w ON w.id = we.workout_id
             WHERE we.exercise_id = ?
             ORDER BY w.started_at DESC LIMIT 1`
          )
          .get(exerciseId)
  ) as { id: string } | undefined;

  if (!latestWe) return [];

  return db
    .prepare(
      `SELECT set_order, set_type, weight_kg, reps, duration_seconds, distance_meters
       FROM workout_sets
       WHERE workout_exercise_id = ? AND is_completed = 1
       ORDER BY set_order ASC`
    )
    .all(latestWe.id) as Array<{
    set_order: number;
    set_type: SetType;
    weight_kg: number | null;
    reps: number | null;
    duration_seconds: number | null;
    distance_meters: number | null;
  }>;
}

export interface ExerciseHistoryEntry {
  workout_id: string;
  workout_title: string;
  started_at: string;
  sets: Array<{
    id: string;
    set_order: number;
    set_type: SetType;
    weight_kg: number | null;
    reps: number | null;
    duration_seconds: number | null;
    distance_meters: number | null;
    rpe: number | null;
    is_pr: number;
  }>;
}

export function getExerciseStatsAndHistory(db: DatabaseSync, exerciseId: string) {
  const ex = db
    .prepare("SELECT exercise_type FROM exercise_templates WHERE id = ?")
    .get(exerciseId) as { exercise_type: ExerciseType } | undefined;

  const exerciseType: ExerciseType = ex?.exercise_type ?? "weight_reps";

  const rows = db
    .prepare(
      `SELECT
         w.id AS workout_id,
         w.title AS workout_title,
         w.started_at,
         ws.id AS set_id,
         ws.set_order,
         ws.set_type,
         ws.weight_kg,
         ws.reps,
         ws.duration_seconds,
         ws.distance_meters,
         ws.rpe,
         ws.is_completed,
         ws.is_pr
       FROM workout_exercises we
       JOIN workouts w ON w.id = we.workout_id
       JOIN workout_sets ws ON ws.workout_exercise_id = we.id
       WHERE we.exercise_id = ? AND ws.is_completed = 1
       ORDER BY w.started_at ASC, ws.set_order ASC`
    )
    .all(exerciseId) as Array<{
    workout_id: string;
    workout_title: string;
    started_at: string;
    set_id: string;
    set_order: number;
    set_type: SetType;
    weight_kg: number | null;
    reps: number | null;
    duration_seconds: number | null;
    distance_meters: number | null;
    rpe: number | null;
    is_completed: number;
    is_pr: number;
  }>;

  let maxWeightKg: number | null = null;
  let bestEst1RmKg: number | null = null;
  let bestSetVolumeKg: number | null = null;
  let bestSessionVolumeKg: number | null = null;
  let maxReps: number | null = null;
  let maxDurationSeconds: number | null = null;
  let maxDistanceMeters: number | null = null;
  let bestPaceSecPerKm: number | null = null;

  const byWorkout = new Map<string, ExerciseHistoryEntry>();

  for (const r of rows) {
    let entry = byWorkout.get(r.workout_id);
    if (!entry) {
      entry = {
        workout_id: r.workout_id,
        workout_title: r.workout_title,
        started_at: r.started_at,
        sets: [],
      };
      byWorkout.set(r.workout_id, entry);
    }
    entry.sets.push({
      id: r.set_id,
      set_order: r.set_order,
      set_type: r.set_type,
      weight_kg: r.weight_kg,
      reps: r.reps,
      duration_seconds: r.duration_seconds,
      distance_meters: r.distance_meters,
      rpe: r.rpe,
      is_pr: r.is_pr,
    });

    if (r.set_type === "warmup") continue;

    if (r.weight_kg !== null && r.weight_kg > 0) {
      maxWeightKg = maxWeightKg === null ? r.weight_kg : Math.max(maxWeightKg, r.weight_kg);
    }
    if (r.reps !== null && r.reps > 0) {
      maxReps = maxReps === null ? r.reps : Math.max(maxReps, r.reps);
    }
    if (r.weight_kg !== null && r.reps !== null && r.weight_kg > 0 && r.reps > 0) {
      const e1rm = computeEpley1RM(r.weight_kg, r.reps);
      bestEst1RmKg = bestEst1RmKg === null ? e1rm : Math.max(bestEst1RmKg, e1rm);
    }
    const setVol = computeSetVolumeKg(exerciseType, {
      set_type: r.set_type,
      weight_kg: r.weight_kg,
      reps: r.reps,
      is_completed: r.is_completed,
    });
    if (setVol > 0) {
      bestSetVolumeKg = bestSetVolumeKg === null ? setVol : Math.max(bestSetVolumeKg, setVol);
    }
    if (r.duration_seconds !== null && r.duration_seconds > 0) {
      maxDurationSeconds =
        maxDurationSeconds === null ? r.duration_seconds : Math.max(maxDurationSeconds, r.duration_seconds);
    }
    if (r.distance_meters !== null && r.distance_meters > 0) {
      maxDistanceMeters =
        maxDistanceMeters === null ? r.distance_meters : Math.max(maxDistanceMeters, r.distance_meters);
      if (r.duration_seconds !== null && r.duration_seconds > 0) {
        const pace = Math.round((r.duration_seconds / (r.distance_meters / 1000)) * 10) / 10;
        bestPaceSecPerKm = bestPaceSecPerKm === null ? pace : Math.min(bestPaceSecPerKm, pace);
      }
    }
  }

  const series = Array.from(byWorkout.values()).map((w) => {
    let sessionVolumeKg = 0;
    let sessionMaxWeightKg: number | null = null;
    let sessionEst1RmKg: number | null = null;
    let sessionMaxReps: number | null = null;
    let sessionMaxDurationSec: number | null = null;
    let sessionMaxDistanceMeters: number | null = null;

    for (const s of w.sets) {
      if (s.set_type === "warmup") continue;
      sessionVolumeKg += computeSetVolumeKg(exerciseType, {
        set_type: s.set_type,
        weight_kg: s.weight_kg,
        reps: s.reps,
        is_completed: 1,
      });
      if (s.weight_kg !== null && s.weight_kg > 0) {
        sessionMaxWeightKg = sessionMaxWeightKg === null ? s.weight_kg : Math.max(sessionMaxWeightKg, s.weight_kg);
      }
      if (s.weight_kg !== null && s.reps !== null && s.weight_kg > 0 && s.reps > 0) {
        const e = computeEpley1RM(s.weight_kg, s.reps);
        sessionEst1RmKg = sessionEst1RmKg === null ? e : Math.max(sessionEst1RmKg, e);
      }
      if (s.reps !== null && s.reps > 0) {
        sessionMaxReps = sessionMaxReps === null ? s.reps : Math.max(sessionMaxReps, s.reps);
      }
      if (s.duration_seconds !== null && s.duration_seconds > 0) {
        sessionMaxDurationSec =
          sessionMaxDurationSec === null ? s.duration_seconds : Math.max(sessionMaxDurationSec, s.duration_seconds);
      }
      if (s.distance_meters !== null && s.distance_meters > 0) {
        sessionMaxDistanceMeters =
          sessionMaxDistanceMeters === null ? s.distance_meters : Math.max(sessionMaxDistanceMeters, s.distance_meters);
      }
    }

    if (sessionVolumeKg > 0) {
      bestSessionVolumeKg =
        bestSessionVolumeKg === null ? sessionVolumeKg : Math.max(bestSessionVolumeKg, sessionVolumeKg);
    }

    return {
      date: toLocalIsoDate(w.started_at),
      maxWeightKg: sessionMaxWeightKg,
      est1RmKg: sessionEst1RmKg,
      volumeKg: Math.round(sessionVolumeKg * 100) / 100,
      maxReps: sessionMaxReps,
      maxDurationSec: sessionMaxDurationSec,
      maxDistanceMeters: sessionMaxDistanceMeters,
    };
  });

  return {
    prs: {
      maxWeightKg,
      bestEst1RmKg,
      bestSetVolumeKg,
      bestSessionVolumeKg,
      maxReps,
      maxDurationSeconds,
      maxDistanceMeters,
      bestPaceSecPerKm,
    },
    series,
    history: Array.from(byWorkout.values()).reverse(),
  };
}
