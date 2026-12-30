import { Pool, type PoolClient } from "pg";
import { addDaysIso } from "./habitMath";
import { todayIsoDate } from "./units";
import { SEED_EXERCISES, STARTER_FOLDER, STARTER_ROUTINES } from "./seedData";
import {
  DEFAULT_PROFILES,
  STARTER_GOALS,
  STARTER_HABITS,
  STARTER_MEALS,
  STARTER_PRS,
  STARTER_WEEKLY_SPLITS,
} from "./fitnessOsSeed";

declare global {
  var __pulsePgPool: Pool | undefined;
  var __pulsePgInitPromise: Promise<void> | undefined;
}

export function isPgEnabled(): boolean {
  // Respect PULSE_DB_PATH when explicitly running SQLite unit/integration tests
  if (process.env.PULSE_DB_PATH?.trim()) {
    return false;
  }
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getPgPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (!globalThis.__pulsePgPool) {
    globalThis.__pulsePgPool = new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
    });
  }

  return globalThis.__pulsePgPool;
}

export async function withPgTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  await ensurePgSchemaAndSeed();
  const pool = getPgPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore rollback errors
    }
    throw err;
  } finally {
    client.release();
  }
}

async function initSchema(client: PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      avatar_emoji TEXT NOT NULL DEFAULT '🏋️',
      accent_color TEXT NOT NULL DEFAULT 'emerald',
      affirmation_quote TEXT NOT NULL DEFAULT 'Focused, intentional, and ready for the month ahead.',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE profiles ADD COLUMN IF NOT EXISTS affirmation_quote TEXT NOT NULL DEFAULT 'Focused, intentional, and ready for the month ahead.';

    CREATE TABLE IF NOT EXISTS user_settings (
      profile_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
      weight_unit TEXT NOT NULL DEFAULT 'kg',
      distance_unit TEXT NOT NULL DEFAULT 'km',
      daily_step_goal INTEGER NOT NULL DEFAULT 8000,
      daily_water_ml_goal INTEGER NOT NULL DEFAULT 4000,
      sleep_hours_goal DOUBLE PRECISION NOT NULL DEFAULT 8,
      weekly_workout_goal INTEGER NOT NULL DEFAULT 5,
      daily_calorie_goal INTEGER NOT NULL DEFAULT 2800,
      daily_protein_goal INTEGER NOT NULL DEFAULT 160,
      daily_carbs_goal INTEGER NOT NULL DEFAULT 350,
      daily_fat_goal INTEGER NOT NULL DEFAULT 80,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS habits (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT '✅',
      color TEXT NOT NULL DEFAULT 'emerald',
      target_per_week INTEGER NOT NULL DEFAULT 7,
      monthly_goal INTEGER,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    ALTER TABLE habits ADD COLUMN IF NOT EXISTS monthly_goal INTEGER;

    CREATE TABLE IF NOT EXISTS habit_logs (
      id TEXT PRIMARY KEY,
      habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      completed BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TEXT NOT NULL,
      UNIQUE (habit_id, log_date)
    );

    CREATE TABLE IF NOT EXISTS meal_templates (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Lunch',
      calories INTEGER NOT NULL DEFAULT 0,
      protein_g INTEGER NOT NULL DEFAULT 0,
      carbs_g INTEGER NOT NULL DEFAULT 0,
      fat_g INTEGER NOT NULL DEFAULT 0,
      image_emoji TEXT NOT NULL DEFAULT '🥗',
      accent TEXT NOT NULL DEFAULT 'from-emerald-500/30 to-teal-700/20',
      is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meal_logs (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      meal_id TEXT REFERENCES meal_templates(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Lunch',
      calories INTEGER NOT NULL DEFAULT 0,
      protein_g INTEGER NOT NULL DEFAULT 0,
      carbs_g INTEGER NOT NULL DEFAULT 0,
      fat_g INTEGER NOT NULL DEFAULT 0,
      log_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS weekly_split_days (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      day_index INTEGER NOT NULL,
      day_name TEXT NOT NULL,
      split_title TEXT NOT NULL,
      exercises_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL,
      UNIQUE (profile_id, day_index)
    );

    CREATE TABLE IF NOT EXISTS health_goals (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      start_value DOUBLE PRECISION NOT NULL DEFAULT 0,
      current_value DOUBLE PRECISION NOT NULL DEFAULT 0,
      target_value DOUBLE PRECISION NOT NULL DEFAULT 100,
      unit TEXT NOT NULL DEFAULT '',
      deadline_date TEXT,
      is_completed BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pr_benchmarks (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      lift_key TEXT NOT NULL,
      label TEXT NOT NULL,
      current_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
      target_kg DOUBLE PRECISION NOT NULL DEFAULT 100,
      updated_at TEXT NOT NULL,
      UNIQUE (profile_id, lift_key)
    );

    CREATE TABLE IF NOT EXISTS memberships (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      billing_cycle TEXT NOT NULL DEFAULT 'Monthly',
      fee_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
      next_payment_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fitness_expenses (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Other',
      amount DOUBLE PRECISION NOT NULL DEFAULT 0,
      expense_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS physique_checkins (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      checkin_date TEXT NOT NULL,
      weight_kg DOUBLE PRECISION,
      body_fat_pct DOUBLE PRECISION,
      chest_cm DOUBLE PRECISION,
      waist_cm DOUBLE PRECISION,
      arms_cm DOUBLE PRECISION,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exercise_templates (
      id TEXT PRIMARY KEY,
      profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      muscle_group TEXT NOT NULL,
      equipment TEXT NOT NULL,
      exercise_type TEXT NOT NULL,
      instructions TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      is_custom INTEGER NOT NULL DEFAULT 0,
      is_archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS routine_folders (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS routines (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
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
      target_weight_kg DOUBLE PRECISION,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS workouts (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      routine_id TEXT REFERENCES routines(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      started_at TEXT NOT NULL,
      ended_at TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      total_volume_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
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
      set_order INTEGER NOT NULL DEFAULT 1,
      set_type TEXT NOT NULL DEFAULT 'normal',
      weight_kg DOUBLE PRECISION,
      reps INTEGER,
      duration_seconds INTEGER,
      distance_meters DOUBLE PRECISION,
      rpe DOUBLE PRECISION,
      is_completed INTEGER NOT NULL DEFAULT 1,
      is_pr INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS sleep_logs (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      bedtime TEXT NOT NULL,
      wake_time TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL,
      rem_minutes INTEGER,
      deep_minutes INTEGER,
      light_minutes INTEGER,
      awake_minutes INTEGER,
      score INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_health_logs (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      weight_kg DOUBLE PRECISION,
      resting_hr INTEGER,
      hrv_ms INTEGER,
      spo2_pct DOUBLE PRECISION,
      breathing_rate DOUBLE PRECISION,
      steps INTEGER,
      water_ml INTEGER,
      calories INTEGER,
      protein_g INTEGER,
      cardio_load INTEGER,
      energy_score INTEGER,
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE (profile_id, date)
    );

    CREATE TABLE IF NOT EXISTS coach_messages (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'local',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_habit_logs_profile_date ON habit_logs(profile_id, log_date);
    CREATE INDEX IF NOT EXISTS idx_meal_logs_profile_date ON meal_logs(profile_id, log_date);
    CREATE INDEX IF NOT EXISTS idx_workouts_profile_started ON workouts(profile_id, started_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sleep_profile_date ON sleep_logs(profile_id, date DESC);
    CREATE INDEX IF NOT EXISTS idx_health_profile_date ON daily_health_logs(profile_id, date DESC);
  `);
}

export async function seedFitnessOsForProfile(
  client: PoolClient,
  profileId: string,
  options?: { seedSampleHabitHistory?: boolean }
): Promise<void> {
  const now = new Date().toISOString();
  const today = todayIsoDate();

  await client.query(
    `INSERT INTO user_settings (
       profile_id, weight_unit, distance_unit, daily_step_goal, daily_water_ml_goal,
       sleep_hours_goal, weekly_workout_goal, daily_calorie_goal, daily_protein_goal,
       daily_carbs_goal, daily_fat_goal, updated_at
     ) VALUES ($1, 'kg', 'km', 8000, 4000, 8, 5, 2800, 160, 350, 80, $2)
     ON CONFLICT (profile_id) DO NOTHING`,
    [profileId, now]
  );

  // Habits
  const existingHabits = await client.query("SELECT COUNT(*)::int AS c FROM habits WHERE profile_id = $1", [profileId]);
  if (existingHabits.rows[0].c === 0) {
    for (const h of STARTER_HABITS) {
      const habitId = `${profileId}-habit-${h.key}`;
      await client.query(
        `INSERT INTO habits (id, profile_id, name, icon, color, target_per_week, sort_order, is_archived, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 0, $8)
         ON CONFLICT (id) DO NOTHING`,
        [habitId, profileId, h.name, h.icon, h.color, h.target_per_week, h.sort_order, now]
      );

      if (options?.seedSampleHabitHistory) {
        // Seed a realistic recent streak (last 6-10 days) so streak counter & heatmap look alive out of the box
        const offsets = h.sort_order % 2 === 0 ? [0, -1, -2, -3, -4, -5, -7, -8, -10] : [-1, -2, -3, -4, -6, -9];
        for (const offset of offsets) {
          const d = addDaysIso(today, offset);
          await client.query(
            `INSERT INTO habit_logs (id, habit_id, profile_id, log_date, completed, created_at)
             VALUES ($1, $2, $3, $4, TRUE, $5)
             ON CONFLICT (habit_id, log_date) DO NOTHING`,
            [`${habitId}-${d}`, habitId, profileId, d, now]
          );
        }
      }
    }
  }

  // Meals
  const existingMeals = await client.query("SELECT COUNT(*)::int AS c FROM meal_templates WHERE profile_id = $1", [profileId]);
  if (existingMeals.rows[0].c === 0) {
    for (const m of STARTER_MEALS) {
      await client.query(
        `INSERT INTO meal_templates (
           id, profile_id, name, category, calories, protein_g, carbs_g, fat_g,
           image_emoji, accent, is_favorite, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (id) DO NOTHING`,
        [
          `${profileId}-meal-${m.key}`,
          profileId,
          m.name,
          m.category,
          m.calories,
          m.protein_g,
          m.carbs_g,
          m.fat_g,
          m.image_emoji,
          m.accent,
          m.is_favorite,
          now,
        ]
      );
    }
  }

  // Weekly split
  const existingSplits = await client.query("SELECT COUNT(*)::int AS c FROM weekly_split_days WHERE profile_id = $1", [profileId]);
  if (existingSplits.rows[0].c === 0) {
    for (const s of STARTER_WEEKLY_SPLITS) {
      await client.query(
        `INSERT INTO weekly_split_days (id, profile_id, day_index, day_name, split_title, exercises_json, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (profile_id, day_index) DO NOTHING`,
        [
          `${profileId}-split-${s.day_index}`,
          profileId,
          s.day_index,
          s.day_name,
          s.split_title,
          JSON.stringify(s.exercises),
          now,
        ]
      );
    }
  }

  // Health goals
  const existingGoals = await client.query("SELECT COUNT(*)::int AS c FROM health_goals WHERE profile_id = $1", [profileId]);
  if (existingGoals.rows[0].c === 0) {
    for (const g of STARTER_GOALS) {
      await client.query(
        `INSERT INTO health_goals (
           id, profile_id, title, start_value, current_value, target_value,
           unit, deadline_date, is_completed, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE, $9, $9)
         ON CONFLICT (id) DO NOTHING`,
        [
          `${profileId}-goal-${g.key}`,
          profileId,
          g.title,
          g.start_value,
          g.current_value,
          g.target_value,
          g.unit,
          addDaysIso(today, g.days_offset),
          now,
        ]
      );
    }
  }

  // PR benchmarks
  for (const pr of STARTER_PRS) {
    await client.query(
      `INSERT INTO pr_benchmarks (id, profile_id, lift_key, label, current_kg, target_kg, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (profile_id, lift_key) DO NOTHING`,
      [`${profileId}-pr-${pr.lift_key}`, profileId, pr.lift_key, pr.label, pr.current_kg, pr.target_kg, now]
    );
  }

  // Membership
  const existingMemberships = await client.query("SELECT COUNT(*)::int AS c FROM memberships WHERE profile_id = $1", [profileId]);
  if (existingMemberships.rows[0].c === 0) {
    await client.query(
      `INSERT INTO memberships (id, profile_id, name, status, billing_cycle, fee_amount, next_payment_date, created_at)
       VALUES ($1, $2, 'Oxygen Gym', 'Active', 'Monthly', 1500, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [`${profileId}-mem-1`, profileId, addDaysIso(today, 5), now]
    );
  }

  // Starter PulseLift routines for this profile
  const existingRoutines = await client.query("SELECT COUNT(*)::int AS c FROM routines WHERE profile_id = $1", [profileId]);
  if (existingRoutines.rows[0].c === 0) {
    const folderId = `${profileId}-${STARTER_FOLDER.id}`;
    await client.query(
      `INSERT INTO routine_folders (id, profile_id, name, sort_order, created_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO NOTHING`,
      [folderId, profileId, STARTER_FOLDER.name, STARTER_FOLDER.sort_order, now]
    );

    for (const r of STARTER_ROUTINES) {
      const rId = `${profileId}-${r.id}`;
      await client.query(
        `INSERT INTO routines (id, profile_id, folder_id, name, notes, sort_order, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
         ON CONFLICT (id) DO NOTHING`,
        [rId, profileId, folderId, r.name, r.notes, r.sort_order, now]
      );
      for (let i = 0; i < r.items.length; i++) {
        const item = r.items[i];
        await client.query(
          `INSERT INTO routine_exercises (id, routine_id, exercise_id, sort_order, rest_seconds, target_sets, target_reps, target_weight_kg, notes)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, '')
           ON CONFLICT (id) DO NOTHING`,
          [`${profileId}-${item.id}`, rId, item.exercise_id, i, item.rest, item.sets, item.reps, item.weight]
        );
      }
    }
  }
}

async function seedAllIfEmpty(client: PoolClient): Promise<void> {
  const now = new Date().toISOString();

  // Global seeded exercises (profile_id = NULL means shared built-in library)
  const exCount = await client.query("SELECT COUNT(*)::int AS c FROM exercise_templates");
  if (exCount.rows[0].c === 0) {
    for (const ex of SEED_EXERCISES) {
      await client.query(
        `INSERT INTO exercise_templates (id, profile_id, name, muscle_group, equipment, exercise_type, instructions, notes, is_custom, is_archived, created_at)
         VALUES ($1, NULL, $2, $3, $4, $5, $6, '', 0, 0, $7)
         ON CONFLICT (id) DO NOTHING`,
        [ex.id, ex.name, ex.muscle_group, ex.equipment, ex.exercise_type, ex.instructions, now]
      );
    }
  }

  const profileCount = await client.query("SELECT COUNT(*)::int AS c FROM profiles");
  if (profileCount.rows[0].c === 0) {
    for (let i = 0; i < DEFAULT_PROFILES.length; i++) {
      const p = DEFAULT_PROFILES[i];
      await client.query(
        `INSERT INTO profiles (id, name, avatar_emoji, accent_color, created_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO NOTHING`,
        [p.id, p.name, p.avatar_emoji, p.accent_color, now]
      );
      await seedFitnessOsForProfile(client, p.id, { seedSampleHabitHistory: i === 0 });
    }
  }
}

export async function ensurePgSchemaAndSeed(): Promise<void> {
  if (!globalThis.__pulsePgInitPromise) {
    globalThis.__pulsePgInitPromise = (async () => {
      const pool = getPgPool();
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await initSchema(client);
        await seedAllIfEmpty(client);
        await client.query("COMMIT");
      } catch (err) {
        try {
          await client.query("ROLLBACK");
        } catch {
          // ignore
        }
        globalThis.__pulsePgInitPromise = undefined;
        throw err;
      } finally {
        client.release();
      }
    })();
  }
  return globalThis.__pulsePgInitPromise;
}
