import crypto from "node:crypto";
import type { PoolClient } from "pg";
import { ensurePgSchemaAndSeed, getPgPool, withPgTransaction } from "./pg";
import { addDaysIso } from "./habitMath";
import { generateProactiveInsights, replyWithContext, type CoachContext } from "./coach";
import {
  computeEpley1RM,
  computeReadinessScore,
  computeSetVolumeKg,
  computeSleepDurationMinutes,
  computeSleepScore,
  isValidIsoDate,
  kgToLbs,
  metersToDisplayDistance,
  todayIsoDate,
  toLocalIsoDate,
} from "./units";
import type {
  BackupPayload,
  CoachMessage,
  DailyHealthLog,
  DashboardSummary,
  DistanceUnit,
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
  WeightUnit,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from "./types";
import type { CreateWorkoutInput, RoutineExerciseInput } from "./repositories";

interface PgCreateRoutineInput {
  name: string;
  folder_id?: string | null;
  notes?: string;
  exercises: RoutineExerciseInput[];
}

function assertOptionalRange(val: unknown, field: string, min: number, max: number): number | null | undefined {
  if (val === undefined || val === null) return val;
  if (typeof val !== "number" || !Number.isFinite(val) || val < min || val > max) {
    throw new Error(`${field} must be between ${min} and ${max}.`);
  }
  return val;
}

function assertPositive(val: unknown, field: string): number {
  if (typeof val !== "number" || !Number.isFinite(val) || val <= 0) {
    throw new Error(`${field} must be a positive finite number.`);
  }
  return val;
}

async function resolveProfileId(requestedId: string): Promise<string> {
  await ensurePgSchemaAndSeed();
  const pool = getPgPool();
  const r = await pool.query("SELECT id FROM profiles WHERE id = $1", [requestedId]);
  if (r.rows[0]) return r.rows[0].id as string;
  const fallback = await pool.query("SELECT id FROM profiles ORDER BY created_at ASC LIMIT 1");
  return (fallback.rows[0]?.id as string) ?? "profile-karthi";
}

export async function getSettingsPg(profileId: string): Promise<UserSettings> {
  const pid = await resolveProfileId(profileId);
  const res = await getPgPool().query("SELECT * FROM user_settings WHERE profile_id = $1", [pid]);
  const r = res.rows[0];
  return {
    id: 1,
    weight_unit: r.weight_unit,
    distance_unit: r.distance_unit,
    daily_step_goal: r.daily_step_goal,
    daily_water_ml_goal: r.daily_water_ml_goal,
    sleep_hours_goal: r.sleep_hours_goal,
    weekly_workout_goal: r.weekly_workout_goal,
    daily_calorie_goal: r.daily_calorie_goal,
    daily_protein_goal: r.daily_protein_goal,
    updated_at: r.updated_at,
  };
}

export async function updateSettingsPg(profileId: string, patch: Partial<UserSettings>): Promise<UserSettings> {
  const pid = await resolveProfileId(profileId);
  const cur = await getSettingsPg(pid);
  if (patch.weight_unit !== undefined && patch.weight_unit !== "kg" && patch.weight_unit !== "lbs") {
    throw new Error("weight_unit must be 'kg' or 'lbs'.");
  }
  if (patch.distance_unit !== undefined && patch.distance_unit !== "km" && patch.distance_unit !== "mi") {
    throw new Error("distance_unit must be 'km' or 'mi'.");
  }

  const next: UserSettings = {
    ...cur,
    weight_unit: patch.weight_unit ?? cur.weight_unit,
    distance_unit: patch.distance_unit ?? cur.distance_unit,
    daily_step_goal:
      patch.daily_step_goal !== undefined
        ? Math.round(assertPositive(patch.daily_step_goal, "daily_step_goal"))
        : cur.daily_step_goal,
    daily_water_ml_goal:
      patch.daily_water_ml_goal !== undefined
        ? Math.round(assertPositive(patch.daily_water_ml_goal, "daily_water_ml_goal"))
        : cur.daily_water_ml_goal,
    sleep_hours_goal:
      patch.sleep_hours_goal !== undefined
        ? Math.round(assertPositive(patch.sleep_hours_goal, "sleep_hours_goal") * 10) / 10
        : cur.sleep_hours_goal,
    weekly_workout_goal:
      patch.weekly_workout_goal !== undefined
        ? Math.round(assertPositive(patch.weekly_workout_goal, "weekly_workout_goal"))
        : cur.weekly_workout_goal,
    daily_calorie_goal:
      patch.daily_calorie_goal !== undefined
        ? Math.round(assertPositive(patch.daily_calorie_goal, "daily_calorie_goal"))
        : cur.daily_calorie_goal,
    daily_protein_goal:
      patch.daily_protein_goal !== undefined
        ? Math.round(assertPositive(patch.daily_protein_goal, "daily_protein_goal"))
        : cur.daily_protein_goal,
    updated_at: new Date().toISOString(),
  };

  await getPgPool().query(
    `UPDATE user_settings SET
       weight_unit = $1, distance_unit = $2, daily_step_goal = $3, daily_water_ml_goal = $4,
       sleep_hours_goal = $5, weekly_workout_goal = $6, daily_calorie_goal = $7, daily_protein_goal = $8, updated_at = $9
     WHERE profile_id = $10`,
    [
      next.weight_unit,
      next.distance_unit,
      next.daily_step_goal,
      next.daily_water_ml_goal,
      next.sleep_hours_goal,
      next.weekly_workout_goal,
      next.daily_calorie_goal,
      next.daily_protein_goal,
      next.updated_at,
      pid,
    ]
  );
  return next;
}

export async function listExercisesPg(
  profileId: string,
  filters?: { search?: string; muscle_group?: string; equipment?: string; includeArchived?: boolean }
): Promise<ExerciseTemplate[]> {
  const pid = await resolveProfileId(profileId);
  const clauses: string[] = ["(profile_id IS NULL OR profile_id = $1)"];
  const params: unknown[] = [pid];

  if (!filters?.includeArchived) clauses.push("is_archived = 0");
  if (filters?.search?.trim()) {
    params.push(`%${filters.search.trim().toLowerCase()}%`);
    clauses.push(`LOWER(name) LIKE $${params.length}`);
  }
  if (filters?.muscle_group?.trim() && filters.muscle_group !== "All") {
    params.push(filters.muscle_group.trim());
    clauses.push(`muscle_group = $${params.length}`);
  }
  if (filters?.equipment?.trim() && filters.equipment !== "All") {
    params.push(filters.equipment.trim());
    clauses.push(`equipment = $${params.length}`);
  }

  const res = await getPgPool().query(
    `SELECT * FROM exercise_templates WHERE ${clauses.join(" AND ")} ORDER BY is_custom DESC, muscle_group ASC, name ASC`,
    params
  );
  return res.rows as ExerciseTemplate[];
}

export async function createExercisePg(
  profileId: string,
  input: {
    name: string;
    muscle_group: MuscleGroup;
    equipment: Equipment;
    exercise_type: ExerciseType;
    instructions?: string;
    notes?: string;
  }
): Promise<ExerciseTemplate> {
  const pid = await resolveProfileId(profileId);
  const id = `ex-custom-${crypto.randomUUID()}`;
  const res = await getPgPool().query(
    `INSERT INTO exercise_templates (
       id, profile_id, name, muscle_group, equipment, exercise_type, instructions, notes, is_custom, is_archived, created_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1, 0, $9) RETURNING *`,
    [
      id,
      pid,
      input.name.trim(),
      input.muscle_group,
      input.equipment,
      input.exercise_type,
      input.instructions?.trim() ?? "",
      input.notes?.trim() ?? "",
      new Date().toISOString(),
    ]
  );
  return res.rows[0] as ExerciseTemplate;
}

export async function getExerciseDetailPg(profileId: string, id: string) {
  const pid = await resolveProfileId(profileId);
  const pool = getPgPool();
  const exRes = await pool.query("SELECT * FROM exercise_templates WHERE id = $1", [id]);
  const exercise = exRes.rows[0] as ExerciseTemplate | undefined;
  if (!exercise) return null;

  const setsRes = await pool.query(
    `SELECT ws.*, w.id AS workout_id, w.title AS workout_title, w.started_at
     FROM workout_sets ws
     JOIN workout_exercises we ON we.id = ws.workout_exercise_id
     JOIN workouts w ON w.id = we.workout_id
     WHERE we.exercise_id = $1 AND w.profile_id = $2
     ORDER BY w.started_at DESC, ws.set_order ASC`,
    [id, pid]
  );

  let bestWeightKg: number | null = null;
  let bestE1rmKg: number | null = null;
  let bestReps: number | null = null;
  let bestDurationSeconds: number | null = null;
  let bestDistanceMeters: number | null = null;
  let totalVolumeKg = 0;

  const historyMap = new Map<
    string,
    { workout_id: string; workout_title: string; started_at: string; sets: WorkoutSet[] }
  >();

  for (const row of setsRes.rows as Array<WorkoutSet & { workout_id: string; workout_title: string; started_at: string }>) {
    if (row.is_completed && row.set_type !== "warmup") {
      if (row.weight_kg !== null && (bestWeightKg === null || row.weight_kg > bestWeightKg)) {
        bestWeightKg = row.weight_kg;
      }
      if (row.reps !== null && (bestReps === null || row.reps > bestReps)) {
        bestReps = row.reps;
      }
      if (row.weight_kg !== null && row.reps !== null && row.weight_kg > 0 && row.reps > 0) {
        const e1 = computeEpley1RM(row.weight_kg, row.reps);
        if (bestE1rmKg === null || e1 > bestE1rmKg) bestE1rmKg = e1;
        totalVolumeKg += computeSetVolumeKg(exercise.exercise_type, row);
      }
      if (row.duration_seconds !== null && (bestDurationSeconds === null || row.duration_seconds > bestDurationSeconds)) {
        bestDurationSeconds = row.duration_seconds;
      }
      if (row.distance_meters !== null && (bestDistanceMeters === null || row.distance_meters > bestDistanceMeters)) {
        bestDistanceMeters = row.distance_meters;
      }
    }

    const entry = historyMap.get(row.workout_id) ?? {
      workout_id: row.workout_id,
      workout_title: row.workout_title,
      started_at: row.started_at,
      sets: [],
    };
    entry.sets.push(row);
    historyMap.set(row.workout_id, entry);
  }

  const history = Array.from(historyMap.values());
  const previousSets = history[0]?.sets ?? [];

  return {
    exercise,
    stats: {
      bestWeightKg,
      bestE1rmKg,
      bestReps,
      bestDurationSeconds,
      bestDistanceMeters,
      totalVolumeKg: Math.round(totalVolumeKg),
      history,
    },
    previousSets,
  };
}

export async function updateExercisePg(
  id: string,
  patch: Partial<Pick<ExerciseTemplate, "name" | "muscle_group" | "equipment" | "instructions" | "notes" | "is_archived">>
): Promise<ExerciseTemplate | null> {
  await ensurePgSchemaAndSeed();
  const pool = getPgPool();
  const curRes = await pool.query("SELECT * FROM exercise_templates WHERE id = $1", [id]);
  const cur = curRes.rows[0] as ExerciseTemplate | undefined;
  if (!cur) return null;

  const updated = await pool.query(
    `UPDATE exercise_templates
     SET name = $1, muscle_group = $2, equipment = $3, instructions = $4, notes = $5, is_archived = $6
     WHERE id = $7 RETURNING *`,
    [
      patch.name?.trim() || cur.name,
      patch.muscle_group ?? cur.muscle_group,
      patch.equipment ?? cur.equipment,
      patch.instructions ?? cur.instructions,
      patch.notes ?? cur.notes,
      typeof patch.is_archived === "number" ? patch.is_archived : cur.is_archived,
      id,
    ]
  );
  return updated.rows[0] as ExerciseTemplate;
}

export async function deleteOrArchiveExercisePg(id: string): Promise<{ deleted: boolean; archived: boolean } | null> {
  await ensurePgSchemaAndSeed();
  const pool = getPgPool();
  const curRes = await pool.query("SELECT * FROM exercise_templates WHERE id = $1", [id]);
  const cur = curRes.rows[0] as ExerciseTemplate | undefined;
  if (!cur) return null;

  const weCount = (await pool.query("SELECT COUNT(*)::int AS c FROM workout_exercises WHERE exercise_id = $1", [id])).rows[0].c;
  const reCount = (await pool.query("SELECT COUNT(*)::int AS c FROM routine_exercises WHERE exercise_id = $1", [id])).rows[0].c;

  if (weCount > 0 || reCount > 0 || cur.is_custom === 0) {
    await pool.query("UPDATE exercise_templates SET is_archived = 1 WHERE id = $1", [id]);
    return { deleted: false, archived: true };
  }
  await pool.query("DELETE FROM exercise_templates WHERE id = $1", [id]);
  return { deleted: true, archived: false };
}

export async function listFoldersAndRoutinesPg(profileId: string): Promise<{ folders: RoutineFolder[]; routines: Routine[] }> {
  const pid = await resolveProfileId(profileId);
  const pool = getPgPool();
  const [foldersRes, routinesRes, exRes] = await Promise.all([
    pool.query("SELECT * FROM routine_folders WHERE profile_id = $1 ORDER BY sort_order ASC, created_at ASC", [pid]),
    pool.query("SELECT * FROM routines WHERE profile_id = $1 ORDER BY sort_order ASC, created_at ASC", [pid]),
    pool.query(
      `SELECT re.*, et.name AS exercise_name, et.muscle_group, et.equipment, et.exercise_type
       FROM routine_exercises re
       JOIN routines r ON r.id = re.routine_id
       JOIN exercise_templates et ON et.id = re.exercise_id
       WHERE r.profile_id = $1
       ORDER BY re.sort_order ASC`,
      [pid]
    ),
  ]);

  const byRoutine = new Map<string, RoutineExercise[]>();
  for (const ex of exRes.rows as RoutineExercise[]) {
    const arr = byRoutine.get(ex.routine_id) ?? [];
    arr.push(ex);
    byRoutine.set(ex.routine_id, arr);
  }
  const routines = (routinesRes.rows as Routine[]).map((r) => ({ ...r, exercises: byRoutine.get(r.id) ?? [] }));
  return { folders: foldersRes.rows as RoutineFolder[], routines };
}

export async function createRoutineFolderPg(profileId: string, name: string): Promise<RoutineFolder> {
  const pid = await resolveProfileId(profileId);
  const pool = getPgPool();
  const maxOrder = (await pool.query("SELECT COALESCE(MAX(sort_order), -1)::int AS m FROM routine_folders WHERE profile_id = $1", [pid])).rows[0].m;
  const res = await pool.query(
    `INSERT INTO routine_folders (id, profile_id, name, sort_order, created_at)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [`folder-${crypto.randomUUID()}`, pid, name.trim(), maxOrder + 1, new Date().toISOString()]
  );
  return res.rows[0] as RoutineFolder;
}

export async function getRoutineByIdPg(profileId: string, id: string): Promise<Routine | null> {
  const pid = await resolveProfileId(profileId);
  const pool = getPgPool();
  const rRes = await pool.query("SELECT * FROM routines WHERE id = $1 AND profile_id = $2", [id, pid]);
  const r = rRes.rows[0] as Routine | undefined;
  if (!r) return null;
  const exRes = await pool.query(
    `SELECT re.*, et.name AS exercise_name, et.muscle_group, et.equipment, et.exercise_type
     FROM routine_exercises re
     JOIN exercise_templates et ON et.id = re.exercise_id
     WHERE re.routine_id = $1 ORDER BY re.sort_order ASC`,
    [id]
  );
  return { ...r, exercises: exRes.rows as RoutineExercise[] };
}

export async function createRoutinePg(profileId: string, input: PgCreateRoutineInput): Promise<Routine> {
  const pid = await resolveProfileId(profileId);
  const routineId = `routine-${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  await withPgTransaction(async (client) => {
    const maxOrder = (await client.query("SELECT COALESCE(MAX(sort_order), -1)::int AS m FROM routines WHERE profile_id = $1", [pid])).rows[0].m;
    await client.query(
      `INSERT INTO routines (id, profile_id, folder_id, name, notes, sort_order, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $7)`,
      [routineId, pid, input.folder_id ?? null, input.name.trim(), input.notes?.trim() ?? "", maxOrder + 1, now]
    );
    for (let i = 0; i < input.exercises.length; i++) {
      const ex = input.exercises[i];
      await client.query(
        `INSERT INTO routine_exercises (id, routine_id, exercise_id, sort_order, rest_seconds, target_sets, target_reps, target_weight_kg, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          crypto.randomUUID(),
          routineId,
          ex.exercise_id,
          i,
          ex.rest_seconds ?? 90,
          ex.target_sets ?? 3,
          ex.target_reps ?? null,
          ex.target_weight_kg ?? null,
          ex.notes?.trim() ?? "",
        ]
      );
    }
  });

  return (await getRoutineByIdPg(pid, routineId))!;
}

export async function updateRoutinePg(
  profileId: string,
  id: string,
  input: Partial<PgCreateRoutineInput>
): Promise<Routine | null> {
  const pid = await resolveProfileId(profileId);
  const existing = await getRoutineByIdPg(pid, id);
  if (!existing) return null;

  await withPgTransaction(async (client) => {
    await client.query(
      `UPDATE routines SET name = $1, folder_id = $2, notes = $3, updated_at = $4 WHERE id = $5 AND profile_id = $6`,
      [
        input.name?.trim() || existing.name,
        input.folder_id !== undefined ? input.folder_id : existing.folder_id,
        input.notes !== undefined ? input.notes.trim() : existing.notes,
        new Date().toISOString(),
        id,
        pid,
      ]
    );
    if (Array.isArray(input.exercises)) {
      await client.query("DELETE FROM routine_exercises WHERE routine_id = $1", [id]);
      for (let i = 0; i < input.exercises.length; i++) {
        const ex = input.exercises[i];
        await client.query(
          `INSERT INTO routine_exercises (id, routine_id, exercise_id, sort_order, rest_seconds, target_sets, target_reps, target_weight_kg, notes)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            crypto.randomUUID(),
            id,
            ex.exercise_id,
            i,
            ex.rest_seconds ?? 90,
            ex.target_sets ?? 3,
            ex.target_reps ?? null,
            ex.target_weight_kg ?? null,
            ex.notes?.trim() ?? "",
          ]
        );
      }
    }
  });

  return getRoutineByIdPg(pid, id);
}

export async function duplicateRoutinePg(profileId: string, id: string): Promise<Routine | null> {
  const pid = await resolveProfileId(profileId);
  const existing = await getRoutineByIdPg(pid, id);
  if (!existing) return null;
  return createRoutinePg(pid, {
    name: `${existing.name} (Copy)`,
    folder_id: existing.folder_id,
    notes: existing.notes,
    exercises: (existing.exercises ?? []).map((e) => ({
      exercise_id: e.exercise_id,
      rest_seconds: e.rest_seconds,
      target_sets: e.target_sets,
      target_reps: e.target_reps,
      target_weight_kg: e.target_weight_kg,
      notes: e.notes,
    })),
  });
}

export async function deleteRoutinePg(profileId: string, id: string): Promise<boolean> {
  const pid = await resolveProfileId(profileId);
  const res = await getPgPool().query("DELETE FROM routines WHERE id = $1 AND profile_id = $2", [id, pid]);
  return (res.rowCount ?? 0) > 0;
}

async function recomputeExercisePrsPg(client: PoolClient, profileId: string, exerciseIds: string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(exerciseIds.filter(Boolean)));
  for (const exerciseId of uniqueIds) {
    await client.query(
      `UPDATE workout_sets SET is_pr = 0
       WHERE workout_exercise_id IN (
         SELECT we.id FROM workout_exercises we
         JOIN workouts w ON w.id = we.workout_id
         WHERE we.exercise_id = $1 AND w.profile_id = $2
       )`,
      [exerciseId, profileId]
    );

    const rowsRes = await client.query(
      `SELECT ws.id AS set_id, et.exercise_type, ws.weight_kg, ws.reps, ws.duration_seconds, ws.distance_meters
       FROM workout_sets ws
       JOIN workout_exercises we ON we.id = ws.workout_exercise_id
       JOIN workouts w ON w.id = we.workout_id
       JOIN exercise_templates et ON et.id = we.exercise_id
       WHERE we.exercise_id = $1 AND w.profile_id = $2 AND ws.is_completed = 1 AND ws.set_type != 'warmup'
       ORDER BY w.started_at ASC, ws.set_order ASC`,
      [exerciseId, profileId]
    );

    let bestSetId: string | null = null;
    let bestScore = -Infinity;
    for (const r of rowsRes.rows as Array<{
      set_id: string;
      exercise_type: ExerciseType;
      weight_kg: number | null;
      reps: number | null;
      duration_seconds: number | null;
      distance_meters: number | null;
    }>) {
      let score = -Infinity;
      if (r.exercise_type === "weight_reps" && (r.weight_kg ?? 0) > 0 && (r.reps ?? 0) > 0) {
        score = computeEpley1RM(r.weight_kg!, r.reps!) * 10000 + r.weight_kg! * 100 + r.reps!;
      } else if (r.exercise_type === "bodyweight_reps" && (r.reps ?? 0) > 0) {
        score = (70 + Math.max(0, r.weight_kg ?? 0)) * r.reps!;
      } else if (r.exercise_type === "duration" && (r.duration_seconds ?? 0) > 0) {
        score = r.duration_seconds!;
      } else if (r.exercise_type === "distance_duration" && (r.distance_meters ?? 0) > 0) {
        score = r.distance_meters! * 1_000_000_000 - Math.min(r.duration_seconds ?? 999_999, 999_999);
      }
      if (score > bestScore) {
        bestScore = score;
        bestSetId = r.set_id;
      }
    }

    if (bestSetId) {
      await client.query("UPDATE workout_sets SET is_pr = 1 WHERE id = $1", [bestSetId]);
    }
  }
}

