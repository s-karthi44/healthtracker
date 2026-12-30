import crypto from "node:crypto";
import { ensurePgSchemaAndSeed, getPgPool, seedFitnessOsForProfile, withPgTransaction } from "./pg";
import { addDaysIso, buildConsistencyHeatmap, computeHabitStreaks, computeMonthlySheetSummary } from "./habitMath";
import { MUSCLE_GROUP_CATALOG } from "./fitnessOsSeed";
import { isValidIsoDate, todayIsoDate } from "./units";
import type {
  FitnessExpense,
  FitnessOsSnapshot,
  Habit,
  HabitColor,
  HabitWithStats,
  HealthGoal,
  MacroTargets,
  MealCategory,
  MealLog,
  MealTemplate,
  Membership,
  PhysiqueCheckIn,
  PrBenchmark,
  Profile,
  WeeklySplitDay,
} from "./fitnessOsTypes";

const VALID_HABIT_COLORS = new Set<HabitColor>([
  "amber",
  "blue",
  "orange",
  "emerald",
  "pink",
  "violet",
  "cyan",
]);

const VALID_MEAL_CATEGORIES = new Set<MealCategory>(["Breakfast", "Lunch", "Snack", "Dinner"]);

async function assertProfileExists(profileId: string): Promise<Profile> {
  await ensurePgSchemaAndSeed();
  const pool = getPgPool();
  const res = await pool.query("SELECT * FROM profiles WHERE id = $1", [profileId]);
  if (res.rows[0]) {
    return res.rows[0] as Profile;
  }
  const fallback = await pool.query("SELECT * FROM profiles ORDER BY created_at ASC LIMIT 1");
  if (!fallback.rows[0]) {
    throw new Error("No profiles exist.");
  }
  return fallback.rows[0] as Profile;
}

export async function listProfilesPg(): Promise<Profile[]> {
  await ensurePgSchemaAndSeed();
  const res = await getPgPool().query("SELECT * FROM profiles ORDER BY created_at ASC");
  return res.rows as Profile[];
}

