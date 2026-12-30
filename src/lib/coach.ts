import type { DatabaseSync } from "node:sqlite";
import type { CoachInsight, DailyHealthLog, ReadinessSummary, SleepLog, UserSettings, Workout } from "./types";
import { computeReadinessScore, formatWeight, todayIsoDate, toLocalIsoDate } from "./units";

export interface CoachContext {
  todayDate: string;
  settings: UserSettings;
  readiness: ReadinessSummary;
  recentWorkoutCount: number;
  weeklyWorkoutCount: number;
  totalRecentVolumeKg: number;
  latestWorkout: Workout | null;
  recentSleepCount: number;
  avgSleepHours: number | null;
  latestSleep: SleepLog | null;
  todayHealth: DailyHealthLog | null;
  avgRhr: number | null;
  avgHrv: number | null;
  avgSteps: number | null;
  recentPrExercises: string[];
}

function isoDateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function buildCoachContext(db: DatabaseSync): CoachContext {
  const todayDate = todayIsoDate();
  const cutoff14 = isoDateDaysAgo(14);
  const cutoff16Sql = isoDateDaysAgo(16);
  const cutoff7 = isoDateDaysAgo(7);
  const cutoff3 = isoDateDaysAgo(3);

  const settings = db.prepare("SELECT * FROM user_settings WHERE id = 1").get() as unknown as UserSettings;

  const candidateWorkouts = db
    .prepare("SELECT * FROM workouts WHERE substr(started_at, 1, 10) >= ? ORDER BY started_at DESC")
    .all(cutoff16Sql) as unknown as Workout[];

  const recentWorkouts = candidateWorkouts.filter((w) => {
    try {
      return toLocalIsoDate(w.started_at) >= cutoff14;
    } catch {
      return false;
    }
  });

  const weeklyWorkoutCount = recentWorkouts.filter((w) => toLocalIsoDate(w.started_at) >= cutoff7).length;
  const recentHardWorkouts3d = recentWorkouts.filter((w) => toLocalIsoDate(w.started_at) >= cutoff3).length;
  const totalRecentVolumeKg = recentWorkouts.reduce((acc, w) => acc + (w.total_volume_kg || 0), 0);

  const recentSleeps = db
    .prepare("SELECT * FROM sleep_logs WHERE date >= ? ORDER BY date DESC")
    .all(cutoff14) as unknown as SleepLog[];
  const latestSleep = recentSleeps[0] ?? null;
  const avgSleepHours =
    recentSleeps.length > 0
      ? Math.round((recentSleeps.reduce((s, r) => s + r.duration_minutes, 0) / recentSleeps.length / 60) * 10) / 10
      : null;

  const sleeps3d = recentSleeps.filter((s) => s.date >= cutoff3);
  const avgSleepMinutes3d =
    sleeps3d.length > 0 ? sleeps3d.reduce((s, r) => s + r.duration_minutes, 0) / sleeps3d.length : null;

  const healthLogs = db
    .prepare("SELECT * FROM daily_health_logs WHERE date >= ? ORDER BY date DESC")
    .all(cutoff14) as unknown as DailyHealthLog[];

  const todayHealth = healthLogs.find((h) => h.date === todayDate) ?? null;

  const rhrValues = healthLogs.map((h) => h.resting_hr).filter((v): v is number => v !== null);
  const hrvValues = healthLogs.map((h) => h.hrv_ms).filter((v): v is number => v !== null);
  const stepValues = healthLogs.map((h) => h.steps).filter((v): v is number => v !== null);

  const avgRhr = rhrValues.length > 0 ? Math.round((rhrValues.reduce((a, b) => a + b, 0) / rhrValues.length) * 10) / 10 : null;
  const avgHrv = hrvValues.length > 0 ? Math.round((hrvValues.reduce((a, b) => a + b, 0) / hrvValues.length) * 10) / 10 : null;
  const avgSteps = stepValues.length > 0 ? Math.round(stepValues.reduce((a, b) => a + b, 0) / stepValues.length) : null;

  const prRows = db
    .prepare(
      `SELECT DISTINCT et.name, w.started_at FROM workout_sets ws
       JOIN workout_exercises we ON we.id = ws.workout_exercise_id
       JOIN workouts w ON w.id = we.workout_id
       JOIN exercise_templates et ON et.id = we.exercise_id
       WHERE ws.is_pr = 1 AND substr(w.started_at, 1, 10) >= ?`
    )
    .all(cutoff16Sql) as Array<{ name: string; started_at: string }>;

  const recentPrNames = Array.from(
    new Set(
      prRows
        .filter((r) => {
          try {
            return toLocalIsoDate(r.started_at) >= cutoff14;
          } catch {
            return false;
          }
        })
        .map((r) => r.name)
    )
  ).slice(0, 5);

  const readiness = computeReadinessScore({
    latestSleepScore: latestSleep?.score ?? null,
    avgSleepMinutes3d,
    targetSleepHours: settings.sleep_hours_goal,
    latestRhr: todayHealth?.resting_hr ?? rhrValues[0] ?? null,
    baselineRhr: avgRhr,
    latestHrv: todayHealth?.hrv_ms ?? hrvValues[0] ?? null,
    baselineHrv: avgHrv,
    recentHardWorkouts3d,
  });

  return {
    todayDate,
    settings,
    readiness,
    recentWorkoutCount: recentWorkouts.length,
    weeklyWorkoutCount,
    totalRecentVolumeKg,
    latestWorkout: recentWorkouts[0] ?? null,
    recentSleepCount: recentSleeps.length,
    avgSleepHours,
    latestSleep,
    todayHealth,
    avgRhr,
    avgHrv,
    avgSteps,
    recentPrExercises: recentPrNames,
  };
}

