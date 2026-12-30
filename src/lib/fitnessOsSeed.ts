import type { HabitColor, MealCategory } from "./fitnessOsTypes";

export const DEFAULT_PROFILES = [
  { id: "profile-karthi", name: "Karthi", avatar_emoji: "🏋️", accent_color: "emerald" },
  { id: "profile-brother", name: "Brother", avatar_emoji: "🔥", accent_color: "cyan" },
] as const;

export const STARTER_HABITS: Array<{
  key: string;
  name: string;
  icon: string;
  color: HabitColor;
  target_per_week: number;
  sort_order: number;
}> = [
  { key: "workout", name: "Daily Workout", icon: "🏋️", color: "amber", target_per_week: 6, sort_order: 0 },
  { key: "water", name: "Drink 4L Water", icon: "💧", color: "blue", target_per_week: 7, sort_order: 1 },
  { key: "macro", name: "Daily Macro", icon: "🔥", color: "orange", target_per_week: 7, sort_order: 2 },
  { key: "cardio", name: "Daily Cardio", icon: "🏃", color: "emerald", target_per_week: 5, sort_order: 3 },
  { key: "supplements", name: "Take Supplements", icon: "💊", color: "pink", target_per_week: 7, sort_order: 4 },
];

export const STARTER_MEALS: Array<{
  key: string;
  name: string;
  category: MealCategory;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  image_emoji: string;
  accent: string;
  is_favorite: boolean;
}> = [
  { key: "salmon", name: "300g Salmon Bowl", category: "Dinner", calories: 618, protein_g: 60, carbs_g: 12, fat_g: 36, image_emoji: "🐟", accent: "from-amber-500/30 to-orange-600/20", is_favorite: true },
  { key: "steak", name: "Lean Steak & Greens", category: "Dinner", calories: 580, protein_g: 54, carbs_g: 18, fat_g: 28, image_emoji: "🥩", accent: "from-rose-500/30 to-red-700/20", is_favorite: true },
  { key: "fat-loss", name: "Fat Loss Egg Plate", category: "Breakfast", calories: 420, protein_g: 34, carbs_g: 28, fat_g: 18, image_emoji: "🍳", accent: "from-yellow-500/30 to-amber-600/20", is_favorite: true },
  { key: "bulk-meal", name: "Bulk Chicken Rice Bowl", category: "Lunch", calories: 920, protein_g: 65, carbs_g: 112, fat_g: 22, image_emoji: "🍗", accent: "from-emerald-500/30 to-teal-700/20", is_favorite: true },
  { key: "ramen", name: "High-Protein Ramen", category: "Lunch", calories: 640, protein_g: 42, carbs_g: 74, fat_g: 18, image_emoji: "🍜", accent: "from-cyan-500/30 to-blue-700/20", is_favorite: true },
];

export const STARTER_WEEKLY_SPLITS: Array<{
  day_index: number;
  day_name: string;
  split_title: string;
  exercises: string[];
}> = [
  {
    day_index: 0,
    day_name: "Monday",
    split_title: "PUSH 1",
    exercises: ["Bench Press", "Incline DB Press", "Cable Fly", "Shoulder Press", "Lateral Raises"],
  },
  {
    day_index: 1,
    day_name: "Tuesday",
    split_title: "PULL 1",
    exercises: ["Lat Pulldown", "Barbell Rowing", "Seated Cable Row", "Bicep Curls", "Face Pull"],
  },
  {
    day_index: 2,
    day_name: "Wednesday",
    split_title: "LEG 1",
    exercises: ["Barbell Back Squat", "Leg Curl", "Kneeling Cable Crunch", "Leg Extension", "Romanian Deadlift"],
  },
  {
    day_index: 3,
    day_name: "Thursday",
    split_title: "PUSH 2",
    exercises: ["Incline Bench Press", "Seated DB Press", "Pec Deck Fly", "Tricep Pushdown", "Overhead Extension"],
  },
  {
    day_index: 4,
    day_name: "Friday",
    split_title: "PULL 2",
    exercises: ["Pull-Up", "Single-Arm DB Row", "Seated Cable Row", "Hammer Curl", "Rear Delt Fly"],
  },
  {
    day_index: 5,
    day_name: "Saturday",
    split_title: "LEG 2",
    exercises: ["Leg Press", "Bulgarian Split Squat", "Standing Calf Raise", "Seated Leg Curl", "Forearm Plank"],
  },
  {
    day_index: 6,
    day_name: "Sunday",
    split_title: "RECOVERY",
    exercises: ["Incline Brisk Walk", "Mobility & Stretching"],
  },
];