export async function createProfilePg(input: {
  name: string;
  avatar_emoji?: string;
  accent_color?: string;
}): Promise<Profile> {
  const name = input.name?.trim();
  if (!name) throw new Error("Profile name is required.");
  const id = `profile-${crypto.randomUUID().slice(0, 8)}`;
  const emoji = input.avatar_emoji?.trim() || "💪";
  const accent = input.accent_color?.trim() || "emerald";

  return withPgTransaction(async (client) => {
    const res = await client.query(
      `INSERT INTO profiles (id, name, avatar_emoji, accent_color)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [id, name, emoji, accent]
    );
    await seedFitnessOsForProfile(client, id, { seedSampleHabitHistory: false });
    return res.rows[0] as Profile;
  });
}

export async function updateProfilePg(
  id: string,
  patch: { name?: string; avatar_emoji?: string; accent_color?: string; affirmation_quote?: string }
): Promise<Profile> {
  await ensurePgSchemaAndSeed();
  const pool = getPgPool();
  const existingRes = await pool.query("SELECT * FROM profiles WHERE id = $1", [id]);
  const existing = existingRes.rows[0] as Profile | undefined;
  if (!existing) throw new Error("Profile not found.");

  const name = patch.name !== undefined ? patch.name.trim() : existing.name;
  if (!name) throw new Error("Profile name cannot be empty.");

  const res = await pool.query(
    `UPDATE profiles SET name = $1, avatar_emoji = $2, accent_color = $3, affirmation_quote = $4 WHERE id = $5 RETURNING *`,
    [
      name,
      patch.avatar_emoji?.trim() || existing.avatar_emoji,
      patch.accent_color?.trim() || existing.accent_color,
      patch.affirmation_quote !== undefined
        ? patch.affirmation_quote.trim() || "Focused, intentional, and ready for the month ahead."
        : existing.affirmation_quote ?? "Focused, intentional, and ready for the month ahead.",
      id,
    ]
  );
  return res.rows[0] as Profile;
}

export async function deleteProfilePg(id: string): Promise<void> {
  await ensurePgSchemaAndSeed();
  const pool = getPgPool();
  const countRes = await pool.query("SELECT COUNT(*)::int AS c FROM profiles");
  if (countRes.rows[0].c <= 1) {
    throw new Error("Cannot delete the last remaining profile.");
  }
  await pool.query("DELETE FROM profiles WHERE id = $1", [id]);
}

export async function createHabitPg(
  profileId: string,
  input: { name: string; icon?: string; color?: HabitColor; target_per_week?: number; monthly_goal?: number | null }
): Promise<Habit> {
  const active = await assertProfileExists(profileId);
  const name = input.name?.trim();
  if (!name) throw new Error("Habit name is required.");
  const color: HabitColor = input.color && VALID_HABIT_COLORS.has(input.color) ? input.color : "emerald";
  const target = Math.min(7, Math.max(1, Math.round(Number(input.target_per_week ?? 7))));
  const monthlyGoal =
    input.monthly_goal !== undefined && input.monthly_goal !== null && Number(input.monthly_goal) > 0
      ? Math.min(31, Math.max(1, Math.round(Number(input.monthly_goal))))
      : null;
  const id = `habit-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  const pool = getPgPool();
  const maxOrderRes = await pool.query(
    "SELECT COALESCE(MAX(sort_order), -1)::int AS m FROM habits WHERE profile_id = $1",
    [active.id]
  );
  const sortOrder = (maxOrderRes.rows[0].m ?? -1) + 1;

  const res = await pool.query(
    `INSERT INTO habits (id, profile_id, name, icon, color, target_per_week, monthly_goal, sort_order, is_archived, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0, $9)
     RETURNING *`,
    [id, active.id, name, input.icon?.trim() || "✅", color, target, monthlyGoal, sortOrder, now]
  );
  return res.rows[0] as Habit;
}

export async function updateHabitPg(
  id: string,
  profileId: string,
  patch: { name?: string; icon?: string; color?: HabitColor; target_per_week?: number; monthly_goal?: number | null }
): Promise<Habit> {
  await ensurePgSchemaAndSeed();
  const pool = getPgPool();
  const existingRes = await pool.query("SELECT * FROM habits WHERE id = $1 AND profile_id = $2", [id, profileId]);
  const existing = existingRes.rows[0] as Habit | undefined;
  if (!existing) throw new Error("Habit not found.");

  const name = patch.name !== undefined ? patch.name.trim() : existing.name;
  if (!name) throw new Error("Habit name cannot be empty.");
  const color = patch.color && VALID_HABIT_COLORS.has(patch.color) ? patch.color : existing.color;
  const target =
    patch.target_per_week !== undefined
      ? Math.min(7, Math.max(1, Math.round(Number(patch.target_per_week))))
      : existing.target_per_week;
  const monthlyGoal =
    patch.monthly_goal !== undefined
      ? patch.monthly_goal === null
        ? null
        : Math.min(31, Math.max(1, Math.round(Number(patch.monthly_goal))))
      : existing.monthly_goal ?? null;

  const res = await pool.query(
    `UPDATE habits SET name = $1, icon = $2, color = $3, target_per_week = $4, monthly_goal = $5
     WHERE id = $6 AND profile_id = $7 RETURNING *`,
    [name, patch.icon?.trim() || existing.icon, color, target, monthlyGoal, id, profileId]
  );
  return res.rows[0] as Habit;
}

export async function deleteHabitPg(id: string, profileId: string): Promise<void> {
  await ensurePgSchemaAndSeed();
  await getPgPool().query("DELETE FROM habits WHERE id = $1 AND profile_id = $2", [id, profileId]);
}

export async function toggleHabitCheckinPg(input: {
  habitId: string;
  profileId: string;
  date?: string;
  completed?: boolean;
}): Promise<{ completed: boolean; date: string }> {
  await ensurePgSchemaAndSeed();
  const pool = getPgPool();
  const date = input.date && isValidIsoDate(input.date) ? input.date : todayIsoDate();

  const habitCheck = await pool.query("SELECT id FROM habits WHERE id = $1 AND profile_id = $2", [
    input.habitId,
    input.profileId,
  ]);
  if (!habitCheck.rows[0]) {
    throw new Error("Habit not found.");
  }

  const existing = await pool.query(
    "SELECT id, completed FROM habit_logs WHERE habit_id = $1 AND log_date = $2",
    [input.habitId, date]
  );

  const nextCompleted =
    input.completed !== undefined ? Boolean(input.completed) : !(existing.rows[0]?.completed === true);

  if (!nextCompleted) {
    await pool.query("DELETE FROM habit_logs WHERE habit_id = $1 AND log_date = $2", [input.habitId, date]);
    return { completed: false, date };
  }

  const now = new Date().toISOString();
  await pool.query(
    `INSERT INTO habit_logs (id, habit_id, profile_id, log_date, completed, created_at)
     VALUES ($1, $2, $3, $4, TRUE, $5)
     ON CONFLICT (habit_id, log_date) DO UPDATE SET completed = TRUE`,
    [crypto.randomUUID(), input.habitId, input.profileId, date, now]
  );
  return { completed: true, date };
}

export async function createMealPg(
  profileId: string,
  input: {
    name: string;
    category?: MealCategory;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    image_emoji?: string;
    is_favorite?: boolean;
  }
): Promise<MealTemplate> {
  const active = await assertProfileExists(profileId);
  const name = input.name?.trim();
  if (!name) throw new Error("Meal name is required.");
  const category: MealCategory =
    input.category && VALID_MEAL_CATEGORIES.has(input.category) ? input.category : "Lunch";

  const res = await getPgPool().query(
    `INSERT INTO meal_templates (
       id, profile_id, name, category, calories, protein_g, carbs_g, fat_g,
       image_emoji, accent, is_favorite, created_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING *`,
    [
      `meal-${crypto.randomUUID().slice(0, 8)}`,
      active.id,
      name,
      category,
      Math.max(0, Math.round(Number(input.calories) || 0)),
      Math.max(0, Math.round(Number(input.protein_g) || 0)),
      Math.max(0, Math.round(Number(input.carbs_g) || 0)),
      Math.max(0, Math.round(Number(input.fat_g) || 0)),
      input.image_emoji?.trim() || "🥗",
      "from-emerald-500/30 to-cyan-700/20",
      Boolean(input.is_favorite),
      new Date().toISOString(),
    ]
  );
  return res.rows[0] as MealTemplate;
}

export async function updateMealPg(
  id: string,
  profileId: string,
  patch: Partial<{
    name: string;
    category: MealCategory;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    image_emoji: string;
    is_favorite: boolean;
  }>
): Promise<MealTemplate> {
  await ensurePgSchemaAndSeed();
  const pool = getPgPool();
  const res = await pool.query("SELECT * FROM meal_templates WHERE id = $1 AND profile_id = $2", [id, profileId]);
  const existing = res.rows[0] as MealTemplate | undefined;
  if (!existing) throw new Error("Meal not found.");

  const nextName = patch.name !== undefined ? patch.name.trim() : existing.name;
  if (!nextName) throw new Error("Meal name cannot be empty.");

  const updated = await pool.query(
    `UPDATE meal_templates
     SET name = $1, category = $2, calories = $3, protein_g = $4, carbs_g = $5, fat_g = $6,
         image_emoji = $7, is_favorite = $8
     WHERE id = $9 AND profile_id = $10
     RETURNING *`,
    [
      nextName,
      patch.category && VALID_MEAL_CATEGORIES.has(patch.category) ? patch.category : existing.category,
      patch.calories !== undefined ? Math.max(0, Math.round(Number(patch.calories))) : existing.calories,
      patch.protein_g !== undefined ? Math.max(0, Math.round(Number(patch.protein_g))) : existing.protein_g,
      patch.carbs_g !== undefined ? Math.max(0, Math.round(Number(patch.carbs_g))) : existing.carbs_g,
      patch.fat_g !== undefined ? Math.max(0, Math.round(Number(patch.fat_g))) : existing.fat_g,
      patch.image_emoji?.trim() || existing.image_emoji,
      patch.is_favorite !== undefined ? Boolean(patch.is_favorite) : existing.is_favorite,
      id,
      profileId,
    ]
  );
  return updated.rows[0] as MealTemplate;
}

export async function deleteMealPg(id: string, profileId: string): Promise<void> {
  await ensurePgSchemaAndSeed();
  await getPgPool().query("DELETE FROM meal_templates WHERE id = $1 AND profile_id = $2", [id, profileId]);
}

export async function logMealPg(
  profileId: string,
  input: {
    meal_id?: string | null;
    name?: string;
    category?: MealCategory;
    calories?: number;
    protein_g?: number;
    carbs_g?: number;
    fat_g?: number;
    log_date?: string;
  }
): Promise<MealLog> {
  const active = await assertProfileExists(profileId);
  const pool = getPgPool();
  const date = input.log_date && isValidIsoDate(input.log_date) ? input.log_date : todayIsoDate();

  let meal: MealTemplate | null = null;
  if (input.meal_id) {
    const mRes = await pool.query("SELECT * FROM meal_templates WHERE id = $1 AND profile_id = $2", [
      input.meal_id,
      active.id,
    ]);
    meal = (mRes.rows[0] as MealTemplate | undefined) ?? null;
  }

  const name = input.name?.trim() || meal?.name;
  if (!name) throw new Error("Meal name is required.");

  const category: MealCategory =
    input.category && VALID_MEAL_CATEGORIES.has(input.category)
      ? input.category
      : meal?.category ?? "Lunch";

  const res = await pool.query(
    `INSERT INTO meal_logs (
       id, profile_id, meal_id, name, category, calories, protein_g, carbs_g, fat_g, log_date, created_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    [
      crypto.randomUUID(),
      active.id,
      meal?.id ?? null,
      name,
      category,
      Math.max(0, Math.round(Number(input.calories ?? meal?.calories ?? 0))),
      Math.max(0, Math.round(Number(input.protein_g ?? meal?.protein_g ?? 0))),
      Math.max(0, Math.round(Number(input.carbs_g ?? meal?.carbs_g ?? 0))),
      Math.max(0, Math.round(Number(input.fat_g ?? meal?.fat_g ?? 0))),
      date,
      new Date().toISOString(),
    ]
  );
  return res.rows[0] as MealLog;
}

export async function deleteMealLogPg(id: string, profileId: string): Promise<void> {
  await ensurePgSchemaAndSeed();
  await getPgPool().query("DELETE FROM meal_logs WHERE id = $1 AND profile_id = $2", [id, profileId]);
}

export async function updateMacroTargetsPg(
  profileId: string,
  targets: Partial<MacroTargets>
): Promise<MacroTargets> {
  const active = await assertProfileExists(profileId);
  const pool = getPgPool();
  const curRes = await pool.query("SELECT * FROM user_settings WHERE profile_id = $1", [active.id]);
  const cur = curRes.rows[0] as MacroTargets;

  const next: MacroTargets = {
    daily_calorie_goal: Math.max(500, Math.round(Number(targets.daily_calorie_goal ?? cur.daily_calorie_goal))),
    daily_protein_goal: Math.max(20, Math.round(Number(targets.daily_protein_goal ?? cur.daily_protein_goal))),
    daily_carbs_goal: Math.max(20, Math.round(Number(targets.daily_carbs_goal ?? cur.daily_carbs_goal))),
    daily_fat_goal: Math.max(10, Math.round(Number(targets.daily_fat_goal ?? cur.daily_fat_goal))),
  };

  await pool.query(
    `UPDATE user_settings
     SET daily_calorie_goal = $1, daily_protein_goal = $2, daily_carbs_goal = $3, daily_fat_goal = $4, updated_at = $5
     WHERE profile_id = $6`,
    [
      next.daily_calorie_goal,
      next.daily_protein_goal,
      next.daily_carbs_goal,
      next.daily_fat_goal,
      new Date().toISOString(),
      active.id,
    ]
  );
  return next;
}

export async function updateWeeklySplitDayPg(
  profileId: string,
  input: { day_index: number; split_title?: string; exercises?: string[] }
): Promise<WeeklySplitDay> {
  const active = await assertProfileExists(profileId);
  const pool = getPgPool();
  const res = await pool.query(
    "SELECT * FROM weekly_split_days WHERE profile_id = $1 AND day_index = $2",
    [active.id, input.day_index]
  );
  const existing = res.rows[0];
  if (!existing) throw new Error("Weekly split day not found.");

  const nextTitle = input.split_title !== undefined ? input.split_title.trim() || "REST" : existing.split_title;
  const nextExercises =
    input.exercises !== undefined
      ? input.exercises.map((s) => s.trim()).filter(Boolean)
      : (JSON.parse(existing.exercises_json) as string[]);

  const updated = await pool.query(
    `UPDATE weekly_split_days SET split_title = $1, exercises_json = $2, updated_at = $3
     WHERE profile_id = $4 AND day_index = $5 RETURNING *`,
    [nextTitle, JSON.stringify(nextExercises), new Date().toISOString(), active.id, input.day_index]
  );
  const row = updated.rows[0];
  return {
    id: row.id,
    profile_id: row.profile_id,
    day_index: row.day_index,
    day_name: row.day_name,
    split_title: row.split_title,
    exercises: JSON.parse(row.exercises_json),
    updated_at: row.updated_at,
  };
}

export async function createGoalPg(
  profileId: string,
  input: {
    title: string;
    start_value: number;
    current_value: number;
    target_value: number;
    unit?: string;
    deadline_date?: string | null;
  }
): Promise<HealthGoal> {
  const active = await assertProfileExists(profileId);
  const title = input.title?.trim();
  if (!title) throw new Error("Goal title is required.");
  const now = new Date().toISOString();

  const res = await getPgPool().query(
    `INSERT INTO health_goals (
       id, profile_id, title, start_value, current_value, target_value,
       unit, deadline_date, is_completed, created_at, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE, $9, $9)
     RETURNING *`,
    [
      `goal-${crypto.randomUUID().slice(0, 8)}`,
      active.id,
      title,
      Number(input.start_value) || 0,
      Number(input.current_value) || 0,
      Number(input.target_value) || 100,
      input.unit?.trim() || "",
      input.deadline_date && isValidIsoDate(input.deadline_date) ? input.deadline_date : null,
      now,
    ]
  );
  return res.rows[0] as HealthGoal;
}

export async function updateGoalPg(
  id: string,
  profileId: string,
  patch: Partial<{
    title: string;
    start_value: number;
    current_value: number;
    target_value: number;
    unit: string;
    deadline_date: string | null;
    is_completed: boolean;
  }>
): Promise<HealthGoal> {
  await ensurePgSchemaAndSeed();
  const pool = getPgPool();
  const res = await pool.query("SELECT * FROM health_goals WHERE id = $1 AND profile_id = $2", [id, profileId]);
  const existing = res.rows[0] as HealthGoal | undefined;
  if (!existing) throw new Error("Goal not found.");

  const updated = await pool.query(
    `UPDATE health_goals
     SET title = $1, start_value = $2, current_value = $3, target_value = $4,
         unit = $5, deadline_date = $6, is_completed = $7, updated_at = $8
     WHERE id = $9 AND profile_id = $10
     RETURNING *`,
    [
      patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
      patch.start_value !== undefined ? Number(patch.start_value) : existing.start_value,
      patch.current_value !== undefined ? Number(patch.current_value) : existing.current_value,
      patch.target_value !== undefined ? Number(patch.target_value) : existing.target_value,
      patch.unit !== undefined ? patch.unit.trim() : existing.unit,
      patch.deadline_date !== undefined
        ? patch.deadline_date && isValidIsoDate(patch.deadline_date)
          ? patch.deadline_date
          : null
        : existing.deadline_date,
      patch.is_completed !== undefined ? Boolean(patch.is_completed) : existing.is_completed,
      new Date().toISOString(),
      id,
      profileId,
    ]
  );
  return updated.rows[0] as HealthGoal;
}

export async function deleteGoalPg(id: string, profileId: string): Promise<void> {
  await ensurePgSchemaAndSeed();
  await getPgPool().query("DELETE FROM health_goals WHERE id = $1 AND profile_id = $2", [id, profileId]);
}

export async function updatePrBenchmarkPg(
  profileId: string,
  input: { lift_key: "bench" | "squat" | "deadlift"; current_kg?: number; target_kg?: number }
): Promise<PrBenchmark> {
  const active = await assertProfileExists(profileId);
  const pool = getPgPool();
  const res = await pool.query(
    "SELECT * FROM pr_benchmarks WHERE profile_id = $1 AND lift_key = $2",
    [active.id, input.lift_key]
  );
  const existing = res.rows[0] as PrBenchmark | undefined;
  if (!existing) throw new Error("PR benchmark not found.");

  const updated = await pool.query(
    `UPDATE pr_benchmarks SET current_kg = $1, target_kg = $2, updated_at = $3
     WHERE profile_id = $4 AND lift_key = $5 RETURNING *`,
    [
      input.current_kg !== undefined ? Math.max(0, Number(input.current_kg)) : existing.current_kg,
      input.target_kg !== undefined ? Math.max(0, Number(input.target_kg)) : existing.target_kg,
      new Date().toISOString(),
      active.id,
      input.lift_key,
    ]
  );
  return updated.rows[0] as PrBenchmark;
}

export async function createMembershipPg(
  profileId: string,
  input: {
    name: string;
    status?: "Active" | "Paused" | "Expired";
    billing_cycle?: "Monthly" | "Quarterly" | "Yearly";
    fee_amount?: number;
    next_payment_date: string;
  }
): Promise<Membership> {
  const active = await assertProfileExists(profileId);
  const name = input.name?.trim();
  if (!name) throw new Error("Membership name is required.");
  const nextDate = isValidIsoDate(input.next_payment_date) ? input.next_payment_date : addDaysIso(todayIsoDate(), 30);

  const res = await getPgPool().query(
    `INSERT INTO memberships (id, profile_id, name, status, billing_cycle, fee_amount, next_payment_date, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [
      `mem-${crypto.randomUUID().slice(0, 8)}`,
      active.id,
      name,
      input.status ?? "Active",
      input.billing_cycle ?? "Monthly",
      Math.max(0, Number(input.fee_amount ?? 0)),
      nextDate,
      new Date().toISOString(),
    ]
  );
  return res.rows[0] as Membership;
}

export async function deleteMembershipPg(id: string, profileId: string): Promise<void> {
  await ensurePgSchemaAndSeed();
  await getPgPool().query("DELETE FROM memberships WHERE id = $1 AND profile_id = $2", [id, profileId]);
}

export async function createExpensePg(
  profileId: string,
  input: {
    title: string;
    category?: "Gym" | "Supplements" | "Gear" | "Food" | "Other";
    amount: number;
    expense_date?: string;
    notes?: string;
  }
): Promise<FitnessExpense> {
  const active = await assertProfileExists(profileId);
  const title = input.title?.trim();
  if (!title) throw new Error("Expense title is required.");
  const date = input.expense_date && isValidIsoDate(input.expense_date) ? input.expense_date : todayIsoDate();

  const res = await getPgPool().query(
    `INSERT INTO fitness_expenses (id, profile_id, title, category, amount, expense_date, notes, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [
      `exp-${crypto.randomUUID().slice(0, 8)}`,
      active.id,
      title,
      input.category ?? "Other",
      Math.max(0, Number(input.amount) || 0),
      date,
      input.notes?.trim() ?? "",
      new Date().toISOString(),
    ]
  );
  return res.rows[0] as FitnessExpense;
}

export async function deleteExpensePg(id: string, profileId: string): Promise<void> {
  await ensurePgSchemaAndSeed();
  await getPgPool().query("DELETE FROM fitness_expenses WHERE id = $1 AND profile_id = $2", [id, profileId]);
}

export async function createPhysiqueCheckInPg(
  profileId: string,
  input: {
    checkin_date?: string;
    weight_kg?: number | null;
    body_fat_pct?: number | null;
    chest_cm?: number | null;
    waist_cm?: number | null;
    arms_cm?: number | null;
    notes?: string;
  }
): Promise<PhysiqueCheckIn> {
  const active = await assertProfileExists(profileId);
  const date = input.checkin_date && isValidIsoDate(input.checkin_date) ? input.checkin_date : todayIsoDate();

  const res = await getPgPool().query(
    `INSERT INTO physique_checkins (
       id, profile_id, checkin_date, weight_kg, body_fat_pct, chest_cm, waist_cm, arms_cm, notes, created_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
    [
      `phy-${crypto.randomUUID().slice(0, 8)}`,
      active.id,
      date,
      input.weight_kg ?? null,
      input.body_fat_pct ?? null,
      input.chest_cm ?? null,
      input.waist_cm ?? null,
      input.arms_cm ?? null,
      input.notes?.trim() ?? "",
      new Date().toISOString(),
    ]
  );
  return res.rows[0] as PhysiqueCheckIn;
}

export async function deletePhysiqueCheckInPg(id: string, profileId: string): Promise<void> {
  await ensurePgSchemaAndSeed();
  await getPgPool().query("DELETE FROM physique_checkins WHERE id = $1 AND profile_id = $2", [id, profileId]);
}

export async function getFitnessOsSnapshotPg(
  requestedProfileId: string,
  requestedMonth?: string | null
): Promise<FitnessOsSnapshot> {
  const activeProfile = await assertProfileExists(requestedProfileId);
  const profileId = activeProfile.id;
  const pool = getPgPool();
  const today = todayIsoDate();
  const selectedMonth =
    requestedMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth)
      ? requestedMonth
      : today.slice(0, 7);
  const [selYear, selMonth] = selectedMonth.split("-").map(Number);
  const cutoff90 = addDaysIso(today, -90);
  const cutoff7 = addDaysIso(today, -6);

  const [
    profilesRes,
    habitsRes,
    habitLogsRes,
    settingsRes,
    mealsRes,
    mealLogsRes,
    exercisesRes,
    splitsRes,
    goalsRes,
    prsRes,
    membershipsRes,
    expensesRes,
    physiqueRes,
  ] = await Promise.all([
    pool.query("SELECT * FROM profiles ORDER BY created_at ASC"),
    pool.query("SELECT * FROM habits WHERE profile_id = $1 AND is_archived = 0 ORDER BY sort_order ASC, created_at ASC", [
      profileId,
    ]),
    pool.query(
      "SELECT habit_id, log_date FROM habit_logs WHERE profile_id = $1 AND completed = TRUE ORDER BY log_date ASC",
      [profileId]
    ),
    pool.query(
      "SELECT daily_calorie_goal, daily_protein_goal, daily_carbs_goal, daily_fat_goal FROM user_settings WHERE profile_id = $1",
      [profileId]
    ),
    pool.query("SELECT * FROM meal_templates WHERE profile_id = $1 ORDER BY is_favorite DESC, created_at ASC", [
      profileId,
    ]),
    pool.query("SELECT * FROM meal_logs WHERE profile_id = $1 AND log_date >= $2 ORDER BY created_at DESC", [
      profileId,
      cutoff7,
    ]),
    pool.query(
      "SELECT id, name, muscle_group FROM exercise_templates WHERE is_archived = 0 AND (profile_id IS NULL OR profile_id = $1)",
      [profileId]
    ),
    pool.query("SELECT * FROM weekly_split_days WHERE profile_id = $1 ORDER BY day_index ASC", [profileId]),
    pool.query("SELECT * FROM health_goals WHERE profile_id = $1 ORDER BY is_completed ASC, created_at ASC", [
      profileId,
    ]),
    pool.query("SELECT * FROM pr_benchmarks WHERE profile_id = $1 ORDER BY lift_key ASC", [profileId]),
    pool.query("SELECT * FROM memberships WHERE profile_id = $1 ORDER BY created_at ASC", [profileId]),
    pool.query("SELECT * FROM fitness_expenses WHERE profile_id = $1 ORDER BY expense_date DESC, created_at DESC LIMIT 30", [
      profileId,
    ]),
    pool.query("SELECT * FROM physique_checkins WHERE profile_id = $1 ORDER BY checkin_date DESC, created_at DESC LIMIT 30", [
      profileId,
    ]),
  ]);

  const completedByHabit: Record<string, string[]> = {};
  for (const row of habitLogsRes.rows as Array<{ habit_id: string; log_date: string }>) {
    if (!completedByHabit[row.habit_id]) completedByHabit[row.habit_id] = [];
    completedByHabit[row.habit_id].push(row.log_date);
  }

  const rawHabits = habitsRes.rows as Habit[];
  const habits: HabitWithStats[] = rawHabits.map((h) => {
    const dates = completedByHabit[h.id] ?? [];
    return {
      ...h,
      completedDates: dates.filter(
        (d) => d >= cutoff90 || d.startsWith(today.slice(0, 7)) || d.startsWith(`${selectedMonth}-`)
      ),
      stats: computeHabitStreaks(dates, today),
    };
  });

  const monthlySheet = computeMonthlySheetSummary(rawHabits, completedByHabit, selYear, selMonth);
  const heatmap30 = buildConsistencyHeatmap(rawHabits, completedByHabit, 30, today);
  const heatmap90 = buildConsistencyHeatmap(rawHabits, completedByHabit, 90, today);

  const macroTargets: MacroTargets = settingsRes.rows[0] ?? {
    daily_calorie_goal: 2800,
    daily_protein_goal: 160,
    daily_carbs_goal: 350,
    daily_fat_goal: 80,
  };

  const recentMealLogs = mealLogsRes.rows as MealLog[];
  const todayMealLogs = recentMealLogs.filter((l) => l.log_date === today);
  const todayMacroTotals = todayMealLogs.reduce(
    (acc, l) => ({
      calories: acc.calories + l.calories,
      protein_g: acc.protein_g + l.protein_g,
      carbs_g: acc.carbs_g + l.carbs_g,
      fat_g: acc.fat_g + l.fat_g,
    }),
    { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }
  );

  const weeklyMacroMap = new Map<string, { calories: number; protein_g: number; carbs_g: number; fat_g: number }>();
  for (let i = 6; i >= 0; i--) {
    weeklyMacroMap.set(addDaysIso(today, -i), { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
  }
  for (const log of recentMealLogs) {
    const bucket = weeklyMacroMap.get(log.log_date);
    if (bucket) {
      bucket.calories += log.calories;
      bucket.protein_g += log.protein_g;
      bucket.carbs_g += log.carbs_g;
      bucket.fat_g += log.fat_g;
    }
  }
  const weeklyMacroSummary = Array.from(weeklyMacroMap.entries()).map(([date, totals]) => ({
    date,
    ...totals,
  }));

  const exercises = exercisesRes.rows as Array<{ id: string; name: string; muscle_group: string }>;
  const muscleGroups = MUSCLE_GROUP_CATALOG.map((mg) => {
    const count = exercises.filter((ex) => {
      const lower = ex.name.toLowerCase();
      return (
        mg.matchKeywords.some((kw) => lower.includes(kw)) ||
        (mg.matchGroups.includes(ex.muscle_group) &&
          !["tricep", "bicep", "lower_back", "hamstring", "glutes"].includes(mg.key))
      );
    }).length;
    return {
      key: mg.key,
      name: mg.name,
      region: mg.region,
      exerciseCount: count,
    };
  });

  const weeklySplits: WeeklySplitDay[] = (
    splitsRes.rows as Array<{
      id: string;
      profile_id: string;
      day_index: number;
      day_name: string;
      split_title: string;
      exercises_json: string;
      updated_at: string;
    }>
  ).map((r) => ({
    id: r.id,
    profile_id: r.profile_id,
    day_index: r.day_index,
    day_name: r.day_name,
    split_title: r.split_title,
    exercises: JSON.parse(r.exercises_json || "[]"),
    updated_at: r.updated_at,
  }));

  return {
    todayDate: today,
    selectedMonth,
    activeProfile,
    profiles: profilesRes.rows as Profile[],
    habits,
    monthlySheet,
    heatmap30,
    heatmap90,
    macroTargets,
    todayMacroTotals,
    weeklyMacroSummary,
    meals: mealsRes.rows as MealTemplate[],
    todayMealLogs,
    muscleGroups,
    weeklySplits,
    goals: goalsRes.rows as HealthGoal[],
    prBenchmarks: prsRes.rows as PrBenchmark[],
    memberships: membershipsRes.rows as Membership[],
    expenses: expensesRes.rows as FitnessExpense[],
    physiqueCheckIns: physiqueRes.rows as PhysiqueCheckIn[],
  };
}
