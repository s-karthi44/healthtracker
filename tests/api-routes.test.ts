import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resetDbForTests } from "@/lib/db";
import { todayIsoDate } from "@/lib/units";

import { GET as getDashboard } from "@/app/api/dashboard/route";
import { GET as getExercises, POST as createExercise } from "@/app/api/exercises/route";
import {
  GET as getExerciseDetail,
  PATCH as updateExercise,
  DELETE as deleteExercise,
} from "@/app/api/exercises/[id]/route";
import { GET as getRoutines, POST as createRoutine } from "@/app/api/routines/route";
import { POST as createFolder } from "@/app/api/routines/folders/route";
import {
  GET as getRoutineDetail,
  POST as duplicateRoutine,
  DELETE as deleteRoutine,
} from "@/app/api/routines/[id]/route";
import { GET as getWorkouts, POST as createWorkout } from "@/app/api/workouts/route";
import { GET as getWorkoutDetail, DELETE as deleteWorkout } from "@/app/api/workouts/[id]/route";
import { GET as getSleep, POST as createSleep, DELETE as deleteSleep } from "@/app/api/sleep/route";
import { GET as getHealth, PUT as upsertHealth } from "@/app/api/health/route";
import { GET as getCoach, POST as postCoach } from "@/app/api/coach/route";
import { GET as getSettings, PATCH as updateSettings } from "@/app/api/settings/route";
import { GET as exportData } from "@/app/api/export/route";
import { POST as importData } from "@/app/api/import/route";

let tempDir: string;
let dbPath: string;
let originalKey: string | undefined;

beforeEach(() => {
  originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "super-secret-test-key";
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pulselift-api-"));
  dbPath = path.join(tempDir, "api.db");
  process.env.PULSE_DB_PATH = dbPath;
  resetDbForTests(dbPath);
});

