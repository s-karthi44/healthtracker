import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { getDb, resetDbForTests } from "@/lib/db";
import { buildCoachContext, generateProactiveInsights, replyAsCoach } from "@/lib/coach";
import { todayIsoDate } from "@/lib/units";

let tempDir: string;
let dbPath: string;
let originalGeminiKey: string | undefined;

beforeEach(() => {
  originalGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pulselift-coach-"));
  dbPath = path.join(tempDir, "test.db");
  process.env.PULSE_DB_PATH = dbPath;
  resetDbForTests(dbPath);
});

afterEach(() => {
  resetDbForTests();
  delete process.env.PULSE_DB_PATH;
  if (originalGeminiKey !== undefined) {
    process.env.GEMINI_API_KEY = originalGeminiKey;
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("grounded local health coach", () => {
  it("flags low sleep in proactive insights and cites real SQLite numbers in local reply", async () => {
    const db = getDb();
    const today = todayIsoDate();

    db.prepare(
      `INSERT INTO sleep_logs (id, date, bedtime, wake_time, duration_minutes, rem_minutes, deep_minutes, light_minutes, awake_minutes, score, notes, created_at)
       VALUES (?, ?, '01:00', '06:30', 330, 50, 45, 210, 25, 58, '', ?)`
    ).run(crypto.randomUUID(), today, new Date().toISOString());

    db.prepare(
      `INSERT INTO daily_health_logs (id, date, weight_kg, resting_hr, hrv_ms, steps, water_ml, updated_at)
       VALUES (?, ?, 74.2, 62, 44, 6500, 1800, ?)`
    ).run(crypto.randomUUID(), today, new Date().toISOString());

    const ctx = buildCoachContext(db);
    expect(ctx.recentSleepCount).toBe(1);
    expect(ctx.avgSleepHours).toBeCloseTo(5.5, 1);

    const insights = generateProactiveInsights(ctx);
    expect(insights.some((i) => i.level === "caution")).toBe(true);

    const reply = await replyAsCoach(db, "How is my sleep and recovery today?");
    expect(reply.mode).toBe("local");
    expect(reply.content).toMatch(/5\.5|58/);
  });
});
