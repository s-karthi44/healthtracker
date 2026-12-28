import type { DatabaseSync } from "node:sqlite";
import type { Equipment, ExerciseType, MuscleGroup } from "./types";

interface SeedExercise {
  id: string;
  name: string;
  muscle_group: MuscleGroup;
  equipment: Equipment;
  exercise_type: ExerciseType;
  instructions: string;
}

const SEED_EXERCISES: SeedExercise[] = [
  // Chest
  { id: "ex-bench-press", name: "Barbell Bench Press", muscle_group: "Chest", equipment: "Barbell", exercise_type: "weight_reps", instructions: "Retract shoulder blades, lower bar to mid-chest with control, drive feet into floor." },
  { id: "ex-incline-db-press", name: "Incline Dumbbell Press", muscle_group: "Chest", equipment: "Dumbbell", exercise_type: "weight_reps", instructions: "Set bench to 30 degrees, control eccentric to upper chest, press cleanly." },
  { id: "ex-cable-fly", name: "Cable Chest Fly", muscle_group: "Chest", equipment: "Cable", exercise_type: "weight_reps", instructions: "Maintain slight elbow bend and squeeze pectorals at midline." },
  { id: "ex-push-up", name: "Push-Up", muscle_group: "Chest", equipment: "Bodyweight", exercise_type: "bodyweight_reps", instructions: "Keep rigid plank alignment, lower chest near floor, press back up." },
  { id: "ex-chest-dip", name: "Weighted Dip", muscle_group: "Chest", equipment: "Bodyweight", exercise_type: "bodyweight_reps", instructions: "Lean slightly forward to bias chest, descend to parallel." },
  { id: "ex-pec-deck", name: "Pec Deck Machine", muscle_group: "Chest", equipment: "Machine", exercise_type: "weight_reps", instructions: "Keep shoulders depressed and pause briefly at peak contraction." },

  // Back
  { id: "ex-deadlift", name: "Conventional Deadlift", muscle_group: "Back", equipment: "Barbell", exercise_type: "weight_reps", instructions: "Brace core, pull slack out of bar, push the floor away." },
  { id: "ex-pull-up", name: "Pull-Up", muscle_group: "Back", equipment: "Bodyweight", exercise_type: "bodyweight_reps", instructions: "Start from dead hang, drive elbows down toward hips until chin clears bar." },
  { id: "ex-barbell-row", name: "Bent-Over Barbell Row", muscle_group: "Back", equipment: "Barbell", exercise_type: "weight_reps", instructions: "Hinge at 45 degrees, pull bar toward lower ribs." },
  { id: "ex-lat-pulldown", name: "Lat Pulldown", muscle_group: "Back", equipment: "Cable", exercise_type: "weight_reps", instructions: "Pull bar to upper chest while keeping torso steady." },
  { id: "ex-seated-cable-row", name: "Seated Cable Row", muscle_group: "Back", equipment: "Cable", exercise_type: "weight_reps", instructions: "Squeeze shoulder blades together without excessive torso swing." },
  { id: "ex-db-row", name: "Single-Arm Dumbbell Row", muscle_group: "Back", equipment: "Dumbbell", exercise_type: "weight_reps", instructions: "Pull dumbbell toward hip with full stretch at bottom." },
  { id: "ex-face-pull", name: "Cable Face Pull", muscle_group: "Back", equipment: "Cable", exercise_type: "weight_reps", instructions: "Pull rope toward forehead with external shoulder rotation." },

  // Legs
  { id: "ex-squat", name: "Barbell Back Squat", muscle_group: "Legs", equipment: "Barbell", exercise_type: "weight_reps", instructions: "Brace deeply, sit hips back and down to parallel, drive knees out." },
  { id: "ex-rdl", name: "Romanian Deadlift", muscle_group: "Legs", equipment: "Barbell", exercise_type: "weight_reps", instructions: "Keep bar close to thighs, hinge hips back until deep hamstring stretch." },
  { id: "ex-leg-press", name: "Leg Press", muscle_group: "Legs", equipment: "Machine", exercise_type: "weight_reps", instructions: "Control descent without lifting lower back off pad." },
  { id: "ex-bulgarian-split", name: "Bulgarian Split Squat", muscle_group: "Legs", equipment: "Dumbbell", exercise_type: "weight_reps", instructions: "Keep front shin stable and descend vertically." },
  { id: "ex-leg-curl", name: "Seated Leg Curl", muscle_group: "Legs", equipment: "Machine", exercise_type: "weight_reps", instructions: "Curl smoothly and control the eccentric return." },
  { id: "ex-leg-extension", name: "Leg Extension", muscle_group: "Legs", equipment: "Machine", exercise_type: "weight_reps", instructions: "Pause briefly at top lockout for quad squeeze." },
  { id: "ex-calf-raise", name: "Standing Calf Raise", muscle_group: "Legs", equipment: "Machine", exercise_type: "weight_reps", instructions: "Full stretch at bottom for 1 second, drive up onto big toe." },
  { id: "ex-goblet-squat", name: "Goblet Squat", muscle_group: "Legs", equipment: "Kettlebell", exercise_type: "weight_reps", instructions: "Hold kettlebell at chest, drop elbows inside knees." },

  // Shoulders
  { id: "ex-ohp", name: "Overhead Barbell Press", muscle_group: "Shoulders", equipment: "Barbell", exercise_type: "weight_reps", instructions: "Squeeze glutes and core, press overhead in a straight vertical path." },
  { id: "ex-db-shoulder-press", name: "Seated Dumbbell Shoulder Press", muscle_group: "Shoulders", equipment: "Dumbbell", exercise_type: "weight_reps", instructions: "Press dumbbells smoothly overhead without flaring ribs." },
  { id: "ex-lateral-raise", name: "Dumbbell Lateral Raise", muscle_group: "Shoulders", equipment: "Dumbbell", exercise_type: "weight_reps", instructions: "Raise arms out in scapular plane to shoulder height." },
  { id: "ex-cable-lateral", name: "Cable Lateral Raise", muscle_group: "Shoulders", equipment: "Cable", exercise_type: "weight_reps", instructions: "Constant tension across full abduction range." },
  { id: "ex-rear-delt-fly", name: "Rear Delt Machine Fly", muscle_group: "Shoulders", equipment: "Machine", exercise_type: "weight_reps", instructions: "Sweep arms back with soft elbows to isolate rear delts." },

  // Arms
  { id: "ex-barbell-curl", name: "Barbell Bicep Curl", muscle_group: "Arms", equipment: "Barbell", exercise_type: "weight_reps", instructions: "Keep elbows pinned at sides and avoid swinging." },
  { id: "ex-incline-db-curl", name: "Incline Dumbbell Curl", muscle_group: "Arms", equipment: "Dumbbell", exercise_type: "weight_reps", instructions: "Let arms hang behind torso for full bicep stretch." },
  { id: "ex-hammer-curl", name: "Hammer Curl", muscle_group: "Arms", equipment: "Dumbbell", exercise_type: "weight_reps", instructions: "Neutral grip targeting brachialis and forearms." },
  { id: "ex-tricep-pushdown", name: "Cable Tricep Pushdown", muscle_group: "Arms", equipment: "Cable", exercise_type: "weight_reps", instructions: "Lock elbows at ribs and extend fully." },
  { id: "ex-overhead-tricep", name: "Overhead Cable Tricep Extension", muscle_group: "Arms", equipment: "Cable", exercise_type: "weight_reps", instructions: "Stretch long head of triceps behind head before extending." },
  { id: "ex-skullcrusher", name: "EZ-Bar Skullcrusher", muscle_group: "Arms", equipment: "Barbell", exercise_type: "weight_reps", instructions: "Lower bar behind forehead for maximal stretch." },

  // Core
  { id: "ex-plank", name: "Forearm Plank", muscle_group: "Core", equipment: "Bodyweight", exercise_type: "duration", instructions: "Posterior pelvic tilt, brace abs and glutes, breathe steadily." },
  { id: "ex-side-plank", name: "Side Plank", muscle_group: "Core", equipment: "Bodyweight", exercise_type: "duration", instructions: "Keep hips stacked and elevated." },
  { id: "ex-hanging-leg-raise", name: "Hanging Leg Raise", muscle_group: "Core", equipment: "Bodyweight", exercise_type: "bodyweight_reps", instructions: "Curl pelvis up rather than just swinging legs." },
  { id: "ex-cable-crunch", name: "Kneeling Cable Crunch", muscle_group: "Core", equipment: "Cable", exercise_type: "weight_reps", instructions: "Flex thoracic spine toward pelvis while keeping hips fixed." },
  { id: "ex-ab-wheel", name: "Ab Wheel Rollout", muscle_group: "Core", equipment: "Other", exercise_type: "bodyweight_reps", instructions: "Keep ribs tucked and avoid lower-back arch." },

  // Full Body
  { id: "ex-kb-swing", name: "Kettlebell Swing", muscle_group: "Full Body", equipment: "Kettlebell", exercise_type: "weight_reps", instructions: "Explosive hip hinge, float bell to chest height." },
  { id: "ex-farmers-walk", name: "Farmer's Carry", muscle_group: "Full Body", equipment: "Dumbbell", exercise_type: "duration", instructions: "Brace trunk tall and walk with controlled steps." },

  // Cardio
  { id: "ex-outdoor-run", name: "Outdoor / Treadmill Run", muscle_group: "Cardio", equipment: "Cardio", exercise_type: "distance_duration", instructions: "Track steady-state or interval distance and duration." },
  { id: "ex-cycling", name: "Indoor Cycling", muscle_group: "Cardio", equipment: "Cardio", exercise_type: "distance_duration", instructions: "Maintain smooth cadence and target heart rate zone." },
  { id: "ex-rowing", name: "Rowing Ergometer", muscle_group: "Cardio", equipment: "Cardio", exercise_type: "distance_duration", instructions: "Drive with legs first, then hinge back and pull." },
  { id: "ex-jump-rope", name: "Jump Rope", muscle_group: "Cardio", equipment: "Other", exercise_type: "duration", instructions: "Light on balls of feet with relaxed wrists." },
  { id: "ex-walk", name: "Incline Brisk Walk", muscle_group: "Cardio", equipment: "Cardio", exercise_type: "distance_duration", instructions: "Zone 2 aerobic pace." },
];

