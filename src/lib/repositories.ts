import crypto from "node:crypto";
import { getDb, withTransaction } from "./db";
import { getExerciseStatsAndHistory, getPreviousExerciseSets, recomputeExercisePRs } from "./pr";
import { buildCoachContext, generateProactiveInsights, replyAsCoach } from "./coach";
import {
  computeSetVolumeKg,
  computeSleepDurationMinutes,
  computeSleepScore,
  todayIsoDate,
} from "./units";
import type {
  CoachMessage,
  DailyHealthLog,
  DashboardSummary,
  Equipment,
  ExerciseTemplate,
  ExerciseType,
  MuscleGroup,
  Routine,
  RoutineExercise,
  RoutineFolder,
  SetType,
  SleepLog,
  UserSettings,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from "./types";

export function getSettings(): UserSettings {
  const db = getDb();
  return db.prepare("SELECT * FROM user_settings WHERE id = 1").get() as unknown as UserSettings;
}

export function updateSettings(patch: Partial<UserSettings>): UserSettings {
  const db = getDb();
  const current = getSettings();
  const updated: UserSettings = {
    ...current,
    weight_unit: patch.weight_unit === "lbs" ? "lbs" : patch.weight_unit === "kg" ? "kg" : current.weight_unit,
    distance_unit: patch.distance_unit === "mi" ? "mi" : patch.distance_unit === "km" ? "km" : current.distance_unit,
    daily_step_goal:
      typeof patch.daily_step_goal === "number" && patch.daily_step_goal > 0
        ? Math.round(patch.daily_step_goal)
        : current.daily_step_goal,
    daily_water_ml_goal:
      typeof patch.daily_water_ml_goal === "number" && patch.daily_water_ml_goal > 0
        ? Math.round(patch.daily_water_ml_goal)
        : current.daily_water_ml_goal,
    sleep_hours_goal:
      typeof patch.sleep_hours_goal === "number" && patch.sleep_hours_goal > 0
        ? Math.round(patch.sleep_hours_goal * 10) / 10
        : current.sleep_hours_goal,
    weekly_workout_goal:
      typeof patch.weekly_workout_goal === "number" && patch.weekly_workout_goal > 0
        ? Math.round(patch.weekly_workout_goal)
        : current.weekly_workout_goal,
    daily_calorie_goal:
      typeof patch.daily_calorie_goal === "number" && patch.daily_calorie_goal > 0
        ? Math.round(patch.daily_calorie_goal)
        : current.daily_calorie_goal,
    daily_protein_goal:
      typeof patch.daily_protein_goal === "number" && patch.daily_protein_goal > 0
        ? Math.round(patch.daily_protein_goal)
        : current.daily_protein_goal,
    updated_at: new Date().toISOString(),
  };

  db.prepare(
    `UPDATE user_settings SET
       weight_unit = ?, distance_unit = ?, daily_step_goal = ?, daily_water_ml_goal = ?,
       sleep_hours_goal = ?, weekly_workout_goal = ?, daily_calorie_goal = ?, daily_protein_goal = ?, updated_at = ?
     WHERE id = 1`
  ).run(
    updated.weight_unit,
    updated.distance_unit,
    updated.daily_step_goal,
    updated.daily_water_ml_goal,
    updated.sleep_hours_goal,
    updated.weekly_workout_goal,
    updated.daily_calorie_goal,
    updated.daily_protein_goal,
    updated.updated_at
  );
  return updated;
}

export function listExercises(filters?: {
  search?: string;
  muscle_group?: string;
  equipment?: string;
  includeArchived?: boolean;
}): ExerciseTemplate[] {
  const db = getDb();
  const clauses: string[] = [];
  const params: string[] = [];

  if (!filters?.includeArchived) {
    clauses.push("is_archived = 0");
  }
  if (filters?.search?.trim()) {
    clauses.push("LOWER(name) LIKE ?");
    params.push(`%${filters.search.trim().toLowerCase()}%`);
  }
  if (filters?.muscle_group?.trim() && filters.muscle_group !== "All") {
    clauses.push("muscle_group = ?");
    params.push(filters.muscle_group.trim());
  }
  if (filters?.equipment?.trim() && filters.equipment !== "All") {
    clauses.push("equipment = ?");
    params.push(filters.equipment.trim());
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  return db
    .prepare(`SELECT * FROM exercise_templates ${where} ORDER BY is_custom DESC, muscle_group ASC, name ASC`)
    .all(...params) as unknown as ExerciseTemplate[];
}

export function createExercise(input: {
  name: string;
  muscle_group: MuscleGroup;
  equipment: Equipment;
  exercise_type: ExerciseType;
  instructions?: string;
  notes?: string;
}): ExerciseTemplate {
  const db = getDb();
  const id = `ex-custom-${crypto.randomUUID()}`;
  const created_at = new Date().toISOString();
  db.prepare(
    `INSERT INTO exercise_templates (
       id, name, muscle_group, equipment, exercise_type, instructions, notes, is_custom, is_archived, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`
  ).run(
    id,
    input.name.trim(),
    input.muscle_group,
    input.equipment,
    input.exercise_type,
    input.instructions?.trim() ?? "",
    input.notes?.trim() ?? "",
    created_at
  );
  return db.prepare("SELECT * FROM exercise_templates WHERE id = ?").get(id) as unknown as ExerciseTemplate;
}

export function getExerciseDetail(id: string) {
  const db = getDb();
  const exercise = db.prepare("SELECT * FROM exercise_templates WHERE id = ?").get(id) as unknown as
    | ExerciseTemplate
    | undefined;
  if (!exercise) return null;

  const stats = getExerciseStatsAndHistory(db, id);
  const previousSets = getPreviousExerciseSets(db, id);
  return { exercise, stats, previousSets };
}

export function updateExercise(
  id: string,
  patch: Partial<Pick<ExerciseTemplate, "name" | "muscle_group" | "equipment" | "instructions" | "notes" | "is_archived">>
): ExerciseTemplate | null {
  const db = getDb();
  const current = db.prepare("SELECT * FROM exercise_templates WHERE id = ?").get(id) as unknown as
    | ExerciseTemplate
    | undefined;
  if (!current) return null;

  db.prepare(
    `UPDATE exercise_templates SET
       name = ?, muscle_group = ?, equipment = ?, instructions = ?, notes = ?, is_archived = ?
     WHERE id = ?`
  ).run(
    patch.name?.trim() || current.name,
    patch.muscle_group ?? current.muscle_group,
    patch.equipment ?? current.equipment,
    patch.instructions ?? current.instructions,
    patch.notes ?? current.notes,
    typeof patch.is_archived === "number" ? patch.is_archived : current.is_archived,
    id
  );
  return db.prepare("SELECT * FROM exercise_templates WHERE id = ?").get(id) as unknown as ExerciseTemplate;
}

export function deleteOrArchiveExercise(id: string): { deleted: boolean; archived: boolean } | null {
  const db = getDb();
  const current = db.prepare("SELECT * FROM exercise_templates WHERE id = ?").get(id) as unknown as
    | ExerciseTemplate
    | undefined;
  if (!current) return null;

  const weCount = (db.prepare("SELECT COUNT(*) as c FROM workout_exercises WHERE exercise_id = ?").get(id) as { c: number }).c;
  const reCount = (db.prepare("SELECT COUNT(*) as c FROM routine_exercises WHERE exercise_id = ?").get(id) as { c: number }).c;

  if (weCount > 0 || reCount > 0 || current.is_custom === 0) {
    db.prepare("UPDATE exercise_templates SET is_archived = 1 WHERE id = ?").run(id);
    return { deleted: false, archived: true };
  }

  db.prepare("DELETE FROM exercise_templates WHERE id = ?").run(id);
  return { deleted: true, archived: false };
}

export function listFoldersAndRoutines(): { folders: RoutineFolder[]; routines: Routine[] } {
  const db = getDb();
  const folders = db.prepare("SELECT * FROM routine_folders ORDER BY sort_order ASC, created_at ASC").all() as unknown as RoutineFolder[];
  const routines = db.prepare("SELECT * FROM routines ORDER BY sort_order ASC, created_at ASC").all() as unknown as Routine[];
  const exercises = db
    .prepare(
      `SELECT re.*, et.name AS exercise_name, et.muscle_group, et.equipment, et.exercise_type
       FROM routine_exercises re
       JOIN exercise_templates et ON et.id = re.exercise_id
       ORDER BY re.sort_order ASC`
    )
    .all() as unknown as RoutineExercise[];

  const byRoutine = new Map<string, RoutineExercise[]>();
  for (const ex of exercises) {
    const arr = byRoutine.get(ex.routine_id) ?? [];
    arr.push(ex);
    byRoutine.set(ex.routine_id, arr);
  }

  for (const r of routines) {
    r.exercises = byRoutine.get(r.id) ?? [];
  }
  return { folders, routines };
}

export function getRoutineById(id: string): Routine | null {
  const db = getDb();
  const routine = db.prepare("SELECT * FROM routines WHERE id = ?").get(id) as unknown as Routine | undefined;
  if (!routine) return null;

  const exercises = db
    .prepare(
      `SELECT re.*, et.name AS exercise_name, et.muscle_group, et.equipment, et.exercise_type
       FROM routine_exercises re
       JOIN exercise_templates et ON et.id = re.exercise_id
       WHERE re.routine_id = ?
       ORDER BY re.sort_order ASC`
    )
    .all(id) as unknown as RoutineExercise[];
  routine.exercises = exercises;
  return routine;
}

export function createFolder(name: string): RoutineFolder {
  const db = getDb();
  const id = `folder-${crypto.randomUUID()}`;
  const created_at = new Date().toISOString();
  const maxOrder = (db.prepare("SELECT COALESCE(MAX(sort_order), -1) as m FROM routine_folders").get() as { m: number }).m;
  db.prepare("INSERT INTO routine_folders (id, name, sort_order, created_at) VALUES (?, ?, ?, ?)").run(
    id,
    name.trim(),
    maxOrder + 1,
    created_at
  );
  return db.prepare("SELECT * FROM routine_folders WHERE id = ?").get(id) as unknown as RoutineFolder;
}

export function renameFolder(id: string, name: string): RoutineFolder | null {
  const db = getDb();
  const existing = db.prepare("SELECT * FROM routine_folders WHERE id = ?").get(id);
  if (!existing) return null;
  db.prepare("UPDATE routine_folders SET name = ? WHERE id = ?").run(name.trim(), id);
  return db.prepare("SELECT * FROM routine_folders WHERE id = ?").get(id) as unknown as RoutineFolder;
}

export function deleteFolder(id: string): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM routine_folders WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}

export interface RoutineExerciseInput {
  exercise_id: string;
  rest_seconds?: number;
  target_sets?: number;
  target_reps?: number | null;
  target_weight_kg?: number | null;
  notes?: string;
}

export function createRoutine(input: {
  name: string;
  folder_id?: string | null;
  notes?: string;
  exercises: RoutineExerciseInput[];
}): Routine {
  const db = getDb();
  const id = `routine-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const maxOrder = (db.prepare("SELECT COALESCE(MAX(sort_order), -1) as m FROM routines").get() as { m: number }).m;

  withTransaction(db, () => {
    db.prepare(
      "INSERT INTO routines (id, folder_id, name, notes, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(id, input.folder_id ?? null, input.name.trim(), input.notes?.trim() ?? "", maxOrder + 1, now, now);

    const insertEx = db.prepare(
      `INSERT INTO routine_exercises (
         id, routine_id, exercise_id, sort_order, rest_seconds, target_sets, target_reps, target_weight_kg, notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    input.exercises.forEach((ex, idx) => {
      insertEx.run(
        `re-${crypto.randomUUID()}`,
        id,
        ex.exercise_id,
        idx,
        ex.rest_seconds ?? 90,
        ex.target_sets ?? 3,
        ex.target_reps ?? null,
        ex.target_weight_kg ?? null,
        ex.notes?.trim() ?? ""
      );
    });
  });

  return getRoutineById(id)!;
}