afterEach(() => {
  resetDbForTests();
  delete process.env.PULSE_DB_PATH;
  if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalKey;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function jsonReq(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("REST API integration", () => {
  it("manages exercises: create, update notes, hard delete unused, archive when referenced", async () => {
    const unusedRes = await createExercise(
      jsonReq("http://localhost/api/exercises", "POST", {
        name: "Temp Unused Fly",
        muscle_group: "Chest",
        equipment: "Cable",
        exercise_type: "weight_reps",
      })
    );
    expect(unusedRes.status).toBe(201);
    const unusedEx = (await unusedRes.json()).exercise;

    const delUnused = await deleteExercise(new Request("http://localhost"), {
      params: Promise.resolve({ id: unusedEx.id }),
    });
    expect(delUnused.status).toBe(200);
    expect((await delUnused.json()).archived).toBe(false);

    // Create used custom exercise
    const usedRes = await createExercise(
      jsonReq("http://localhost/api/exercises", "POST", {
        name: "Custom Zercher Squat",
        muscle_group: "Legs",
        equipment: "Barbell",
        exercise_type: "weight_reps",
      })
    );
    const usedEx = (await usedRes.json()).exercise;

    await updateExercise(
      jsonReq("http://localhost", "PATCH", { notes: "Keep elbows high" }),
      { params: Promise.resolve({ id: usedEx.id }) }
    );

    const workoutRes = await createWorkout(
      jsonReq("http://localhost/api/workouts", "POST", {
        title: "Leg Session",
        started_at: "2026-12-28T10:00:00Z",
        ended_at: "2026-12-28T10:45:00Z",
        exercises: [
          {
            exercise_id: usedEx.id,
            sets: [{ set_type: "normal", weight_kg: 100, reps: 5, is_completed: true }],
          },
        ],
      })
    );
    expect(workoutRes.status).toBe(201);

    // Deleting referenced exercise archives instead of hard-deleting
    const delUsed = await deleteExercise(new Request("http://localhost"), {
      params: Promise.resolve({ id: usedEx.id }),
    });
    expect(delUsed.status).toBe(200);
    expect((await delUsed.json()).archived).toBe(true);

    // Active picker omits archived exercises, but detail & workout history retain it
    const activeList = await (await getExercises(new Request("http://localhost/api/exercises"))).json();
    expect(activeList.exercises.some((e: { id: string }) => e.id === usedEx.id)).toBe(false);

    const detail = await (
      await getExerciseDetail(new Request("http://localhost"), { params: Promise.resolve({ id: usedEx.id }) })
    ).json();
    expect(detail.exercise.name).toBe("Custom Zercher Squat");
    expect(detail.stats.history.length).toBe(1);
  });

  it("manages folders, routines, workouts, PRs, sleep, vitals, settings, coach, and backup", async () => {
    // Folders & routines
    const folderRes = await createFolder(
      jsonReq("http://localhost/api/routines/folders", "POST", { name: "Hypertrophy" })
    );
    expect(folderRes.status).toBe(201);
    const folder = (await folderRes.json()).folder;

    const rRes = await createRoutine(
      jsonReq("http://localhost/api/routines", "POST", {
        name: "Upper A",
        folder_id: folder.id,
        exercises: [{ exercise_id: "ex-bench-press", rest_seconds: 120, target_sets: 3, target_reps: 8, target_weight_kg: 70 }],
      })
    );
    expect(rRes.status).toBe(201);
    const routine = (await rRes.json()).routine;

    const dupRes = await duplicateRoutine(new Request("http://localhost", { method: "POST" }), {
      params: Promise.resolve({ id: routine.id }),
    });
    expect(dupRes.status).toBe(201);
    const dupRoutine = (await dupRes.json()).routine;
    expect(dupRoutine.name).toContain("Copy");

    const routinesPayload = await (await getRoutines(new Request("http://localhost/api/routines"))).json();
    expect(routinesPayload.routines.length).toBeGreaterThanOrEqual(5);

    const fetchedRoutine = await getRoutineDetail(new Request("http://localhost"), {
      params: Promise.resolve({ id: routine.id }),
    });
    expect(fetchedRoutine.status).toBe(200);

    await deleteRoutine(new Request("http://localhost", { method: "DELETE" }), {
      params: Promise.resolve({ id: dupRoutine.id }),
    });

    // Workouts & PR recomputation
    const w1Res = await createWorkout(
      jsonReq("http://localhost/api/workouts", "POST", {
        routine_id: routine.id,
        title: "Upper A #1",
        started_at: "2026-12-26T09:00:00Z",
        ended_at: "2026-12-26T09:50:00Z",
        exercises: [{ exercise_id: "ex-bench-press", sets: [{ set_type: "normal", weight_kg: 80, reps: 5, is_completed: true }] }],
      })
    );
    const w1 = (await w1Res.json()).workout;

    const w2Res = await createWorkout(
      jsonReq("http://localhost/api/workouts", "POST", {
        title: "Upper A #2",
        started_at: "2026-12-28T09:00:00Z",
        ended_at: "2026-12-28T09:50:00Z",
        exercises: [{ exercise_id: "ex-bench-press", sets: [{ set_type: "normal", weight_kg: 90, reps: 5, is_completed: true }] }],
      })
    );
    const w2 = (await w2Res.json()).workout;
    expect(w2.pr_count).toBe(1);

    await deleteWorkout(new Request("http://localhost", { method: "DELETE" }), {
      params: Promise.resolve({ id: w2.id }),
    });

    const w1After = await (
      await getWorkoutDetail(new Request("http://localhost"), { params: Promise.resolve({ id: w1.id }) })
    ).json();
    expect(w1After.workout.exercises[0].sets[0].is_pr).toBe(1);

    const allWorkouts = await (await getWorkouts(new Request("http://localhost/api/workouts"))).json();
    expect(allWorkouts.workouts.length).toBe(1);

    const today = todayIsoDate();
    // Sleep & Health
    const sleepRes = await createSleep(
      jsonReq("http://localhost/api/sleep", "POST", {
        date: today,
        bedtime: "23:15",
        wake_time: "07:00",
        rem_minutes: 90,
        deep_minutes: 85,
      })
    );
    expect(sleepRes.status).toBe(201);
    const sleepData = await sleepRes.json();
    expect(sleepData.sleep.duration_minutes).toBe(465);

    const sleepList = await (await getSleep(new Request("http://localhost/api/sleep"))).json();
    expect(sleepList.logs.length).toBe(1);

    const healthRes = await upsertHealth(
      jsonReq("http://localhost/api/health", "PUT", {
        date: today,
        weight_kg: 74.5,
        resting_hr: 55,
        hrv_ms: 66,
        steps: 9100,
        water_ml: 2200,
      })
    );
    expect(healthRes.status).toBe(200);
    const healthList = await (await getHealth(new Request("http://localhost/api/health?days=30"))).json();
    expect(healthList.logs.length).toBe(1);

    // Dashboard & Settings (never expose API key!)
    const dash = await (await getDashboard(new Request("http://localhost/api/dashboard"))).json();
    expect(dash.readiness.score).toBeGreaterThan(0);
    expect(dash.todayHealth.steps).toBe(9100);

    await updateSettings(
      jsonReq("http://localhost/api/settings", "PATCH", { weight_unit: "lbs", daily_step_goal: 10000 })
    );
    const settingsRes = await getSettings(new Request("http://localhost/api/settings"));
    const settingsText = await settingsRes.text();
    expect(settingsText).not.toContain("super-secret-test-key");
    const settingsJson = JSON.parse(settingsText);
    expect(settingsJson.geminiConfigured).toBe(true);
    expect(settingsJson.settings.weight_unit).toBe("lbs");

    // Coach (delete key so local fallback runs cleanly without network)
    delete process.env.GEMINI_API_KEY;
    const coachRes = await postCoach(
      jsonReq("http://localhost/api/coach", "POST", { message: "How is my recovery?" })
    );
    expect(coachRes.status).toBe(201);
    const coachHistory = await (await getCoach(new Request("http://localhost/api/coach"))).json();
    expect(coachHistory.messages.length).toBe(2);

    // Export & Import round-trip
    const jsonExport = await (await exportData(new Request("http://localhost/api/export?format=json"))).json();
    expect(jsonExport.app).toBe("PulseLift");
    expect(JSON.stringify(jsonExport)).not.toContain("super-secret-test-key");

    const csvExport = await exportData(new Request("http://localhost/api/export?format=workouts-csv"));
    expect(csvExport.headers.get("Content-Type")).toContain("text/csv");

    await deleteSleep(new Request(`http://localhost/api/sleep?id=${sleepData.sleep.id}`, { method: "DELETE" }));
    const restoreRes = await importData(
      jsonReq("http://localhost/api/import", "POST", { mode: "restore", payload: jsonExport })
    );
    expect(restoreRes.status).toBe(200);
    const restoredSleep = await (await getSleep(new Request("http://localhost/api/sleep"))).json();
    expect(restoredSleep.logs.length).toBe(1);

    // Reject unknown/missing import mode with 400 (never silently wipe DB)
    const badModeRes = await importData(
      jsonReq("http://localhost/api/import", "POST", { mode: "merg", payload: jsonExport })
    );
    expect(badModeRes.status).toBe(400);

    // Validation boundaries return 400
    const badDateHealth = await upsertHealth(
      jsonReq("http://localhost/api/health", "PUT", { date: "2026-02-31", steps: 1000 })
    );
    expect(badDateHealth.status).toBe(400);

    const badSpo2Health = await upsertHealth(
      jsonReq("http://localhost/api/health", "PUT", { date: today, spo2_pct: 150 })
    );
    expect(badSpo2Health.status).toBe(400);

    const badSleep = await createSleep(
      jsonReq("http://localhost/api/sleep", "POST", { date: today, bedtime: "23:", wake_time: "07:00" })
    );
    expect(badSleep.status).toBe(400);

    const badCoach = await postCoach(
      new Request("http://localhost/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not-json",
      })
    );
    expect(badCoach.status).toBe(400);
  });
});
