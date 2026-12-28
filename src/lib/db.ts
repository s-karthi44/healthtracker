import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { seedDatabaseIfEmpty } from "./seed";

let cachedDb: DatabaseSync | null = null;
let cachedPath: string | null = null;

function resolveDbPath(): string {
  return process.env.PULSE_DB_PATH?.trim() || path.join(process.cwd(), "data", "health.db");
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS user_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      weight_unit TEXT NOT NULL DEFAULT 'kg' CHECK (weight_unit IN ('kg', 'lbs')),
      distance_unit TEXT NOT NULL DEFAULT 'km' CHECK (distance_unit IN ('km', 'mi')),
      daily_step_goal INTEGER NOT NULL DEFAULT 8000,
      daily_water_ml_goal INTEGER NOT NULL DEFAULT 2500,
      sleep_hours_goal REAL NOT NULL DEFAULT 8,
      weekly_workout_goal INTEGER NOT NULL DEFAULT 4,
      daily_calorie_goal INTEGER NOT NULL DEFAULT 2200,
      daily_protein_goal INTEGER NOT NULL DEFAULT 150,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exercise_templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      muscle_group TEXT NOT NULL,
      equipment TEXT NOT NULL,
      exercise_type TEXT NOT NULL CHECK (exercise_type IN ('weight_reps', 'bodyweight_reps', 'duration', 'distance_duration')),
      instructions TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      is_custom INTEGER NOT NULL DEFAULT 0,
      is_archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS routine_folders (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS routines (
      id TEXT PRIMARY KEY,
      folder_id TEXT REFERENCES routine_folders(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS routine_exercises (
      id TEXT PRIMARY KEY,
      routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
      exercise_id TEXT NOT NULL REFERENCES exercise_templates(id) ON DELETE RESTRICT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      rest_seconds INTEGER NOT NULL DEFAULT 90,
      target_sets INTEGER NOT NULL DEFAULT 3,
      target_reps INTEGER,
      target_weight_kg REAL,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS workouts (
      id TEXT PRIMARY KEY,
      routine_id TEXT REFERENCES routines(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      started_at TEXT NOT NULL,
      ended_at TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      total_volume_kg REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workout_exercises (
      id TEXT PRIMARY KEY,
      workout_id TEXT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
      exercise_id TEXT NOT NULL REFERENCES exercise_templates(id) ON DELETE RESTRICT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS workout_sets (
      id TEXT PRIMARY KEY,
      workout_exercise_id TEXT NOT NULL REFERENCES workout_exercises(id) ON DELETE CASCADE,
      set_order INTEGER NOT NULL,
      set_type TEXT NOT NULL DEFAULT 'normal' CHECK (set_type IN ('warmup', 'normal', 'dropset', 'failure')),
      weight_kg REAL,
      reps INTEGER,
      duration_seconds INTEGER,
      distance_meters REAL,
      rpe REAL,
      is_completed INTEGER NOT NULL DEFAULT 1,
      is_pr INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS sleep_logs (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      bedtime TEXT NOT NULL,
      wake_time TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL,
      rem_minutes INTEGER,
      deep_minutes INTEGER,
      light_minutes INTEGER,
      awake_minutes INTEGER,
      score INTEGER NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_health_logs (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL UNIQUE,
      weight_kg REAL,
      resting_hr INTEGER,
      hrv_ms REAL,
      spo2_pct REAL,
      breathing_rate REAL,
      steps INTEGER,
      water_ml INTEGER,
      calories INTEGER,
      protein_g INTEGER,
      cardio_load INTEGER,
      energy_score INTEGER,
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS coach_messages (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      mode TEXT NOT NULL CHECK (mode IN ('local', 'gemini')),
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_workouts_started_at ON workouts(started_at DESC);
    CREATE INDEX IF NOT EXISTS idx_workout_exercises_exercise ON workout_exercises(exercise_id);
    CREATE INDEX IF NOT EXISTS idx_sleep_logs_date ON sleep_logs(date DESC);
    CREATE INDEX IF NOT EXISTS idx_daily_health_logs_date ON daily_health_logs(date DESC);
  `);
}

export function getDb(): DatabaseSync {
  const targetPath = resolveDbPath();
  if (cachedDb && cachedPath === targetPath) {
    return cachedDb;
  }

  if (cachedDb) {
    try {
      cachedDb.close();
    } catch {
      // ignore close errors on rebind
    }
    cachedDb = null;
    cachedPath = null;
  }

  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  initSchema(db);
  seedDatabaseIfEmpty(db);

  cachedDb = db;
  cachedPath = targetPath;
  return db;
}

export function resetDbForTests(dbPath?: string): void {
  if (cachedDb) {
    try {
      cachedDb.close();
    } catch {
      // ignore
    }
    cachedDb = null;
    cachedPath = null;
  }
  if (dbPath) {
    process.env.PULSE_DB_PATH = dbPath;
  }
}

const txDepthMap = new WeakMap<DatabaseSync, number>();

export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  const depth = txDepthMap.get(db) ?? 0;
  const spName = `sp_${depth}`;
  if (depth === 0) {
    db.exec("BEGIN IMMEDIATE");
  } else {
    db.exec(`SAVEPOINT ${spName}`);
  }
  txDepthMap.set(db, depth + 1);
  try {
    const result = fn();
    if (depth === 0) {
      db.exec("COMMIT");
    } else {
      db.exec(`RELEASE SAVEPOINT ${spName}`);
    }
    return result;
  } catch (err) {
    try {
      if (depth === 0) {
        db.exec("ROLLBACK");
      } else {
        db.exec(`ROLLBACK TO SAVEPOINT ${spName}; RELEASE SAVEPOINT ${spName};`);
      }
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    txDepthMap.set(db, depth);
  }
}
