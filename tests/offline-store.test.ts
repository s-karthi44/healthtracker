import { describe, it, expect, beforeEach } from "vitest";
import { offlineRequest, resetOfflineStoreForTests } from "@/lib/offlineStore";
import { todayIsoDate } from "@/lib/units";

beforeEach(() => {
  resetOfflineStoreForTests();
});

describe("offline client store for Android APK", () => {
  it("seeds exercises and starter routines, logs workouts with PR recomputation, sleep, vitals, coach, and backup", async () => {
    const dashRes = await offlineRequest("/api/dashboard");
    expect(dashRes.status).toBe(200);
    const dash = await dashRes.json();
    expect(dash.readiness.score).toBeGreaterThan(0);

    const exRes = await offlineRequest("/api/exercises");
    const { exercises } = await exRes.json();
    expect(exercises.length).toBeGreaterThanOrEqual(44);

    // Log two workouts, verify PR recomputation after deleting heavier one
    const w1Res = await offlineRequest("/api/workouts", {
      method: "POST",
      body: JSON.stringify({
        title: "Push 1",
        started_at: "2026-12-26T10:00:00Z",
        ended_at: "2026-12-26T10:45:00Z",
        exercises: [{ exercise_id: "ex-bench-press", sets: [{ set_type: "normal", weight_kg: 80, reps: 6, is_completed: true }] }],
      }),
    });
    const w1 = (await w1Res.json()).workout;

    const w2Res = await offlineRequest("/api/workouts", {
      method: "POST",
      body: JSON.stringify({
        title: "Push 2",
        started_at: "2026-12-28T10:00:00Z",
        ended_at: "2026-12-28T10:45:00Z",
        exercises: [{ exercise_id: "ex-bench-press", sets: [{ set_type: "normal", weight_kg: 95, reps: 5, is_completed: true }] }],
      }),
    });
    const w2 = (await w2Res.json()).workout;
    expect(w2.pr_count).toBe(1);

    await offlineRequest(`/api/workouts/${w2.id}`, { method: "DELETE" });
    const w1After = (await (await offlineRequest(`/api/workouts/${w1.id}`)).json()).workout;
    expect(w1After.exercises[0].sets[0].is_pr).toBe(1);

    // Sleep & Health & Coach
    const today = todayIsoDate();
    await offlineRequest("/api/sleep", {
      method: "POST",
      body: JSON.stringify({ date: today, bedtime: "23:30", wake_time: "07:00" }),
    });
    await offlineRequest("/api/health", {
      method: "PUT",
      body: JSON.stringify({ date: today, add_water_ml: 500, steps: 9000 }),
    });

    const coachRes = await offlineRequest("/api/coach", {
      method: "POST",
      body: JSON.stringify({ message: "How is my recovery?" }),
    });
    const coachData = await coachRes.json();
    expect(coachData.assistantMessage.mode).toBe("local");
    expect(coachData.assistantMessage.content).toContain("9000");

    // Export & Restore
    const backup = await (await offlineRequest("/api/export?format=json")).json();
    expect(backup.app).toBe("PulseLift");

    const badImport = await offlineRequest("/api/import", {
      method: "POST",
      body: JSON.stringify({ mode: "bad", payload: backup }),
    });
    expect(badImport.status).toBe(400);

    const goodImport = await offlineRequest("/api/import", {
      method: "POST",
      body: JSON.stringify({ mode: "restore", payload: backup }),
    });
    expect(goodImport.status).toBe(200);
  });
});
