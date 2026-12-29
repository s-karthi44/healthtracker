import type { DatabaseSync } from "node:sqlite";
import { SEED_EXERCISES, STARTER_FOLDER, STARTER_ROUTINES } from "./seedData";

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
    db.prepare("INSERT INTO routine_folders (id, name, sort_order, created_at) VALUES (?, ?, ?, ?)").run(
      STARTER_FOLDER.id,
      STARTER_FOLDER.name,
      STARTER_FOLDER.sort_order,
      now
    );

    const insertRoutine = db.prepare(
      "INSERT INTO routines (id, folder_id, name, notes, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    const insertRe = db.prepare(
      "INSERT INTO routine_exercises (id, routine_id, exercise_id, sort_order, rest_seconds, target_sets, target_reps, target_weight_kg, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '')"
    );

    for (const r of STARTER_ROUTINES) {
      insertRoutine.run(r.id, STARTER_FOLDER.id, r.name, r.notes, r.sort_order, now, now);
      r.items.forEach((item, idx) => {
        insertRe.run(item.id, r.id, item.exercise_id, idx, item.rest, item.sets, item.reps, item.weight);
      });
    }
  }
}
