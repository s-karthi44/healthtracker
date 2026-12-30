export type HabitColor = "amber" | "blue" | "orange" | "emerald" | "pink" | "violet" | "cyan";

export interface Profile {
  id: string;
  name: string;
  avatar_emoji: string;
  accent_color: string;
  affirmation_quote?: string;
  created_at: string;
}

export interface Habit {
  id: string;
  profile_id: string;
  name: string;
  icon: string;
  color: HabitColor;
  target_per_week: number;
  monthly_goal?: number | null;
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

export interface MonthlyWeekStat {
  weekNumber: number;
  label: string;
  startDay: number;
  endDay: number;
  completedCount: number;
  possibleCount: number;
  pct: number;
}

export interface MonthlyDailyStat {
  day: number;
  date: string;
  dowLabel: string;
  weekNumber: number;
  completedCount: number;
  totalHabits: number;
  pct: number;
}

export interface MonthlyHabitRowSummary {
  habitId: string;
  name: string;
  icon: string;
  color: HabitColor;
  goal: number;
  completedCount: number;
  percentage: number;
  longestStreakInMonth: number;
  days: Array<{ day: number; date: string; completed: boolean }>;
}

export interface MonthlySheetSummary {
  year: number;
  month: number; // 1..12
  monthIso: string; // YYYY-MM
  daysInMonth: number;
  totalCompleted: number;
  totalGoal: number;
  overallPct: number;
  over100Count: number;
  weeks: MonthlyWeekStat[];
  dailyStats: MonthlyDailyStat[];
  rows: MonthlyHabitRowSummary[];
  topHabits: Array<{ habitId: string; name: string; icon: string; percentage: number; completedCount: number; goal: number }>;
}

export interface FitnessOsSnapshot {
  todayDate: string;
  selectedMonth: string; // YYYY-MM
  activeProfile: Profile;
  profiles: Profile[];
  habits: HabitWithStats[];
  monthlySheet: MonthlySheetSummary;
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