export async function listWorkoutsPg(profileId: string, limit = 50): Promise<Workout[]> {
  const pid = await resolveProfileId(profileId);
  const res = await getPgPool().query(
    `SELECT w.*,
       (SELECT COUNT(*)::int FROM workout_exercises we WHERE we.workout_id = w.id) AS exercise_count,
       (SELECT COUNT(*)::int FROM workout_sets ws JOIN workout_exercises we ON we.id = ws.workout_exercise_id WHERE we.workout_id = w.id AND ws.is_completed = 1) AS set_count,
       (SELECT COUNT(*)::int FROM workout_sets ws JOIN workout_exercises we ON we.id = ws.workout_exercise_id WHERE we.workout_id = w.id AND ws.is_pr = 1) AS pr_count
     FROM workouts w WHERE w.profile_id = $1 ORDER BY w.started_at DESC LIMIT $2`,
    [pid, limit]
  );
  return res.rows as Workout[];
}

export async function getWorkoutByIdPg(profileId: string, id: string): Promise<Workout | null> {
  const pid = await resolveProfileId(profileId);
  const pool = getPgPool();
  const wRes = await pool.query("SELECT * FROM workouts WHERE id = $1 AND profile_id = $2", [id, pid]);
  const workout = wRes.rows[0] as Workout | undefined;
  if (!workout) return null;

  const exRes = await pool.query(
    `SELECT we.*, et.name AS exercise_name, et.muscle_group, et.equipment, et.exercise_type
     FROM workout_exercises we
     JOIN exercise_templates et ON et.id = we.exercise_id
     WHERE we.workout_id = $1 ORDER BY we.sort_order ASC`,
    [id]
  );
  const exercises = exRes.rows as WorkoutExercise[];
  for (const ex of exercises) {
    const setsRes = await pool.query("SELECT * FROM workout_sets WHERE workout_exercise_id = $1 ORDER BY set_order ASC", [
      ex.id,
    ]);
    ex.sets = setsRes.rows as WorkoutSet[];
  }
  return { ...workout, exercises };
}