export const STARTER_GOALS: Array<{
  key: string;
  title: string;
  start_value: number;
  current_value: number;
  target_value: number;
  unit: string;
  days_offset: number;
}> = [
  { key: "cardio", title: "Daily Cardio", start_value: 10, current_value: 50, target_value: 100, unit: "km", days_offset: 30 },
  { key: "bench", title: "Bench Press", start_value: 60, current_value: 90, target_value: 120, unit: "kg", days_offset: 60 },
  { key: "weight", title: "Gain 5Kg Weight", start_value: 62, current_value: 65, target_value: 67, unit: "kg", days_offset: 45 },
  { key: "macro", title: "Track Macro for 30 days", start_value: 0, current_value: 14, target_value: 30, unit: "days", days_offset: 16 },
  { key: "bodyfat", title: "Achieve 12% Body Fat", start_value: 18, current_value: 15, target_value: 12, unit: "%", days_offset: 75 },
];

export const STARTER_PRS: Array<{
  lift_key: "bench" | "squat" | "deadlift";
  label: string;
  current_kg: number;
  target_kg: number;
}> = [
  { lift_key: "bench", label: "Bench Press", current_kg: 90, target_kg: 120 },
  { lift_key: "squat", label: "Squat", current_kg: 140, target_kg: 200 },
  { lift_key: "deadlift", label: "Deadlift", current_kg: 160, target_kg: 240 },
];

export const MUSCLE_GROUP_CATALOG: Array<{
  key: string;
  name: string;
  region: "Upper Body" | "Lower Body";
  matchGroups: string[];
  matchKeywords: string[];
}> = [
  { key: "chest", name: "Chest", region: "Upper Body", matchGroups: ["Chest"], matchKeywords: ["bench", "chest", "pec", "push-up", "dip", "fly"] },
  { key: "shoulders", name: "Shoulders", region: "Upper Body", matchGroups: ["Shoulders"], matchKeywords: ["shoulder", "ohp", "lateral", "delt", "overhead"] },
  { key: "tricep", name: "Tricep", region: "Upper Body", matchGroups: ["Arms"], matchKeywords: ["tricep", "skullcrusher", "dip"] },
  { key: "back", name: "Back", region: "Upper Body", matchGroups: ["Back"], matchKeywords: ["pull-up", "pulldown", "row", "face pull"] },
  { key: "lower_back", name: "Lower Back", region: "Upper Body", matchGroups: ["Back"], matchKeywords: ["deadlift", "good morning", "hyperextension"] },
  { key: "bicep", name: "Bicep", region: "Upper Body", matchGroups: ["Arms"], matchKeywords: ["curl", "bicep"] },
  { key: "abs", name: "Abs", region: "Upper Body", matchGroups: ["Core"], matchKeywords: ["plank", "crunch", "leg raise", "ab"] },
  { key: "quads", name: "Quads", region: "Lower Body", matchGroups: ["Legs"], matchKeywords: ["squat", "leg press", "extension", "lunge"] },
  { key: "hamstring", name: "Hamstring", region: "Lower Body", matchGroups: ["Legs"], matchKeywords: ["romanian", "leg curl", "rdl"] },
  { key: "glutes", name: "Glutes", region: "Lower Body", matchGroups: ["Legs", "Full Body"], matchKeywords: ["squat", "deadlift", "split squat", "swing", "hip"] },
];
