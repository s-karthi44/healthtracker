export type HabitColor = "amber" | "blue" | "orange" | "emerald" | "pink" | "violet" | "cyan";

export interface Profile {
  id: string;
  name: string;
  avatar_emoji: string;
  accent_color: string;
  created_at: string;
}

export interface Habit {
  id: string;
  profile_id: string;
  name: string;
  icon: string;
  color: HabitColor;
  target_per_week: number;
  sort_order: number;
  is_archived: number;
  created_at: string;
}

export interface HabitLog {
  id: string;
  habit_id: string;
  profile_id: string;
  log_date: string; // YYYY-MM-DD
  completed: boolean;
  created_at: string;
}

export interface HabitStats {
  currentStreak: number;
  bestStreak: number;
  completedToday: boolean;
  monthCount: number;
  monthTarget: number;
  yearCount: number;
  completionRate30d: number;
  completionRate90d: number;
}

export interface HabitWithStats extends Habit {
  completedDates: string[];
  stats: HabitStats;
}

export interface HeatmapDayCell {
  date: string;
  completedCount: number;
  totalHabits: number;
  ratio: number; // 0..1
  level: 0 | 1 | 2 | 3 | 4;
}

export interface ConsistencyHeatmap {
  days: number;
  cells: HeatmapDayCell[];
  totalCompletions: number;
  averageRate: number;
}

export type MealCategory = "Breakfast" | "Lunch" | "Snack" | "Dinner";

export interface MealTemplate {
  id: string;
  profile_id: string;
  name: string;
  category: MealCategory;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  image_emoji: string;
  accent: string;
  is_favorite: boolean;
  created_at: string;
}

export interface MealLog {
  id: string;
  profile_id: string;
  meal_id: string | null;
  name: string;
  category: MealCategory;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  log_date: string;
  created_at: string;
}

export interface MacroTargets {
  daily_calorie_goal: number;
  daily_protein_goal: number;
  daily_carbs_goal: number;
  daily_fat_goal: number;
}

export interface WeeklySplitDay {
  id: string;
  profile_id: string;
  day_index: number; // 0 = Monday .. 6 = Sunday
  day_name: string;
  split_title: string;
  exercises: string[];
  updated_at: string;
}

export interface HealthGoal {
  id: string;
  profile_id: string;
  title: string;
  start_value: number;
  current_value: number;
  target_value: number;
  unit: string;
  deadline_date: string | null;
  is_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface PrBenchmark {
  id: string;
  profile_id: string;
  lift_key: "bench" | "squat" | "deadlift";
  label: string;
  current_kg: number;
  target_kg: number;
  updated_at: string;
}

export interface Membership {
  id: string;
  profile_id: string;
  name: string;
  status: "Active" | "Paused" | "Expired";
  billing_cycle: "Monthly" | "Quarterly" | "Yearly";
  fee_amount: number;
  next_payment_date: string;
  created_at: string;
}

export interface FitnessExpense {
  id: string;
  profile_id: string;
  title: string;
  category: "Gym" | "Supplements" | "Gear" | "Food" | "Other";
  amount: number;
  expense_date: string;
  notes: string;
  created_at: string;
}

export interface PhysiqueCheckIn {
  id: string;
  profile_id: string;
  checkin_date: string;
  weight_kg: number | null;
  body_fat_pct: number | null;
  chest_cm: number | null;
  waist_cm: number | null;
  arms_cm: number | null;
  notes: string;
  created_at: string;
}

export interface MuscleGroupSummary {
  key: string;
  name: string;
  region: "Upper Body" | "Lower Body";
  exerciseCount: number;
}

export interface FitnessOsSnapshot {
  todayDate: string;
  activeProfile: Profile;
  profiles: Profile[];
  habits: HabitWithStats[];
  heatmap30: ConsistencyHeatmap;
  heatmap90: ConsistencyHeatmap;
  macroTargets: MacroTargets;
  todayMacroTotals: {
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
  };
  weeklyMacroSummary: Array<{
    date: string;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
  }>;
  meals: MealTemplate[];
  todayMealLogs: MealLog[];
  muscleGroups: MuscleGroupSummary[];
  weeklySplits: WeeklySplitDay[];
  goals: HealthGoal[];
  prBenchmarks: PrBenchmark[];
  memberships: Membership[];
  expenses: FitnessExpense[];
  physiqueCheckIns: PhysiqueCheckIn[];
}