export async function createWorkoutPg(profileId: string, input: CreateWorkoutInput): Promise<Workout> {
  const pid = await resolveProfileId(profileId);
  const workoutId = crypto.randomUUID();
  const now = new Date().toISOString();
  const startedAt = input.started_at || now;
  const endedAt = input.ended_at || now;
  const durationSeconds = Math.max(
    0,
    Math.round((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 1000) || 0
  );

  let totalVolume = 0;
  for (const ex of input.exercises) {
    for (const s of ex.sets) {
      if (s.is_completed !== false && s.set_type !== "warmup") {
        totalVolume += computeSetVolumeKg("weight_reps", {
          set_type: s.set_type ?? "normal",
          weight_kg: s.weight_kg ?? null,
          reps: s.reps ?? null,
          is_completed: true,
        });
      }
    }
  }

  await withPgTransaction(async (client) => {
    await client.query(
      `INSERT INTO workouts (id, profile_id, routine_id, title, notes, started_at, ended_at, duration_seconds, total_volume_kg, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        workoutId,
        pid,
        input.routine_id ?? null,
        input.title.trim() || "Workout",
        input.notes?.trim() ?? "",
        startedAt,
        endedAt,
        durationSeconds,
        Math.round(totalVolume),
        now,
      ]
    );

    const touchedIds: string[] = [];
    for (let i = 0; i < input.exercises.length; i++) {
      const ex = input.exercises[i];
      const weId = crypto.randomUUID();
      touchedIds.push(ex.exercise_id);
      await client.query(
        `INSERT INTO workout_exercises (id, workout_id, exercise_id, sort_order, notes) VALUES ($1, $2, $3, $4, $5)`,
        [weId, workoutId, ex.exercise_id, i, ex.notes?.trim() ?? ""]
      );

      for (let si = 0; si < ex.sets.length; si++) {
        const s = ex.sets[si];
        await client.query(
          `INSERT INTO workout_sets (
             id, workout_exercise_id, set_order, set_type, weight_kg, reps, duration_seconds, distance_meters, rpe, is_completed, is_pr
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 0)`,
          [
            crypto.randomUUID(),
            weId,
            si + 1,
            s.set_type ?? "normal",
            s.weight_kg ?? null,
            s.reps ?? null,
            s.duration_seconds ?? null,
            s.distance_meters ?? null,
            s.rpe ?? null,
            s.is_completed === false ? 0 : 1,
          ]
        );
      }
    }

    await recomputeExercisePrsPg(client, pid, touchedIds);
  });

  return (await getWorkoutByIdPg(pid, workoutId))!;
}

export async function deleteWorkoutPg(profileId: string, id: string): Promise<boolean> {
  const pid = await resolveProfileId(profileId);
  let deleted = false;
  await withPgTransaction(async (client) => {
    const exRes = await client.query(
      "SELECT DISTINCT exercise_id FROM workout_exercises we JOIN workouts w ON w.id = we.workout_id WHERE w.id = $1 AND w.profile_id = $2",
      [id, pid]
    );
    const ids = exRes.rows.map((r: { exercise_id: string }) => r.exercise_id);
    const res = await client.query("DELETE FROM workouts WHERE id = $1 AND profile_id = $2", [id, pid]);
    if ((res.rowCount ?? 0) === 0) return;
    deleted = true;
    await recomputeExercisePrsPg(client, pid, ids);
  });
  return deleted;
}

export async function listSleepLogsPg(profileId: string, days = 30): Promise<SleepLog[]> {
  const pid = await resolveProfileId(profileId);
  const res = await getPgPool().query(
    "SELECT * FROM sleep_logs WHERE profile_id = $1 ORDER BY date DESC, created_at DESC LIMIT $2",
    [pid, days]
  );
  return res.rows as SleepLog[];
}

export async function createSleepLogPg(
  profileId: string,
  input: {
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
  }
): Promise<SleepLog> {
  if (!isValidIsoDate(input.date)) throw new Error("Valid YYYY-MM-DD calendar date is required.");
  const rem = assertOptionalRange(input.rem_minutes, "rem_minutes", 0, 1440) ?? null;
  const deep = assertOptionalRange(input.deep_minutes, "deep_minutes", 0, 1440) ?? null;
  const light = assertOptionalRange(input.light_minutes, "light_minutes", 0, 1440) ?? null;
  const awake = assertOptionalRange(input.awake_minutes, "awake_minutes", 0, 1440) ?? null;
  if (input.duration_minutes !== undefined) assertOptionalRange(input.duration_minutes, "duration_minutes", 1, 1440);
  if (input.score !== undefined) assertOptionalRange(input.score, "score", 0, 100);

  const pid = await resolveProfileId(profileId);
  const settings = await getSettingsPg(pid);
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
          remMinutes: rem,
          deepMinutes: deep,
          awakeMinutes: awake,
        });

  const res = await getPgPool().query(
    `INSERT INTO sleep_logs (
       id, profile_id, date, bedtime, wake_time, duration_minutes, rem_minutes, deep_minutes, light_minutes, awake_minutes, score, notes, created_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
    [
      crypto.randomUUID(),
      pid,
      input.date,
      input.bedtime,
      input.wake_time,
      duration_minutes,
      rem,
      deep,
      light,
      awake,
      score,
      input.notes?.trim() ?? "",
      new Date().toISOString(),
    ]
  );
  return res.rows[0] as SleepLog;
}

export async function deleteSleepLogPg(profileId: string, id: string): Promise<boolean> {
  const pid = await resolveProfileId(profileId);
  const res = await getPgPool().query("DELETE FROM sleep_logs WHERE id = $1 AND profile_id = $2", [id, pid]);
  return (res.rowCount ?? 0) > 0;
}

export async function listHealthLogsPg(profileId: string, days = 30): Promise<DailyHealthLog[]> {
  const pid = await resolveProfileId(profileId);
  const cutoff = addDaysIso(todayIsoDate(), -Math.max(1, days));
  const res = await getPgPool().query(
    "SELECT * FROM daily_health_logs WHERE profile_id = $1 AND date >= $2 ORDER BY date DESC",
    [pid, cutoff]
  );
  return res.rows as DailyHealthLog[];
}

export async function upsertHealthLogPg(
  profileId: string,
  input: Partial<Omit<DailyHealthLog, "id" | "updated_at">> & { date: string; add_water_ml?: number }
): Promise<DailyHealthLog> {
  if (!isValidIsoDate(input.date)) throw new Error("Valid YYYY-MM-DD calendar date is required.");
  const weightKg = assertOptionalRange(input.weight_kg, "weight_kg", 10, 500);
  const restingHr = assertOptionalRange(input.resting_hr, "resting_hr", 20, 240);
  const hrvMs = assertOptionalRange(input.hrv_ms, "hrv_ms", 1, 500);
  const spo2Pct = assertOptionalRange(input.spo2_pct, "spo2_pct", 50, 100);
  const breathingRate = assertOptionalRange(input.breathing_rate, "breathing_rate", 4, 60);
  const steps = assertOptionalRange(input.steps, "steps", 0, 200000);
  const waterMl = assertOptionalRange(input.water_ml, "water_ml", 0, 20000);
  const addWaterMl = assertOptionalRange(input.add_water_ml, "add_water_ml", -20000, 20000);
  const calories = assertOptionalRange(input.calories, "calories", 0, 20000);
  const proteinG = assertOptionalRange(input.protein_g, "protein_g", 0, 1000);
  const cardioLoad = assertOptionalRange(input.cardio_load, "cardio_load", 1, 10);
  const energyScore = assertOptionalRange(input.energy_score, "energy_score", 1, 10);

  const pid = await resolveProfileId(profileId);
  const pool = getPgPool();
  const existingRes = await pool.query("SELECT * FROM daily_health_logs WHERE profile_id = $1 AND date = $2", [
    pid,
    input.date,
  ]);
  const existing = existingRes.rows[0] as DailyHealthLog | undefined;

  const nextWater =
    typeof addWaterMl === "number"
      ? Math.max(0, Math.round((existing?.water_ml ?? 0) + addWaterMl))
      : waterMl !== undefined
        ? waterMl !== null
          ? Math.round(waterMl)
          : null
        : existing?.water_ml ?? null;

  const res = await pool.query(
    `INSERT INTO daily_health_logs (
       id, profile_id, date, weight_kg, resting_hr, hrv_ms, spo2_pct, breathing_rate,
       steps, water_ml, calories, protein_g, cardio_load, energy_score, notes, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
     ON CONFLICT (profile_id, date) DO UPDATE SET
       weight_kg = EXCLUDED.weight_kg,
       resting_hr = EXCLUDED.resting_hr,
       hrv_ms = EXCLUDED.hrv_ms,
       spo2_pct = EXCLUDED.spo2_pct,
       breathing_rate = EXCLUDED.breathing_rate,
       steps = EXCLUDED.steps,
       water_ml = EXCLUDED.water_ml,
       calories = EXCLUDED.calories,
       protein_g = EXCLUDED.protein_g,
       cardio_load = EXCLUDED.cardio_load,
       energy_score = EXCLUDED.energy_score,
       notes = EXCLUDED.notes,
       updated_at = EXCLUDED.updated_at
     RETURNING *`,
    [
      existing?.id ?? crypto.randomUUID(),
      pid,
      input.date,
      weightKg !== undefined ? weightKg : existing?.weight_kg ?? null,
      restingHr !== undefined ? (restingHr !== null ? Math.round(restingHr) : null) : existing?.resting_hr ?? null,
      hrvMs !== undefined ? hrvMs : existing?.hrv_ms ?? null,
      spo2Pct !== undefined ? spo2Pct : existing?.spo2_pct ?? null,
      breathingRate !== undefined ? breathingRate : existing?.breathing_rate ?? null,
      steps !== undefined ? (steps !== null ? Math.round(steps) : null) : existing?.steps ?? null,
      nextWater,
      calories !== undefined ? (calories !== null ? Math.round(calories) : null) : existing?.calories ?? null,
      proteinG !== undefined ? (proteinG !== null ? Math.round(proteinG) : null) : existing?.protein_g ?? null,
      cardioLoad !== undefined ? (cardioLoad !== null ? Math.round(cardioLoad) : null) : existing?.cardio_load ?? null,
      energyScore !== undefined ? (energyScore !== null ? Math.round(energyScore) : null) : existing?.energy_score ?? null,
      input.notes !== undefined ? String(input.notes) : existing?.notes ?? "",
      new Date().toISOString(),
    ]
  );
  return res.rows[0] as DailyHealthLog;
}

async function buildCoachContextPg(profileId: string): Promise<CoachContext> {
  const pid = await resolveProfileId(profileId);
  const pool = getPgPool();
  const todayDate = todayIsoDate();
  const cutoff14 = addDaysIso(todayDate, -14);
  const cutoff7 = addDaysIso(todayDate, -7);
  const cutoff3 = addDaysIso(todayDate, -3);

  const [settings, recentWorkouts, recentSleeps, healthLogs, prRows] = await Promise.all([
    getSettingsPg(pid),
    listWorkoutsPg(pid, 30),
    listSleepLogsPg(pid, 14),
    listHealthLogsPg(pid, 14),
    pool.query(
      `SELECT DISTINCT et.name
       FROM workout_sets ws
       JOIN workout_exercises we ON we.id = ws.workout_exercise_id
       JOIN workouts w ON w.id = we.workout_id
       JOIN exercise_templates et ON et.id = we.exercise_id
       WHERE w.profile_id = $1 AND ws.is_pr = 1
       LIMIT 5`,
      [pid]
    ),
  ]);

  const w14 = recentWorkouts.filter((w) => {
    try {
      return toLocalIsoDate(w.started_at) >= cutoff14;
    } catch {
      return false;
    }
  });
  const weeklyWorkoutCount = w14.filter((w) => toLocalIsoDate(w.started_at) >= cutoff7).length;
  const recentHardWorkouts3d = w14.filter((w) => toLocalIsoDate(w.started_at) >= cutoff3).length;
  const totalRecentVolumeKg = w14.reduce((a, w) => a + (w.total_volume_kg || 0), 0);

  const sleeps14 = recentSleeps.filter((s) => s.date >= cutoff14);
  const latestSleep = sleeps14[0] ?? null;
  const avgSleepHours =
    sleeps14.length > 0
      ? Math.round((sleeps14.reduce((a, s) => a + s.duration_minutes, 0) / sleeps14.length / 60) * 10) / 10
      : null;
  const sleeps3d = sleeps14.filter((s) => s.date >= cutoff3);
  const avgSleepMinutes3d =
    sleeps3d.length > 0 ? sleeps3d.reduce((a, s) => a + s.duration_minutes, 0) / sleeps3d.length : null;

  const todayHealth = healthLogs.find((h) => h.date === todayDate) ?? null;
  const rhrValues = healthLogs.map((h) => h.resting_hr).filter((v): v is number => v !== null);
  const hrvValues = healthLogs.map((h) => h.hrv_ms).filter((v): v is number => v !== null);
  const stepValues = healthLogs.map((h) => h.steps).filter((v): v is number => v !== null);

  const avgRhr = rhrValues.length ? Math.round((rhrValues.reduce((a, b) => a + b, 0) / rhrValues.length) * 10) / 10 : null;
  const avgHrv = hrvValues.length ? Math.round((hrvValues.reduce((a, b) => a + b, 0) / hrvValues.length) * 10) / 10 : null;
  const avgSteps = stepValues.length ? Math.round(stepValues.reduce((a, b) => a + b, 0) / stepValues.length) : null;

  const readiness = computeReadinessScore({
    latestSleepScore: latestSleep?.score ?? null,
    avgSleepMinutes3d,
    targetSleepHours: settings.sleep_hours_goal,
    latestRhr: todayHealth?.resting_hr ?? null,
    baselineRhr: avgRhr,
    latestHrv: todayHealth?.hrv_ms ?? null,
    baselineHrv: avgHrv,
    recentHardWorkouts3d,
  });

  return {
    todayDate,
    settings,
    readiness,
    recentWorkoutCount: w14.length,
    weeklyWorkoutCount,
    totalRecentVolumeKg: Math.round(totalRecentVolumeKg),
    latestWorkout: w14[0] ?? null,
    recentSleepCount: sleeps14.length,
    avgSleepHours,
    latestSleep,
    todayHealth,
    avgRhr,
    avgHrv,
    avgSteps,
    recentPrExercises: prRows.rows.map((r: { name: string }) => r.name),
  };
}

export async function getDashboardSummaryPg(profileId: string): Promise<DashboardSummary> {
  const pid = await resolveProfileId(profileId);
  const [ctx, recentWorkouts] = await Promise.all([buildCoachContextPg(pid), listWorkoutsPg(pid, 5)]);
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

export async function getCoachPageDataPg(profileId: string) {
  const pid = await resolveProfileId(profileId);
  const [ctx, msgRes] = await Promise.all([
    buildCoachContextPg(pid),
    getPgPool().query("SELECT * FROM coach_messages WHERE profile_id = $1 ORDER BY created_at ASC", [pid]),
  ]);
  return {
    messages: msgRes.rows as CoachMessage[],
    insights: generateProactiveInsights(ctx),
    readiness: ctx.readiness,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  };
}

export async function addCoachInteractionPg(profileId: string, prompt: string) {
  const pid = await resolveProfileId(profileId);
  const pool = getPgPool();
  const userMsg: CoachMessage = {
    id: crypto.randomUUID(),
    role: "user",
    content: prompt.trim(),
    mode: "local",
    created_at: new Date().toISOString(),
  };
  await pool.query(
    "INSERT INTO coach_messages (id, profile_id, role, content, mode, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
    [userMsg.id, pid, userMsg.role, userMsg.content, userMsg.mode, userMsg.created_at]
  );

  const ctx = await buildCoachContextPg(pid);
  const reply = await replyWithContext(ctx, userMsg.content);
  const assistantMsg: CoachMessage = {
    id: crypto.randomUUID(),
    role: "assistant",
    content: reply.content,
    mode: reply.mode,
    created_at: new Date().toISOString(),
  };
  await pool.query(
    "INSERT INTO coach_messages (id, profile_id, role, content, mode, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
    [assistantMsg.id, pid, assistantMsg.role, assistantMsg.content, assistantMsg.mode, assistantMsg.created_at]
  );
  return { userMessage: userMsg, assistantMessage: assistantMsg };
}

export async function exportJsonPg(profileId: string): Promise<BackupPayload> {
  const pid = await resolveProfileId(profileId);
  const pool = getPgPool();
  const [settings, exRes, foldersRes, routinesRes, reRes, workoutsRes, weRes, wsRes, sleepRes, healthRes, coachRes] =
    await Promise.all([
      getSettingsPg(pid),
      pool.query("SELECT * FROM exercise_templates WHERE profile_id IS NULL OR profile_id = $1", [pid]),
      pool.query("SELECT * FROM routine_folders WHERE profile_id = $1", [pid]),
      pool.query("SELECT * FROM routines WHERE profile_id = $1", [pid]),
      pool.query(
        "SELECT re.* FROM routine_exercises re JOIN routines r ON r.id = re.routine_id WHERE r.profile_id = $1",
        [pid]
      ),
      pool.query("SELECT * FROM workouts WHERE profile_id = $1", [pid]),
      pool.query(
        "SELECT we.* FROM workout_exercises we JOIN workouts w ON w.id = we.workout_id WHERE w.profile_id = $1",
        [pid]
      ),
      pool.query(
        "SELECT ws.* FROM workout_sets ws JOIN workout_exercises we ON we.id = ws.workout_exercise_id JOIN workouts w ON w.id = we.workout_id WHERE w.profile_id = $1",
        [pid]
      ),
      pool.query("SELECT * FROM sleep_logs WHERE profile_id = $1", [pid]),
      pool.query("SELECT * FROM daily_health_logs WHERE profile_id = $1", [pid]),
      pool.query("SELECT * FROM coach_messages WHERE profile_id = $1", [pid]),
    ]);

  return {
    schema_version: 1,
    exported_at: new Date().toISOString(),
    app: "PulseLift",
    user_settings: settings,
    exercise_templates: exRes.rows as ExerciseTemplate[],
    routine_folders: foldersRes.rows as RoutineFolder[],
    routines: routinesRes.rows as Omit<Routine, "exercises">[],
    routine_exercises: reRes.rows as RoutineExercise[],
    workouts: workoutsRes.rows as Omit<Workout, "exercises" | "exercise_count" | "set_count" | "pr_count">[],
    workout_exercises: weRes.rows as Omit<
      WorkoutExercise,
      "sets" | "exercise_name" | "muscle_group" | "equipment" | "exercise_type"
    >[],
    workout_sets: wsRes.rows as WorkoutSet[],
    sleep_logs: sleepRes.rows as SleepLog[],
    daily_health_logs: healthRes.rows as DailyHealthLog[],
    coach_messages: coachRes.rows as CoachMessage[],
  };
}

function csvCell(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  let s = String(raw);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function exportWorkoutsCsvPg(
  profileId: string,
  weightUnit: WeightUnit,
  distanceUnit: DistanceUnit
): Promise<string> {
  const pid = await resolveProfileId(profileId);
  const res = await getPgPool().query(
    `SELECT w.id AS workout_id, w.title AS workout_title, w.started_at, w.duration_seconds AS workout_duration_seconds,
            et.name AS exercise_name, et.exercise_type, ws.set_order, ws.set_type, ws.weight_kg, ws.reps,
            ws.duration_seconds AS set_duration_seconds, ws.distance_meters, ws.rpe, ws.is_completed, ws.is_pr, w.notes AS workout_notes
     FROM workouts w
     JOIN workout_exercises we ON we.workout_id = w.id
     JOIN exercise_templates et ON et.id = we.exercise_id
     JOIN workout_sets ws ON ws.workout_exercise_id = we.id
     WHERE w.profile_id = $1
     ORDER BY w.started_at DESC, we.sort_order ASC, ws.set_order ASC`,
    [pid]
  );
  const headers = [
    "workout_id", "workout_title", "started_at", "workout_duration_seconds", "exercise_name",
    "exercise_type", "set_order", "set_type", `weight_${weightUnit}`, "reps", "set_duration_seconds",
    `distance_${distanceUnit}`, "rpe", "is_completed", "is_pr", "workout_notes",
  ];
  const lines = [headers.join(",")];
  for (const r of res.rows as Array<Record<string, unknown>>) {
    const w = typeof r.weight_kg === "number" ? (weightUnit === "lbs" ? kgToLbs(r.weight_kg) : r.weight_kg) : "";
    const d = typeof r.distance_meters === "number" ? metersToDisplayDistance(r.distance_meters, distanceUnit) : "";
    lines.push(
      [
        r.workout_id, r.workout_title, r.started_at, r.workout_duration_seconds, r.exercise_name,
        r.exercise_type, r.set_order, r.set_type, w, r.reps ?? "", r.set_duration_seconds ?? "",
        d, r.rpe ?? "", r.is_completed, r.is_pr, r.workout_notes,
      ].map(csvCell).join(",")
    );
  }
  return lines.join("\n");
}

export async function exportHealthCsvPg(profileId: string, weightUnit: WeightUnit): Promise<string> {
  const pid = await resolveProfileId(profileId);
  const res = await getPgPool().query(
    "SELECT * FROM daily_health_logs WHERE profile_id = $1 ORDER BY date DESC",
    [pid]
  );
  const headers = [
    "date", `weight_${weightUnit}`, "resting_hr", "hrv_ms", "spo2_pct", "breathing_rate",
    "steps", "water_ml", "calories", "protein_g", "cardio_load", "energy_score", "notes",
  ];
  const lines = [headers.join(",")];
  for (const r of res.rows as DailyHealthLog[]) {
    const w = typeof r.weight_kg === "number" ? (weightUnit === "lbs" ? kgToLbs(r.weight_kg) : r.weight_kg) : "";
    lines.push(
      [
        r.date, w, r.resting_hr ?? "", r.hrv_ms ?? "", r.spo2_pct ?? "", r.breathing_rate ?? "",
        r.steps ?? "", r.water_ml ?? "", r.calories ?? "", r.protein_g ?? "", r.cardio_load ?? "", r.energy_score ?? "", r.notes,
      ].map(csvCell).join(",")
    );
  }
  return lines.join("\n");
}

export async function importJsonPg(profileId: string, payload: BackupPayload, mode: "merge" | "restore") {
  const pid = await resolveProfileId(profileId);
  if (!payload || payload.schema_version !== 1 || payload.app !== "PulseLift") {
    throw new Error("Invalid PulseLift backup format.");
  }

  return withPgTransaction(async (client) => {
    if (mode === "restore") {
      await client.query("DELETE FROM workouts WHERE profile_id = $1", [pid]);
      await client.query("DELETE FROM routines WHERE profile_id = $1", [pid]);
      await client.query("DELETE FROM routine_folders WHERE profile_id = $1", [pid]);
      await client.query("DELETE FROM sleep_logs WHERE profile_id = $1", [pid]);
      await client.query("DELETE FROM daily_health_logs WHERE profile_id = $1", [pid]);
      await client.query("DELETE FROM coach_messages WHERE profile_id = $1", [pid]);
    }

    for (const s of payload.sleep_logs ?? []) {
      await client.query(
        `INSERT INTO sleep_logs (id, profile_id, date, bedtime, wake_time, duration_minutes, rem_minutes, deep_minutes, light_minutes, awake_minutes, score, notes, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) ON CONFLICT (id) DO NOTHING`,
        [
          s.id, pid, s.date, s.bedtime, s.wake_time, s.duration_minutes, s.rem_minutes, s.deep_minutes,
          s.light_minutes, s.awake_minutes, s.score, s.notes ?? "", s.created_at,
        ]
      );
    }

    for (const h of payload.daily_health_logs ?? []) {
      await client.query(
        `INSERT INTO daily_health_logs (id, profile_id, date, weight_kg, resting_hr, hrv_ms, spo2_pct, breathing_rate, steps, water_ml, calories, protein_g, cardio_load, energy_score, notes, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         ON CONFLICT (profile_id, date) DO NOTHING`,
        [
          h.id, pid, h.date, h.weight_kg, h.resting_hr, h.hrv_ms, h.spo2_pct, h.breathing_rate,
          h.steps, h.water_ml, h.calories, h.protein_g, h.cardio_load, h.energy_score, h.notes ?? "", h.updated_at,
        ]
      );
    }

    return {
      importedWorkouts: (payload.workouts ?? []).length,
      importedSleepLogs: (payload.sleep_logs ?? []).length,
      importedHealthLogs: (payload.daily_health_logs ?? []).length,
    };
  });
}
