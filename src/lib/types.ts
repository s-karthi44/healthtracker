export type WeightUnit = "kg" | "lbs";
export type DistanceUnit = "km" | "mi";
export type ExerciseType =
  | "weight_reps"
  | "bodyweight_reps"
  | "duration"
  | "distance_duration";
export type SetType = "warmup" | "normal" | "dropset" | "failure";

export type MuscleGroup =
  | "Chest"
  | "Back"
  | "Legs"
  | "Shoulders"
  | "Arms"
  | "Core"
  | "Full Body"
  | "Cardio";

export type Equipment =
  | "Barbell"
  | "Dumbbell"
  | "Machine"
  | "Cable"
  | "Bodyweight"
  | "Kettlebell"
  | "Cardio"
  | "Other";

export interface UserSettings {
  id: 1;
  weight_unit: WeightUnit;
  distance_unit: DistanceUnit;
  daily_step_goal: number;
  daily_water_ml_goal: number;
  sleep_hours_goal: number;
  weekly_workout_goal: number;
  daily_calorie_goal: number;
  daily_protein_goal: number;
  updated_at: string;
}

export interface ExerciseTemplate {
  id: string;
  name: string;
  muscle_group: MuscleGroup;
  equipment: Equipment;
  exercise_type: ExerciseType;
  instructions: string;
  notes: string;
  is_custom: number;
  is_archived: number;
  created_at: string;
}

export interface RoutineFolder {
  id: string;
  name: string;
  sort_order: number;
  created_at: string;
}

export interface RoutineExercise {
  id: string;
  routine_id: string;
  exercise_id: string;
  exercise_name?: string;
  muscle_group?: MuscleGroup;
  equipment?: Equipment;
  exercise_type?: ExerciseType;
  sort_order: number;
  rest_seconds: number;
  target_sets: number;
  target_reps: number | null;
  target_weight_kg: number | null;
  notes: string;
}

export interface Routine {
  id: string;
  folder_id: string | null;
  name: string;
  notes: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  exercises?: RoutineExercise[];
}

export interface WorkoutSet {
  id: string;
  workout_exercise_id: string;
  set_order: number;
  set_type: SetType;
  weight_kg: number | null;
  reps: number | null;
  duration_seconds: number | null;
  distance_meters: number | null;
  rpe: number | null;
  is_completed: number;
  is_pr: number;
}

export interface WorkoutExercise {
  id: string;
  workout_id: string;
  exercise_id: string;
  exercise_name?: string;
  muscle_group?: MuscleGroup;
  equipment?: Equipment;
  exercise_type?: ExerciseType;
  sort_order: number;
  notes: string;
  sets: WorkoutSet[];
}

export interface Workout {
  id: string;
  routine_id: string | null;
  title: string;
  notes: string;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  total_volume_kg: number;
  created_at: string;
  exercises?: WorkoutExercise[];
  exercise_count?: number;
  set_count?: number;
  pr_count?: number;
}

export interface SleepLog {
  id: string;
  date: string;
  bedtime: string;
  wake_time: string;
  duration_minutes: number;
  rem_minutes: number | null;
  deep_minutes: number | null;
  light_minutes: number | null;
  awake_minutes: number | null;
  score: number;
  notes: string;
  created_at: string;
}

export interface DailyHealthLog {
  id: string;
  date: string;
  weight_kg: number | null;
  resting_hr: number | null;
  hrv_ms: number | null;
  spo2_pct: number | null;
  breathing_rate: number | null;
  steps: number | null;
  water_ml: number | null;
  calories: number | null;
  protein_g: number | null;
  cardio_load: number | null;
  energy_score: number | null;
  notes: string;
  updated_at: string;
}

export interface CoachMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode: "local" | "gemini";
  created_at: string;
}

export interface CoachInsight {
  id: string;
  level: "info" | "positive" | "caution";
  title: string;
  detail: string;
}

export interface ReadinessSummary {
  score: number;
  label: "Peak" | "Ready" | "Moderate" | "Recover";
  factors: string[];
}

export interface DashboardSummary {
  todayDate: string;
  settings: UserSettings;
  readiness: ReadinessSummary;
  todayHealth: DailyHealthLog | null;
  latestSleep: SleepLog | null;
  weeklyWorkouts: number;
  recentWorkouts: Workout[];
  proactiveInsights: CoachInsight[];
}

export interface BackupPayload {
  schema_version: 1;
  exported_at: string;
  app: "PulseLift";
  user_settings: UserSettings;
  exercise_templates: ExerciseTemplate[];
  routine_folders: RoutineFolder[];
  routines: Omit<Routine, "exercises">[];
  routine_exercises: RoutineExercise[];
  workouts: Omit<Workout, "exercises" | "exercise_count" | "set_count" | "pr_count">[];
  workout_exercises: Omit<WorkoutExercise, "sets" | "exercise_name" | "muscle_group" | "equipment" | "exercise_type">[];
  workout_sets: WorkoutSet[];
  sleep_logs: SleepLog[];
  daily_health_logs: DailyHealthLog[];
  coach_messages: CoachMessage[];
}