export function generateProactiveInsights(ctx: CoachContext): CoachInsight[] {
  const insights: CoachInsight[] = [];

  if (ctx.avgSleepHours !== null && ctx.avgSleepHours < ctx.settings.sleep_hours_goal - 1) {
    insights.push({
      id: "sleep-deficit",
      level: "caution",
      title: "Sleep debt building",
      detail: `Average sleep is ${ctx.avgSleepHours}h vs your ${ctx.settings.sleep_hours_goal}h target. Consider prioritizing recovery or moderating heavy working sets today.`,
    });
  } else if (ctx.latestSleep && ctx.latestSleep.score >= 85) {
    insights.push({
      id: "sleep-strong",
      level: "positive",
      title: "Well-rested for intensity",
      detail: `Last sleep scored ${ctx.latestSleep.score}/100 (${(ctx.latestSleep.duration_minutes / 60).toFixed(1)}h). Great window for progressive overload.`,
    });
  }

  if (ctx.recentPrExercises.length > 0) {
    insights.push({
      id: "recent-prs",
      level: "positive",
      title: "Recent personal records",
      detail: `You hit new PRs in ${ctx.recentPrExercises.join(", ")} over the past 14 days.`,
    });
  }

  if (ctx.weeklyWorkoutCount >= ctx.settings.weekly_workout_goal) {
    insights.push({
      id: "weekly-goal-hit",
      level: "positive",
      title: "Weekly training target reached",
      detail: `${ctx.weeklyWorkoutCount}/${ctx.settings.weekly_workout_goal} workouts completed in the last 7 days.`,
    });
  } else {
    insights.push({
      id: "weekly-goal-progress",
      level: "info",
      title: "Weekly training cadence",
      detail: `${ctx.weeklyWorkoutCount}/${ctx.settings.weekly_workout_goal} workouts logged in the last 7 days. Readiness is ${ctx.readiness.score}/100 (${ctx.readiness.label}).`,
    });
  }

  const waterToday = ctx.todayHealth?.water_ml ?? 0;
  if (waterToday < ctx.settings.daily_water_ml_goal * 0.5) {
    insights.push({
      id: "hydration-reminder",
      level: "info",
      title: "Hydration check-in",
      detail: `${waterToday} ml / ${ctx.settings.daily_water_ml_goal} ml logged today.`,
    });
  }

  return insights.slice(0, 4);
}