export function updateRoutine(
  id: string,
  input: {
    name?: string;
    folder_id?: string | null;
    notes?: string;
    exercises?: RoutineExerciseInput[];
  }
): Routine | null {
  const db = getDb();
  const current = getRoutineById(id);
  if (!current) return null;

  const now = new Date().toISOString();
  withTransaction(db, () => {
    db.prepare(
      "UPDATE routines SET name = ?, folder_id = ?, notes = ?, updated_at = ? WHERE id = ?"
    ).run(
      input.name?.trim() || current.name,
      input.folder_id !== undefined ? input.folder_id : current.folder_id,
      input.notes !== undefined ? input.notes : current.notes,
      now,
      id
    );

    if (input.exercises) {
      db.prepare("DELETE FROM routine_exercises WHERE routine_id = ?").run(id);
      const insertEx = db.prepare(
        `INSERT INTO routine_exercises (
           id, routine_id, exercise_id, sort_order, rest_seconds, target_sets, target_reps, target_weight_kg, notes
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      input.exercises.forEach((ex, idx) => {
        insertEx.run(
          `re-${crypto.randomUUID()}`,
          id,
          ex.exercise_id,
          idx,
          ex.rest_seconds ?? 90,
          ex.target_sets ?? 3,
          ex.target_reps ?? null,
          ex.target_weight_kg ?? null,
          ex.notes?.trim() ?? ""
        );
      });
    }
  });

  return getRoutineById(id);
}

export function duplicateRoutine(id: string): Routine | null {
  const current = getRoutineById(id);
  if (!current) return null;
  return createRoutine({
    name: `${current.name} (Copy)`,
    folder_id: current.folder_id,
    notes: current.notes,
    exercises: (current.exercises ?? []).map((ex) => ({
      exercise_id: ex.exercise_id,
      rest_seconds: ex.rest_seconds,
      target_sets: ex.target_sets,
      target_reps: ex.target_reps,
      target_weight_kg: ex.target_weight_kg,
      notes: ex.notes,
    })),
  });
}

export function deleteRoutine(id: string): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM routines WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}

export function listWorkouts(limit = 50): Workout[] {
  const db = getDb();
  const workouts = db
    .prepare(
      `SELECT
         w.*,
         (SELECT COUNT(*) FROM workout_exercises we WHERE we.workout_id = w.id) AS exercise_count,
         (SELECT COUNT(*) FROM workout_sets ws JOIN workout_exercises we ON we.id = ws.workout_exercise_id WHERE we.workout_id = w.id AND ws.is_completed = 1) AS set_count,
         (SELECT COUNT(*) FROM workout_sets ws JOIN workout_exercises we ON we.id = ws.workout_exercise_id WHERE we.workout_id = w.id AND ws.is_pr = 1) AS pr_count
       FROM workouts w
       ORDER BY w.started_at DESC
       LIMIT ?`
    )
    .all(limit) as unknown as Workout[];
  return workouts;
}

export function getWorkoutById(id: string): Workout | null {
  const db = getDb();
  const workout = db.prepare("SELECT * FROM workouts WHERE id = ?").get(id) as unknown as Workout | undefined;
  if (!workout) return null;

  const wes = db
    .prepare(
      `SELECT we.*, et.name AS exercise_name, et.muscle_group, et.equipment, et.exercise_type
       FROM workout_exercises we
       JOIN exercise_templates et ON et.id = we.exercise_id
       WHERE we.workout_id = ?
       ORDER BY we.sort_order ASC`
    )
    .all(id) as unknown as WorkoutExercise[];

  const setStmt = db.prepare("SELECT * FROM workout_sets WHERE workout_exercise_id = ? ORDER BY set_order ASC");
  let prCount = 0;
  let setCount = 0;

  for (const we of wes) {
    we.sets = setStmt.all(we.id) as unknown as WorkoutSet[];
    for (const s of we.sets) {
      if (s.is_completed) setCount++;
      if (s.is_pr) prCount++;
    }
  }

  workout.exercises = wes;
  workout.exercise_count = wes.length;
  workout.set_count = setCount;
  workout.pr_count = prCount;
  return workout;
}

export interface CreateWorkoutInput {
  routine_id?: string | null;
  title: string;
  notes?: string;
  started_at: string;
  ended_at: string;
  exercises: Array<{
    exercise_id: string;
    notes?: string;
    sets: Array<{
      set_type?: SetType;
      weight_kg?: number | null;
      reps?: number | null;
      duration_seconds?: number | null;
      distance_meters?: number | null;
      rpe?: number | null;
      is_completed?: boolean | number;
    }>;
  }>;
}

export function createWorkout(input: CreateWorkoutInput): Workout {
  const db = getDb();
  const workoutId = crypto.randomUUID();
  const now = new Date().toISOString();
  const startMs = Date.parse(input.started_at);
  const endMs = Date.parse(input.ended_at);
  const durationSeconds =
    Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
      ? Math.round((endMs - startMs) / 1000)
      : 0;

  const exTypeStmt = db.prepare("SELECT exercise_type FROM exercise_templates WHERE id = ?");
  const touchedExerciseIds: string[] = [];

  withTransaction(db, () => {
    let totalVolumeKg = 0;
    const weInserts: Array<{ id: string; exercise_id: string; sort_order: number; notes: string }> = [];
    const setInserts: Array<WorkoutSet> = [];

    input.exercises.forEach((exInput, exIdx) => {
      const exRow = exTypeStmt.get(exInput.exercise_id) as { exercise_type: ExerciseType } | undefined;
      if (!exRow) {
        throw new Error(`Unknown exercise_id: ${exInput.exercise_id}`);
      }
      touchedExerciseIds.push(exInput.exercise_id);
      const weId = crypto.randomUUID();
      weInserts.push({
        id: weId,
        exercise_id: exInput.exercise_id,
        sort_order: exIdx,
        notes: exInput.notes?.trim() ?? "",
      });

      exInput.sets.forEach((s, setIdx) => {
        const setType: SetType = s.set_type ?? "normal";
        const completed = s.is_completed === false || s.is_completed === 0 ? 0 : 1;
        const weightKg = s.weight_kg ?? null;
        const reps = s.reps ?? null;

        totalVolumeKg += computeSetVolumeKg(exRow.exercise_type, {
          set_type: setType,
          weight_kg: weightKg,
          reps,
          is_completed: completed,
        });

        setInserts.push({
          id: crypto.randomUUID(),
          workout_exercise_id: weId,
          set_order: setIdx + 1,
          set_type: setType,
          weight_kg: weightKg,
          reps,
          duration_seconds: s.duration_seconds ?? null,
          distance_meters: s.distance_meters ?? null,
          rpe: s.rpe ?? null,
          is_completed: completed,
          is_pr: 0,
        });
      });
    });

    db.prepare(
      `INSERT INTO workouts (id, routine_id, title, notes, started_at, ended_at, duration_seconds, total_volume_kg, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      workoutId,
      input.routine_id ?? null,
      input.title.trim() || "Workout",
      input.notes?.trim() ?? "",
      input.started_at,
      input.ended_at,
      durationSeconds,
      Math.round(totalVolumeKg * 100) / 100,
      now
    );

    const insertWe = db.prepare(
      "INSERT INTO workout_exercises (id, workout_id, exercise_id, sort_order, notes) VALUES (?, ?, ?, ?, ?)"
    );
    for (const we of weInserts) {
      insertWe.run(we.id, workoutId, we.exercise_id, we.sort_order, we.notes);
    }

    const insertSet = db.prepare(
      `INSERT INTO workout_sets (
         id, workout_exercise_id, set_order, set_type, weight_kg, reps, duration_seconds, distance_meters, rpe, is_completed, is_pr
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    );
    for (const ws of setInserts) {
      insertSet.run(
        ws.id,
        ws.workout_exercise_id,
        ws.set_order,
        ws.set_type,
        ws.weight_kg,
        ws.reps,
        ws.duration_seconds,
        ws.distance_meters,
        ws.rpe,
        ws.is_completed
      );
    }
  });

  recomputeExercisePRs(db, touchedExerciseIds);
  return getWorkoutById(workoutId)!;
}

export function deleteWorkout(id: string): boolean {
  const db = getDb();
  const exercises = db
    .prepare("SELECT DISTINCT exercise_id FROM workout_exercises WHERE workout_id = ?")
    .all(id) as Array<{ exercise_id: string }>;
  const exerciseIds = exercises.map((e) => e.exercise_id);

  const res = db.prepare("DELETE FROM workouts WHERE id = ?").run(id);
  if (Number(res.changes) === 0) return false;

  if (exerciseIds.length > 0) {
    recomputeExercisePRs(db, exerciseIds);
  }
  return true;
}

export function listSleepLogs(days = 30): SleepLog[] {
  const db = getDb();
  return db
    .prepare("SELECT * FROM sleep_logs ORDER BY date DESC, created_at DESC LIMIT ?")
    .all(days) as unknown as SleepLog[];
}

export function createSleepLog(input: {
  date: string;
  bedtime: string;
  wake_time: string;
  duration_minutes?: number;
  rem_minutes?: number | null;
  deep_minutes?: number | null;
  light_minutes?: number | null;
  awake_minutes?: number | null;
  score?: number;
  notes?: string;
}): SleepLog {
  const db = getDb();
  const settings = getSettings();
  const duration_minutes =
    typeof input.duration_minutes === "number" && input.duration_minutes > 0
      ? Math.round(input.duration_minutes)
      : computeSleepDurationMinutes(input.bedtime, input.wake_time);

  const score =
    typeof input.score === "number" && input.score >= 0 && input.score <= 100
      ? Math.round(input.score)
      : computeSleepScore({
          durationMinutes: duration_minutes,
          targetHours: settings.sleep_hours_goal,
          remMinutes: input.rem_minutes,
          deepMinutes: input.deep_minutes,
          awakeMinutes: input.awake_minutes,
        });

  const id = crypto.randomUUID();
  const created_at = new Date().toISOString();
  db.prepare(
    `INSERT INTO sleep_logs (
       id, date, bedtime, wake_time, duration_minutes, rem_minutes, deep_minutes, light_minutes, awake_minutes, score, notes, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.date,
    input.bedtime,
    input.wake_time,
    duration_minutes,
    input.rem_minutes ?? null,
    input.deep_minutes ?? null,
    input.light_minutes ?? null,
    input.awake_minutes ?? null,
    score,
    input.notes?.trim() ?? "",
    created_at
  );

  return db.prepare("SELECT * FROM sleep_logs WHERE id = ?").get(id) as unknown as SleepLog;
}

export function deleteSleepLog(id: string): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM sleep_logs WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}

export function listHealthLogs(days = 30): DailyHealthLog[] {
  const db = getDb();
  const d = new Date();
  d.setDate(d.getDate() - Math.max(1, days));
  const cutoff = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return db
    .prepare("SELECT * FROM daily_health_logs WHERE date >= ? ORDER BY date DESC")
    .all(cutoff) as unknown as DailyHealthLog[];
}

export function upsertHealthLog(
  input: Partial<Omit<DailyHealthLog, "id" | "updated_at">> & { date: string; add_water_ml?: number }
): DailyHealthLog {
  const db = getDb();
  const existing = db.prepare("SELECT * FROM daily_health_logs WHERE date = ?").get(input.date) as unknown as
    | DailyHealthLog
    | undefined;
  const now = new Date().toISOString();

  const nextWater =
    typeof input.add_water_ml === "number"
      ? Math.max(0, (existing?.water_ml ?? 0) + input.add_water_ml)
      : input.water_ml !== undefined
        ? input.water_ml
        : existing?.water_ml ?? null;

  const merged = {
    id: existing?.id ?? crypto.randomUUID(),
    date: input.date,
    weight_kg: input.weight_kg !== undefined ? input.weight_kg : existing?.weight_kg ?? null,
    resting_hr: input.resting_hr !== undefined ? input.resting_hr : existing?.resting_hr ?? null,
    hrv_ms: input.hrv_ms !== undefined ? input.hrv_ms : existing?.hrv_ms ?? null,
    spo2_pct: input.spo2_pct !== undefined ? input.spo2_pct : existing?.spo2_pct ?? null,
    breathing_rate: input.breathing_rate !== undefined ? input.breathing_rate : existing?.breathing_rate ?? null,
    steps: input.steps !== undefined ? input.steps : existing?.steps ?? null,
    water_ml: nextWater,
    calories: input.calories !== undefined ? input.calories : existing?.calories ?? null,
    protein_g: input.protein_g !== undefined ? input.protein_g : existing?.protein_g ?? null,
    cardio_load: input.cardio_load !== undefined ? input.cardio_load : existing?.cardio_load ?? null,
    energy_score: input.energy_score !== undefined ? input.energy_score : existing?.energy_score ?? null,
    notes: input.notes !== undefined ? input.notes : existing?.notes ?? "",
    updated_at: now,
  };

  db.prepare(
    `INSERT INTO daily_health_logs (
       id, date, weight_kg, resting_hr, hrv_ms, spo2_pct, breathing_rate,
       steps, water_ml, calories, protein_g, cardio_load, energy_score, notes, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET
       weight_kg = excluded.weight_kg,
       resting_hr = excluded.resting_hr,
       hrv_ms = excluded.hrv_ms,
       spo2_pct = excluded.spo2_pct,
       breathing_rate = excluded.breathing_rate,
       steps = excluded.steps,
       water_ml = excluded.water_ml,
       calories = excluded.calories,
       protein_g = excluded.protein_g,
       cardio_load = excluded.cardio_load,
       energy_score = excluded.energy_score,
       notes = excluded.notes,
       updated_at = excluded.updated_at`
  ).run(
    merged.id,
    merged.date,
    merged.weight_kg,
    merged.resting_hr,
    merged.hrv_ms,
    merged.spo2_pct,
    merged.breathing_rate,
    merged.steps,
    merged.water_ml,
    merged.calories,
    merged.protein_g,
    merged.cardio_load,
    merged.energy_score,
    merged.notes,
    merged.updated_at
  );

  return db.prepare("SELECT * FROM daily_health_logs WHERE date = ?").get(input.date) as unknown as DailyHealthLog;
}

export function getDashboardSummary(): DashboardSummary {
  const db = getDb();
  const ctx = buildCoachContext(db);
  const recentWorkouts = listWorkouts(5);
  return {
    todayDate: todayIsoDate(),
    settings: ctx.settings,
    readiness: ctx.readiness,
    todayHealth: ctx.todayHealth,
    latestSleep: ctx.latestSleep,
    weeklyWorkouts: ctx.weeklyWorkoutCount,
    recentWorkouts,
    proactiveInsights: generateProactiveInsights(ctx),
  };
}

export function listCoachMessages(): CoachMessage[] {
  const db = getDb();
  return db.prepare("SELECT * FROM coach_messages ORDER BY created_at ASC").all() as unknown as CoachMessage[];
}

export async function addCoachInteraction(prompt: string): Promise<{
  userMessage: CoachMessage;
  assistantMessage: CoachMessage;
}> {
  const db = getDb();
  const userMsg: CoachMessage = {
    id: crypto.randomUUID(),
    role: "user",
    content: prompt.trim(),
    mode: "local",
    created_at: new Date().toISOString(),
  };

  db.prepare("INSERT INTO coach_messages (id, role, content, mode, created_at) VALUES (?, ?, ?, ?, ?)").run(
    userMsg.id,
    userMsg.role,
    userMsg.content,
    userMsg.mode,
    userMsg.created_at
  );

  const reply = await replyAsCoach(db, userMsg.content);
  const assistantMsg: CoachMessage = {
    id: crypto.randomUUID(),
    role: "assistant",
    content: reply.content,
    mode: reply.mode,
    created_at: new Date().toISOString(),
  };

  db.prepare("INSERT INTO coach_messages (id, role, content, mode, created_at) VALUES (?, ?, ?, ?, ?)").run(
    assistantMsg.id,
    assistantMsg.role,
    assistantMsg.content,
    assistantMsg.mode,
    assistantMsg.created_at
  );

  return { userMessage: userMsg, assistantMessage: assistantMsg };
}
