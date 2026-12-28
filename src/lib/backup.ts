import type { DatabaseSync } from "node:sqlite";
import type {
  BackupPayload,
  CoachMessage,
  DailyHealthLog,
  DistanceUnit,
  ExerciseTemplate,
  Routine,
  RoutineExercise,
  RoutineFolder,
  SleepLog,
  UserSettings,
  WeightUnit,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from "./types";
import { withTransaction } from "./db";
import { recomputeExercisePRs } from "./pr";
import { isValidIsoDate, kgToLbs, metersToDisplayDistance } from "./units";

function csvCell(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  let s = String(raw);
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    s = `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportJsonBackup(db: DatabaseSync): BackupPayload {
  const user_settings = db.prepare("SELECT * FROM user_settings WHERE id = 1").get() as unknown as UserSettings;
  const exercise_templates = db
    .prepare("SELECT * FROM exercise_templates ORDER BY created_at ASC")
    .all() as unknown as ExerciseTemplate[];
  const routine_folders = db
    .prepare("SELECT * FROM routine_folders ORDER BY sort_order ASC")
    .all() as unknown as RoutineFolder[];
  const routines = db
    .prepare("SELECT * FROM routines ORDER BY sort_order ASC")
    .all() as unknown as Omit<Routine, "exercises">[];
  const routine_exercises = db
    .prepare("SELECT * FROM routine_exercises ORDER BY sort_order ASC")
    .all() as unknown as RoutineExercise[];
  const workouts = db
    .prepare("SELECT * FROM workouts ORDER BY started_at ASC")
    .all() as unknown as Omit<Workout, "exercises" | "exercise_count" | "set_count" | "pr_count">[];
  const workout_exercises = db
    .prepare("SELECT * FROM workout_exercises ORDER BY sort_order ASC")
    .all() as unknown as Omit<WorkoutExercise, "sets" | "exercise_name" | "muscle_group" | "equipment" | "exercise_type">[];
  const workout_sets = db
    .prepare("SELECT * FROM workout_sets ORDER BY set_order ASC")
    .all() as unknown as WorkoutSet[];
  const sleep_logs = db
    .prepare("SELECT * FROM sleep_logs ORDER BY date ASC")
    .all() as unknown as SleepLog[];
  const daily_health_logs = db
    .prepare("SELECT * FROM daily_health_logs ORDER BY date ASC")
    .all() as unknown as DailyHealthLog[];
  const coach_messages = db
    .prepare("SELECT * FROM coach_messages ORDER BY created_at ASC")
    .all() as unknown as CoachMessage[];

  return {
    schema_version: 1,
    exported_at: new Date().toISOString(),
    app: "PulseLift",
    user_settings,
    exercise_templates,
    routine_folders,
    routines,
    routine_exercises,
    workouts,
    workout_exercises,
    workout_sets,
    sleep_logs,
    daily_health_logs,
    coach_messages,
  };
}

export function exportWorkoutsCsv(
  db: DatabaseSync,
  weightUnit: WeightUnit,
  distanceUnit: DistanceUnit
): string {
  const rows = db
    .prepare(
      `SELECT
         w.id AS workout_id,
         w.title AS workout_title,
         w.started_at,
         w.duration_seconds AS workout_duration_seconds,
         et.name AS exercise_name,
         et.exercise_type,
         ws.set_order,
         ws.set_type,
         ws.weight_kg,
         ws.reps,
         ws.duration_seconds AS set_duration_seconds,
         ws.distance_meters,
         ws.rpe,
         ws.is_completed,
         ws.is_pr,
         w.notes AS workout_notes
       FROM workouts w
       JOIN workout_exercises we ON we.workout_id = w.id
       JOIN exercise_templates et ON et.id = we.exercise_id
       JOIN workout_sets ws ON ws.workout_exercise_id = we.id
       ORDER BY w.started_at DESC, we.sort_order ASC, ws.set_order ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const headers = [
    "workout_id",
    "workout_title",
    "started_at",
    "workout_duration_seconds",
    "exercise_name",
    "exercise_type",
    "set_order",
    "set_type",
    `weight_${weightUnit}`,
    "reps",
    "set_duration_seconds",
    `distance_${distanceUnit}`,
    "rpe",
    "is_completed",
    "is_pr",
    "workout_notes",
  ];

  const lines = [headers.join(",")];
  for (const r of rows) {
    const rawWeight = typeof r.weight_kg === "number" ? r.weight_kg : null;
    const displayWeight =
      rawWeight === null ? "" : weightUnit === "lbs" ? kgToLbs(rawWeight) : rawWeight;
    const rawDist = typeof r.distance_meters === "number" ? r.distance_meters : null;
    const displayDist =
      rawDist === null ? "" : metersToDisplayDistance(rawDist, distanceUnit);

    lines.push(
      [
        r.workout_id,
        r.workout_title,
        r.started_at,
        r.workout_duration_seconds,
        r.exercise_name,
        r.exercise_type,
        r.set_order,
        r.set_type,
        displayWeight,
        r.reps ?? "",
        r.set_duration_seconds ?? "",
        displayDist,
        r.rpe ?? "",
        r.is_completed,
        r.is_pr,
        r.workout_notes,
      ]
        .map(csvCell)
        .join(",")
    );
  }
  return lines.join("\n");
}

export function exportHealthCsv(db: DatabaseSync, weightUnit: WeightUnit): string {
  const healthRows = db
    .prepare("SELECT * FROM daily_health_logs ORDER BY date DESC")
    .all() as unknown as DailyHealthLog[];
  const sleepRows = db
    .prepare("SELECT * FROM sleep_logs ORDER BY date DESC")
    .all() as unknown as SleepLog[];

  const sleepByDate = new Map<string, SleepLog>();
  for (const s of sleepRows) {
    if (!sleepByDate.has(s.date)) sleepByDate.set(s.date, s);
  }

  const allDates = Array.from(
    new Set([...healthRows.map((h) => h.date), ...sleepRows.map((s) => s.date)])
  ).sort((a, b) => b.localeCompare(a));

  const healthByDate = new Map<string, DailyHealthLog>();
  for (const h of healthRows) {
    healthByDate.set(h.date, h);
  }

  const headers = [
    "date",
    `weight_${weightUnit}`,
    "resting_hr",
    "hrv_ms",
    "spo2_pct",
    "breathing_rate",
    "steps",
    "water_ml",
    "calories",
    "protein_g",
    "cardio_load",
    "energy_score",
    "sleep_duration_minutes",
    "sleep_score",
    "bedtime",
    "wake_time",
    "notes",
  ];

  const lines = [headers.join(",")];
  for (const date of allDates) {
    const h = healthByDate.get(date);
    const s = sleepByDate.get(date);
    const displayWeight =
      h?.weight_kg === null || h?.weight_kg === undefined
        ? ""
        : weightUnit === "lbs"
          ? kgToLbs(h.weight_kg)
          : h.weight_kg;

    lines.push(
      [
        date,
        displayWeight,
        h?.resting_hr ?? "",
        h?.hrv_ms ?? "",
        h?.spo2_pct ?? "",
        h?.breathing_rate ?? "",
        h?.steps ?? "",
        h?.water_ml ?? "",
        h?.calories ?? "",
        h?.protein_g ?? "",
        h?.cardio_load ?? "",
        h?.energy_score ?? "",
        s?.duration_minutes ?? "",
        s?.score ?? "",
        s?.bedtime ?? "",
        s?.wake_time ?? "",
        h?.notes || s?.notes || "",
      ]
        .map(csvCell)
        .join(",")
    );
  }
  return lines.join("\n");
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

function assertBackupPayload(raw: unknown): asserts raw is BackupPayload {
  if (!isPlainObject(raw)) {
    throw new Error("Invalid backup payload: expected JSON object.");
  }
  const p = raw;
  if (p.schema_version !== 1) {
    throw new Error("Unsupported backup schema_version (expected 1).");
  }
  if (!isPlainObject(p.user_settings)) {
    throw new Error("Invalid backup payload: user_settings must be an object.");
  }
  const s = p.user_settings;
  if (s.weight_unit !== "kg" && s.weight_unit !== "lbs") {
    throw new Error("Invalid backup payload: user_settings.weight_unit must be 'kg' or 'lbs'.");
  }
  if (s.distance_unit !== "km" && s.distance_unit !== "mi") {
    throw new Error("Invalid backup payload: user_settings.distance_unit must be 'km' or 'mi'.");
  }
  const arrayKeys = [
    "exercise_templates",
    "routine_folders",
    "routines",
    "routine_exercises",
    "workouts",
    "workout_exercises",
    "workout_sets",
    "sleep_logs",
    "daily_health_logs",
    "coach_messages",
  ] as const;
  for (const key of arrayKeys) {
    const arr = p[key];
    if (!Array.isArray(arr)) {
      throw new Error(`Invalid backup payload: '${key}' must be an array.`);
    }
    for (const item of arr) {
      if (!isPlainObject(item) || typeof item.id !== "string" || !item.id.trim()) {
        throw new Error(`Invalid backup payload: every item in '${key}' must be an object with string id.`);
      }
    }
  }
  for (const h of p.daily_health_logs as Array<Record<string, unknown>>) {
    if (typeof h.date !== "string" || !isValidIsoDate(h.date)) {
      throw new Error("Invalid backup payload: daily_health_logs entry has invalid date.");
    }
    if (typeof h.updated_at !== "string" || !Number.isFinite(Date.parse(h.updated_at))) {
      throw new Error("Invalid backup payload: daily_health_logs entry must include a valid updated_at timestamp.");
    }
  }
}

export function importJsonBackup(
  db: DatabaseSync,
  rawPayload: unknown,
  options: { mode: "restore" | "merge"; preserveSettings?: boolean }
): { importedCounts: Record<string, number> } {
  assertBackupPayload(rawPayload);
  const payload = rawPayload;

  const affectedExerciseIds = new Set<string>();

  withTransaction(db, () => {
    if (options.mode === "restore") {
      db.exec(`
        DELETE FROM coach_messages;
        DELETE FROM daily_health_logs;
        DELETE FROM sleep_logs;
        DELETE FROM workout_sets;
        DELETE FROM workout_exercises;
        DELETE FROM workouts;
        DELETE FROM routine_exercises;
        DELETE FROM routines;
        DELETE FROM routine_folders;
        DELETE FROM exercise_templates;
      `);
    }

    if (!options.preserveSettings || options.mode === "restore") {
      const s = payload.user_settings;
      if (options.mode === "restore" || !options.preserveSettings) {
        db.prepare(
          `INSERT INTO user_settings (
             id, weight_unit, distance_unit, daily_step_goal, daily_water_ml_goal,
             sleep_hours_goal, weekly_workout_goal, daily_calorie_goal, daily_protein_goal, updated_at
           ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             weight_unit = excluded.weight_unit,
             distance_unit = excluded.distance_unit,
             daily_step_goal = excluded.daily_step_goal,
             daily_water_ml_goal = excluded.daily_water_ml_goal,
             sleep_hours_goal = excluded.sleep_hours_goal,
             weekly_workout_goal = excluded.weekly_workout_goal,
             daily_calorie_goal = excluded.daily_calorie_goal,
             daily_protein_goal = excluded.daily_protein_goal,
             updated_at = excluded.updated_at`
        ).run(
          s.weight_unit ?? "kg",
          s.distance_unit ?? "km",
          s.daily_step_goal ?? 8000,
          s.daily_water_ml_goal ?? 2500,
          s.sleep_hours_goal ?? 8,
          s.weekly_workout_goal ?? 4,
          s.daily_calorie_goal ?? 2200,
          s.daily_protein_goal ?? 150,
          s.updated_at ?? new Date().toISOString()
        );
      }
    }

    const upsertExercise = db.prepare(
      `INSERT INTO exercise_templates (
         id, name, muscle_group, equipment, exercise_type, instructions, notes, is_custom, is_archived, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         muscle_group = excluded.muscle_group,
         equipment = excluded.equipment,
         exercise_type = excluded.exercise_type,
         instructions = excluded.instructions,
         notes = excluded.notes,
         is_custom = excluded.is_custom,
         is_archived = excluded.is_archived`
    );
    for (const ex of payload.exercise_templates) {
      upsertExercise.run(
        ex.id,
        ex.name,
        ex.muscle_group,
        ex.equipment,
        ex.exercise_type,
        ex.instructions ?? "",
        ex.notes ?? "",
        ex.is_custom ?? 0,
        ex.is_archived ?? 0,
        ex.created_at ?? new Date().toISOString()
      );
    }

    const upsertFolder = db.prepare(
      `INSERT INTO routine_folders (id, name, sort_order, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, sort_order = excluded.sort_order`
    );
    for (const f of payload.routine_folders) {
      upsertFolder.run(f.id, f.name, f.sort_order ?? 0, f.created_at ?? new Date().toISOString());
    }

    const upsertRoutine = db.prepare(
      `INSERT INTO routines (id, folder_id, name, notes, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         folder_id = excluded.folder_id,
         name = excluded.name,
         notes = excluded.notes,
         sort_order = excluded.sort_order,
         updated_at = excluded.updated_at`
    );
    for (const r of payload.routines) {
      upsertRoutine.run(
        r.id,
        r.folder_id ?? null,
        r.name,
        r.notes ?? "",
        r.sort_order ?? 0,
        r.created_at ?? new Date().toISOString(),
        r.updated_at ?? new Date().toISOString()
      );
    }

    const upsertRoutineEx = db.prepare(
      `INSERT INTO routine_exercises (
         id, routine_id, exercise_id, sort_order, rest_seconds, target_sets, target_reps, target_weight_kg, notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         routine_id = excluded.routine_id,
         exercise_id = excluded.exercise_id,
         sort_order = excluded.sort_order,
         rest_seconds = excluded.rest_seconds,
         target_sets = excluded.target_sets,
         target_reps = excluded.target_reps,
         target_weight_kg = excluded.target_weight_kg,
         notes = excluded.notes`
    );
    for (const re of payload.routine_exercises) {
      upsertRoutineEx.run(
        re.id,
        re.routine_id,
        re.exercise_id,
        re.sort_order ?? 0,
        re.rest_seconds ?? 90,
        re.target_sets ?? 3,
        re.target_reps ?? null,
        re.target_weight_kg ?? null,
        re.notes ?? ""
      );
    }

    const upsertWorkout = db.prepare(
      `INSERT INTO workouts (
         id, routine_id, title, notes, started_at, ended_at, duration_seconds, total_volume_kg, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         routine_id = excluded.routine_id,
         title = excluded.title,
         notes = excluded.notes,
         started_at = excluded.started_at,
         ended_at = excluded.ended_at,
         duration_seconds = excluded.duration_seconds,
         total_volume_kg = excluded.total_volume_kg`
    );
    for (const w of payload.workouts) {
      upsertWorkout.run(
        w.id,
        w.routine_id ?? null,
        w.title,
        w.notes ?? "",
        w.started_at,
        w.ended_at,
        w.duration_seconds ?? 0,
        w.total_volume_kg ?? 0,
        w.created_at ?? w.ended_at
      );
    }

    const existingWeStmt = db.prepare("SELECT exercise_id FROM workout_exercises WHERE id = ?");
    const upsertWorkoutEx = db.prepare(
      `INSERT INTO workout_exercises (id, workout_id, exercise_id, sort_order, notes)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         workout_id = excluded.workout_id,
         exercise_id = excluded.exercise_id,
         sort_order = excluded.sort_order,
         notes = excluded.notes`
    );
    for (const we of payload.workout_exercises) {
      const prevWe = existingWeStmt.get(we.id) as { exercise_id: string } | undefined;
      if (prevWe?.exercise_id) affectedExerciseIds.add(prevWe.exercise_id);
      affectedExerciseIds.add(we.exercise_id);
      upsertWorkoutEx.run(we.id, we.workout_id, we.exercise_id, we.sort_order ?? 0, we.notes ?? "");
    }

    const upsertSet = db.prepare(
      `INSERT INTO workout_sets (
         id, workout_exercise_id, set_order, set_type, weight_kg, reps, duration_seconds, distance_meters, rpe, is_completed, is_pr
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         workout_exercise_id = excluded.workout_exercise_id,
         set_order = excluded.set_order,
         set_type = excluded.set_type,
         weight_kg = excluded.weight_kg,
         reps = excluded.reps,
         duration_seconds = excluded.duration_seconds,
         distance_meters = excluded.distance_meters,
         rpe = excluded.rpe,
         is_completed = excluded.is_completed,
         is_pr = excluded.is_pr`
    );
    for (const ws of payload.workout_sets) {
      upsertSet.run(
        ws.id,
        ws.workout_exercise_id,
        ws.set_order,
        ws.set_type ?? "normal",
        ws.weight_kg ?? null,
        ws.reps ?? null,
        ws.duration_seconds ?? null,
        ws.distance_meters ?? null,
        ws.rpe ?? null,
        ws.is_completed ?? 1,
        ws.is_pr ?? 0
      );
    }

    const upsertSleep = db.prepare(
      `INSERT INTO sleep_logs (
         id, date, bedtime, wake_time, duration_minutes, rem_minutes, deep_minutes, light_minutes, awake_minutes, score, notes, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         date = excluded.date,
         bedtime = excluded.bedtime,
         wake_time = excluded.wake_time,
         duration_minutes = excluded.duration_minutes,
         rem_minutes = excluded.rem_minutes,
         deep_minutes = excluded.deep_minutes,
         light_minutes = excluded.light_minutes,
         awake_minutes = excluded.awake_minutes,
         score = excluded.score,
         notes = excluded.notes`
    );
    for (const sl of payload.sleep_logs) {
      upsertSleep.run(
        sl.id,
        sl.date,
        sl.bedtime,
        sl.wake_time,
        sl.duration_minutes,
        sl.rem_minutes ?? null,
        sl.deep_minutes ?? null,
        sl.light_minutes ?? null,
        sl.awake_minutes ?? null,
        sl.score,
        sl.notes ?? "",
        sl.created_at ?? new Date().toISOString()
      );
    }

    const findHealthByDate = db.prepare("SELECT id, updated_at FROM daily_health_logs WHERE date = ?");
    const findHealthById = db.prepare("SELECT id, date FROM daily_health_logs WHERE id = ?");
    const insertHealth = db.prepare(
      `INSERT INTO daily_health_logs (
         id, date, weight_kg, resting_hr, hrv_ms, spo2_pct, breathing_rate,
         steps, water_ml, calories, protein_g, cardio_load, energy_score, notes, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const updateHealthByDate = db.prepare(
      `UPDATE daily_health_logs SET
         weight_kg = ?, resting_hr = ?, hrv_ms = ?, spo2_pct = ?, breathing_rate = ?,
         steps = ?, water_ml = ?, calories = ?, protein_g = ?, cardio_load = ?, energy_score = ?,
         notes = ?, updated_at = ?
       WHERE date = ?`
    );
    for (const h of payload.daily_health_logs) {
      const existingByDate = findHealthByDate.get(h.date) as { id: string; updated_at: string } | undefined;
      if (existingByDate) {
        if (Date.parse(h.updated_at) >= Date.parse(existingByDate.updated_at)) {
          updateHealthByDate.run(
            h.weight_kg ?? null,
            h.resting_hr ?? null,
            h.hrv_ms ?? null,
            h.spo2_pct ?? null,
            h.breathing_rate ?? null,
            h.steps ?? null,
            h.water_ml ?? null,
            h.calories ?? null,
            h.protein_g ?? null,
            h.cardio_load ?? null,
            h.energy_score ?? null,
            h.notes ?? "",
            h.updated_at,
            h.date
          );
        }
      } else {
        const collisionById = findHealthById.get(h.id) as { id: string; date: string } | undefined;
        const safeId = collisionById ? crypto.randomUUID() : h.id;
        insertHealth.run(
          safeId,
          h.date,
          h.weight_kg ?? null,
          h.resting_hr ?? null,
          h.hrv_ms ?? null,
          h.spo2_pct ?? null,
          h.breathing_rate ?? null,
          h.steps ?? null,
          h.water_ml ?? null,
          h.calories ?? null,
          h.protein_g ?? null,
          h.cardio_load ?? null,
          h.energy_score ?? null,
          h.notes ?? "",
          h.updated_at
        );
      }
    }

    const upsertCoach = db.prepare(
      `INSERT INTO coach_messages (id, role, content, mode, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET content = excluded.content`
    );
    for (const cm of payload.coach_messages) {
      upsertCoach.run(cm.id, cm.role, cm.content, cm.mode, cm.created_at);
    }

    if (affectedExerciseIds.size > 0) {
      recomputeExercisePRs(db, Array.from(affectedExerciseIds));
    }
  });

  return {
    importedCounts: {
      exercises: payload.exercise_templates.length,
      routines: payload.routines.length,
      workouts: payload.workouts.length,
      sleep_logs: payload.sleep_logs.length,
      daily_health_logs: payload.daily_health_logs.length,
    },
  };
}