export function generateLocalReply(ctx: CoachContext, prompt: string): string {
  const q = prompt.toLowerCase();
  const lines: string[] = [];

  const wantsSleep = /sleep|rest|tired|fatigue|recovery|readiness|hrv|heart/.test(q);
  const wantsWorkout = /workout|lift|strength|train|volume|bench|squat|pr|routine|muscle/.test(q);
  const wantsNutrition = /water|hydrat|calorie|protein|weight|step|walk|diet|food/.test(q);

  lines.push(`**Readiness:** ${ctx.readiness.score}/100 (${ctx.readiness.label}).`);

  if (wantsSleep || (!wantsWorkout && !wantsNutrition)) {
    if (ctx.latestSleep) {
      lines.push(
        `**Sleep:** Last log was ${(ctx.latestSleep.duration_minutes / 60).toFixed(1)}h (score ${ctx.latestSleep.score}/100); 14-day average is ${ctx.avgSleepHours ?? "—"}h vs your ${ctx.settings.sleep_hours_goal}h target.`
      );
    } else {
      lines.push("**Sleep:** No sleep logs recorded in the last 14 days yet. Log a few nights in Sleep to calibrate recovery guidance.");
    }
    if (ctx.avgRhr !== null || ctx.avgHrv !== null) {
      lines.push(`**Vitals (14d avg):** RHR ${ctx.avgRhr ?? "—"} bpm, HRV ${ctx.avgHrv ?? "—"} ms.`);
    }
  }

  if (wantsWorkout || (!wantsSleep && !wantsNutrition)) {
    lines.push(
      `**Training:** ${ctx.weeklyWorkoutCount}/${ctx.settings.weekly_workout_goal} workouts in the last 7 days (${ctx.recentWorkoutCount} in 14d, total volume ${formatWeight(ctx.totalRecentVolumeKg, ctx.settings.weight_unit)}).`
    );
    if (ctx.latestWorkout) {
      lines.push(`Latest session: *${ctx.latestWorkout.title}* (${toLocalIsoDate(ctx.latestWorkout.started_at)}).`);
    }
    if (ctx.recentPrExercises.length > 0) {
      lines.push(`Recent PRs: ${ctx.recentPrExercises.join(", ")}.`);
    }
  }

  if (wantsNutrition || (!wantsSleep && !wantsWorkout)) {
    const h = ctx.todayHealth;
    lines.push(
      `**Today's Daily Metrics:** Steps ${h?.steps ?? 0}/${ctx.settings.daily_step_goal}, Hydration ${h?.water_ml ?? 0}/${ctx.settings.daily_water_ml_goal} ml, Protein ${h?.protein_g ?? 0}/${ctx.settings.daily_protein_goal} g.`
    );
  }

  if (ctx.readiness.label === "Recover") {
    lines.push("**Recommendation:** Keep today's session light (technique work, mobility, or Zone 2 walking) and aim for an early bedtime.");
  } else if (ctx.readiness.label === "Peak") {
    lines.push("**Recommendation:** Green light for progressive overload — aim to add 1 rep or small load on your primary compound lifts.");
  } else {
    lines.push("**Recommendation:** Stay consistent with your planned routine, keep 1–2 reps in reserve on main lifts, and hit your hydration target.");
  }

  return lines.join("\n\n");
}

export async function replyWithContext(
  ctx: CoachContext,
  prompt: string
): Promise<{ content: string; mode: "local" | "gemini" }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (apiKey) {
    try {
      const systemSummary = JSON.stringify({
        todayDate: ctx.todayDate,
        readiness: ctx.readiness,
        weeklyWorkoutCount: ctx.weeklyWorkoutCount,
        weeklyWorkoutGoal: ctx.settings.weekly_workout_goal,
        totalRecentVolumeKg: ctx.totalRecentVolumeKg,
        avgSleepHours: ctx.avgSleepHours,
        latestSleep: ctx.latestSleep,
        avgRhr: ctx.avgRhr,
        avgHrv: ctx.avgHrv,
        todayHealth: ctx.todayHealth,
        recentPrExercises: ctx.recentPrExercises,
      });

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            body: JSON.stringify({
              contents: [
                {
                  role: "user",
                  parts: [
                    {
                      text: `You are PulseLift Coach, a concise, evidence-grounded personal fitness and sleep coach. Base your answer strictly on the user's logged summary below (never invent metrics). Do not give medical diagnoses.\n\nUser Data Summary:\n${systemSummary}\n\nUser Question: ${prompt}`,
                    },
                  ],
                },
              ],
            }),
            signal: controller.signal,
          }
        );

        if (res.ok) {
          const data = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (text) {
            return { content: text, mode: "gemini" };
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Fall back cleanly to local deterministic coach
    }
  }

  return {
    content: generateLocalReply(ctx, prompt),
    mode: "local",
  };
}

export async function replyAsCoach(
  db: DatabaseSync,
  prompt: string
): Promise<{ content: string; mode: "local" | "gemini" }> {
  return replyWithContext(buildCoachContext(db), prompt);
}