export function seedDatabaseIfEmpty(db: DatabaseSync): void {
  const now = new Date().toISOString();

  const settingsRow = db.prepare("SELECT id FROM user_settings WHERE id = 1").get();
  if (!settingsRow) {
    db.prepare(
      `INSERT INTO user_settings (
        id, weight_unit, distance_unit, daily_step_goal, daily_water_ml_goal,
        sleep_hours_goal, weekly_workout_goal, daily_calorie_goal, daily_protein_goal, updated_at
      ) VALUES (1, 'kg', 'km', 8000, 2500, 8, 4, 2200, 150, ?)`
    ).run(now);
  }

  const exCount = (db.prepare("SELECT COUNT(*) as c FROM exercise_templates").get() as { c: number }).c;
  if (exCount === 0) {
    const insertEx = db.prepare(
      `INSERT INTO exercise_templates (
        id, name, muscle_group, equipment, exercise_type, instructions, notes, is_custom, is_archived, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, '', 0, 0, ?)`
    );
    for (const ex of SEED_EXERCISES) {
      insertEx.run(ex.id, ex.name, ex.muscle_group, ex.equipment, ex.exercise_type, ex.instructions, now);
    }
  }

  const folderCount = (db.prepare("SELECT COUNT(*) as c FROM routine_folders").get() as { c: number }).c;
  const routineCount = (db.prepare("SELECT COUNT(*) as c FROM routines").get() as { c: number }).c;

  if (folderCount === 0 && routineCount === 0) {
    const folderId = "folder-ppl-starter";
    db.prepare("INSERT INTO routine_folders (id, name, sort_order, created_at) VALUES (?, ?, 0, ?)").run(
      folderId,
      "Strength Split",
      now
    );

    const starterRoutines = [
      {
        id: "routine-push-day",
        name: "Push Day",
        notes: "Chest, shoulders, and triceps compound-first session.",
        sort_order: 0,
        items: [
          { id: "re-push-1", exercise_id: "ex-bench-press", rest: 120, sets: 4, reps: 8, weight: 60 },
          { id: "re-push-2", exercise_id: "ex-incline-db-press", rest: 90, sets: 3, reps: 10, weight: 22 },
          { id: "re-push-3", exercise_id: "ex-ohp", rest: 120, sets: 3, reps: 8, weight: 40 },
          { id: "re-push-4", exercise_id: "ex-lateral-raise", rest: 60, sets: 3, reps: 15, weight: 10 },
          { id: "re-push-5", exercise_id: "ex-tricep-pushdown", rest: 60, sets: 3, reps: 12, weight: 25 },
        ],
      },
      {
        id: "routine-pull-day",
        name: "Pull Day",
        notes: "Upper back, lats, rear delts, and biceps.",
        sort_order: 1,
        items: [
          { id: "re-pull-1", exercise_id: "ex-pull-up", rest: 120, sets: 3, reps: 8, weight: 0 },
          { id: "re-pull-2", exercise_id: "ex-barbell-row", rest: 120, sets: 4, reps: 8, weight: 60 },
          { id: "re-pull-3", exercise_id: "ex-seated-cable-row", rest: 90, sets: 3, reps: 12, weight: 50 },
          { id: "re-pull-4", exercise_id: "ex-face-pull", rest: 60, sets: 3, reps: 15, weight: 20 },
          { id: "re-pull-5", exercise_id: "ex-hammer-curl", rest: 60, sets: 3, reps: 12, weight: 14 },
        ],
      },
      {
        id: "routine-leg-day",
        name: "Leg Day",
        notes: "Quads, hamstrings, calves, and core stability.",
        sort_order: 2,
        items: [
          { id: "re-leg-1", exercise_id: "ex-squat", rest: 150, sets: 4, reps: 6, weight: 80 },
          { id: "re-leg-2", exercise_id: "ex-rdl", rest: 120, sets: 3, reps: 8, weight: 70 },
          { id: "re-leg-3", exercise_id: "ex-leg-press", rest: 90, sets: 3, reps: 12, weight: 120 },
          { id: "re-leg-4", exercise_id: "ex-leg-curl", rest: 60, sets: 3, reps: 12, weight: 40 },
          { id: "re-leg-5", exercise_id: "ex-plank", rest: 60, sets: 3, reps: null, weight: null },
        ],
      },
    ];

    const insertRoutine = db.prepare(
      "INSERT INTO routines (id, folder_id, name, notes, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    const insertRe = db.prepare(
      "INSERT INTO routine_exercises (id, routine_id, exercise_id, sort_order, rest_seconds, target_sets, target_reps, target_weight_kg, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '')"
    );

    for (const r of starterRoutines) {
      insertRoutine.run(r.id, folderId, r.name, r.notes, r.sort_order, now, now);
      r.items.forEach((item, idx) => {
        insertRe.run(item.id, r.id, item.exercise_id, idx, item.rest, item.sets, item.reps, item.weight);
      });
    }
  }
}
