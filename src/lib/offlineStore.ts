import { SEED_EXERCISES, STARTER_FOLDER, STARTER_ROUTINES } from "./seedData";
import type {
  BackupPayload,
  CoachInsight,
  CoachMessage,
  DailyHealthLog,
  DashboardSummary,
  DistanceUnit,
  Equipment,
  ExerciseTemplate,
  ExerciseType,
  MuscleGroup,
  Routine,
  RoutineExercise,
  RoutineFolder,
  SetType,
  SleepLog,
  UserSettings,
  WeightUnit,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from "./types";
import {
  computeEpley1RM,
  computeReadinessScore,
  computeSetVolumeKg,
  computeSleepDurationMinutes,
  computeSleepScore,
  formatWeight,
  isValidIsoDate,
  kgToLbs,
  metersToDisplayDistance,
  todayIsoDate,
  toLocalIsoDate,
} from "./units";

const STORAGE_KEY = "pulselift_offline_db_v1";

interface OfflineDbState {
  schema_version: 1;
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

let memoryState: OfflineDbState | null = null;

function uuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function createInitialState(): OfflineDbState {
  const now = new Date().toISOString();
  const routines: Omit<Routine, "exercises">[] = [];
  const routine_exercises: RoutineExercise[] = [];

  for (const r of STARTER_ROUTINES) {
    routines.push({
      id: r.id,
      folder_id: STARTER_FOLDER.id,
      name: r.name,
      notes: r.notes,
      sort_order: r.sort_order,
      created_at: now,
      updated_at: now,
    });
    r.items.forEach((item, idx) => {
      routine_exercises.push({
        id: item.id,
        routine_id: r.id,
        exercise_id: item.exercise_id,
        sort_order: idx,
        rest_seconds: item.rest,
        target_sets: item.sets,
        target_reps: item.reps,
        target_weight_kg: item.weight,
        notes: "",
      });
    });
  }

  return {
    schema_version: 1,
    user_settings: {
      id: 1,
      weight_unit: "kg",
      distance_unit: "km",
      daily_step_goal: 8000,
      daily_water_ml_goal: 2500,
      sleep_hours_goal: 8,
      weekly_workout_goal: 4,
      daily_calorie_goal: 2200,
      daily_protein_goal: 150,
      updated_at: now,
    },
    exercise_templates: SEED_EXERCISES.map((ex) => ({
      ...ex,
      notes: "",
      is_custom: 0,
      is_archived: 0,
      created_at: now,
    })),
    routine_folders: [{ ...STARTER_FOLDER, created_at: now }],
    routines,
    routine_exercises,
    workouts: [],
    workout_exercises: [],
    workout_sets: [],
    sleep_logs: [],
    daily_health_logs: [],
    coach_messages: [],
  };
}

function loadState(): OfflineDbState {
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as OfflineDbState;
        if (parsed && parsed.schema_version === 1) return parsed;
      }
    } catch {
      // fall through to seed
    }
    const fresh = createInitialState();
    saveState(fresh);
    return fresh;
  }

  if (!memoryState) {
    memoryState = createInitialState();
  }
  return memoryState;
}

function saveState(state: OfflineDbState): void {
  if (typeof window !== "undefined" && window.localStorage) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } else {
    memoryState = state;
  }
}

export function resetOfflineStoreForTests(): void {
  memoryState = null;
  if (typeof window !== "undefined" && window.localStorage) {
    window.localStorage.removeItem(STORAGE_KEY);
  }
}

function prRank(exType: ExerciseType, set: WorkoutSet): number {
  switch (exType) {
    case "weight_reps": {
      const w = set.weight_kg ?? 0;
      const r = set.reps ?? 0;
      return computeEpley1RM(w, r) * 10000 + w * 100 + r;
    }
    case "bodyweight_reps":
      return (70 + Math.max(0, set.weight_kg ?? 0)) * Math.max(0, set.reps ?? 0);
    case "duration":
      return set.duration_seconds ?? 0;
    case "distance_duration": {
      const dist = set.distance_meters ?? 0;
      const dur = Math.min(set.duration_seconds ?? 999_999, 999_999);
      return dist * 1_000_000_000 - dur;
    }
  }
}

function recomputePRs(state: OfflineDbState, exerciseIds: string[]): void {
  const unique = Array.from(new Set(exerciseIds));
  const workoutMap = new Map(state.workouts.map((w) => [w.id, w]));
  const exMap = new Map(state.exercise_templates.map((e) => [e.id, e]));

  for (const exId of unique) {
    const ex = exMap.get(exId);
    if (!ex) continue;
    const wes = state.workout_exercises.filter((we) => we.exercise_id === exId);
    const weIds = new Set(wes.map((we) => we.id));
    const weWorkoutMap = new Map(wes.map((we) => [we.id, workoutMap.get(we.workout_id)?.started_at ?? ""]));

    let bestSet: WorkoutSet | null = null;
    let bestScore = -Infinity;

    const candidates = state.workout_sets
      .filter((ws) => weIds.has(ws.workout_exercise_id))
      .sort((a, b) => {
        const wa = weWorkoutMap.get(a.workout_exercise_id) ?? "";
        const wb = weWorkoutMap.get(b.workout_exercise_id) ?? "";
        return wa.localeCompare(wb) || a.set_order - b.set_order;
      });

    for (const s of candidates) {
      s.is_pr = 0;
      if (s.is_completed !== 1 || s.set_type === "warmup") continue;
      const hasVal =
        (ex.exercise_type === "weight_reps" && (s.weight_kg ?? 0) > 0 && (s.reps ?? 0) > 0) ||
        (ex.exercise_type === "bodyweight_reps" && (s.reps ?? 0) > 0) ||
        (ex.exercise_type === "duration" && (s.duration_seconds ?? 0) > 0) ||
        (ex.exercise_type === "distance_duration" && (s.distance_meters ?? 0) > 0);
      if (!hasVal) continue;
      const sc = prRank(ex.exercise_type, s);
      if (sc > bestScore) {
        bestScore = sc;
        bestSet = s;
      }
    }

    if (bestSet) {
      bestSet.is_pr = 1;
    }
  }
}

function hydrateWorkout(state: OfflineDbState, w: OfflineDbState["workouts"][number]): Workout {
  const exMap = new Map(state.exercise_templates.map((e) => [e.id, e]));
  const wes = state.workout_exercises
    .filter((we) => we.workout_id === w.id)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((we) => {
      const ex = exMap.get(we.exercise_id);
      const sets = state.workout_sets
        .filter((s) => s.workout_exercise_id === we.id)
        .sort((a, b) => a.set_order - b.set_order);
      return {
        ...we,
        exercise_name: ex?.name ?? "Exercise",
        muscle_group: ex?.muscle_group,
        equipment: ex?.equipment,
        exercise_type: ex?.exercise_type ?? "weight_reps",
        sets,
      };
    });

  let setCount = 0;
  let prCount = 0;
  for (const we of wes) {
    for (const s of we.sets) {
      if (s.is_completed) setCount++;
      if (s.is_pr) prCount++;
    }
  }

  return {
    ...w,
    exercises: wes,
    exercise_count: wes.length,
    set_count: setCount,
    pr_count: prCount,
  };
}

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toLocalIsoDate(d);
}

function buildOfflineDashboard(state: OfflineDbState): DashboardSummary {
  const todayDate = todayIsoDate();
  const cutoff14 = isoDaysAgo(14);
  const cutoff7 = isoDaysAgo(7);
  const cutoff3 = isoDaysAgo(3);

  const recentWorkouts = state.workouts
    .filter((w) => toLocalIsoDate(w.started_at) >= cutoff14)
    .sort((a, b) => b.started_at.localeCompare(a.started_at));

  const weeklyWorkouts = recentWorkouts.filter((w) => toLocalIsoDate(w.started_at) >= cutoff7).length;
  const recentHard3d = recentWorkouts.filter((w) => toLocalIsoDate(w.started_at) >= cutoff3).length;

  const recentSleeps = state.sleep_logs
    .filter((s) => s.date >= cutoff14)
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));
  const latestSleep = recentSleeps[0] ?? null;
  const sleeps3d = recentSleeps.filter((s) => s.date >= cutoff3);
  const avgSleepMinutes3d =
    sleeps3d.length > 0 ? sleeps3d.reduce((acc, s) => acc + s.duration_minutes, 0) / sleeps3d.length : null;
  const avgSleepHours =
    recentSleeps.length > 0
      ? Math.round((recentSleeps.reduce((s, r) => s + r.duration_minutes, 0) / recentSleeps.length / 60) * 10) / 10
      : null;

  const health14 = state.daily_health_logs
    .filter((h) => h.date >= cutoff14)
    .sort((a, b) => b.date.localeCompare(a.date));
  const todayHealth = health14.find((h) => h.date === todayDate) ?? null;

  const rhrVals = health14.map((h) => h.resting_hr).filter((v): v is number => v !== null);
  const hrvVals = health14.map((h) => h.hrv_ms).filter((v): v is number => v !== null);
  const avgRhr = rhrVals.length ? rhrVals.reduce((a, b) => a + b, 0) / rhrVals.length : null;
  const avgHrv = hrvVals.length ? hrvVals.reduce((a, b) => a + b, 0) / hrvVals.length : null;

  const readiness = computeReadinessScore({
    latestSleepScore: latestSleep?.score ?? null,
    avgSleepMinutes3d,
    targetSleepHours: state.user_settings.sleep_hours_goal,
    latestRhr: todayHealth?.resting_hr ?? rhrVals[0] ?? null,
    baselineRhr: avgRhr,
    latestHrv: todayHealth?.hrv_ms ?? hrvVals[0] ?? null,
    baselineHrv: avgHrv,
    recentHardWorkouts3d: recentHard3d,
  });

  const insights: CoachInsight[] = [];
  if (avgSleepHours !== null && avgSleepHours < state.user_settings.sleep_hours_goal - 1) {
    insights.push({
      id: "sleep-deficit",
      level: "caution",
      title: "Sleep debt building",
      detail: `Average sleep is ${avgSleepHours}h vs your ${state.user_settings.sleep_hours_goal}h target.`,
    });
  } else if (latestSleep && latestSleep.score >= 85) {
    insights.push({
      id: "sleep-strong",
      level: "positive",
      title: "Well-rested for intensity",
      detail: `Last sleep scored ${latestSleep.score}/100 (${(latestSleep.duration_minutes / 60).toFixed(1)}h).`,
    });
  }

  insights.push({
    id: "weekly-goal-progress",
    level: weeklyWorkouts >= state.user_settings.weekly_workout_goal ? "positive" : "info",
    title: "Weekly training cadence",
    detail: `${weeklyWorkouts}/${state.user_settings.weekly_workout_goal} workouts in the last 7 days. Readiness ${readiness.score}/100 (${readiness.label}).`,
  });

  const waterToday = todayHealth?.water_ml ?? 0;
  if (waterToday < state.user_settings.daily_water_ml_goal * 0.5) {
    insights.push({
      id: "hydration-reminder",
      level: "info",
      title: "Hydration check-in",
      detail: `${waterToday} ml / ${state.user_settings.daily_water_ml_goal} ml logged today.`,
    });
  }

  const recentHydrated = [...state.workouts]
    .sort((a, b) => b.started_at.localeCompare(a.started_at))
    .slice(0, 5)
    .map((w) => hydrateWorkout(state, w));

  return {
    todayDate,
    settings: state.user_settings,
    readiness,
    todayHealth,
    latestSleep,
    weeklyWorkouts,
    recentWorkouts: recentHydrated,
    proactiveInsights: insights.slice(0, 4),
  };
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function csvCell(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  let s = String(raw);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function offlineRequest(input: string, init?: RequestInit): Promise<Response> {
  const url = new URL(input, "http://offline.local");
  const path = url.pathname;
  const method = (init?.method ?? "GET").toUpperCase();
  const state = loadState();

  let body: Record<string, unknown> = {};
  if (init?.body && typeof init.body === "string") {
    try {
      body = JSON.parse(init.body) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: "Invalid JSON body." }, 400);
    }
  }

  // Dashboard
  if (path === "/api/dashboard" && method === "GET") {
    return jsonResponse(buildOfflineDashboard(state));
  }

  // Settings
  if (path === "/api/settings") {
    if (method === "GET") {
      return jsonResponse({ settings: state.user_settings, geminiConfigured: false });
    }
    if (method === "PATCH") {
      const next = { ...state.user_settings };
      if (body.weight_unit === "kg" || body.weight_unit === "lbs") next.weight_unit = body.weight_unit;
      if (body.distance_unit === "km" || body.distance_unit === "mi") next.distance_unit = body.distance_unit;
      const numFields: Array<keyof UserSettings> = [
        "daily_step_goal",
        "daily_water_ml_goal",
        "sleep_hours_goal",
        "weekly_workout_goal",
        "daily_calorie_goal",
        "daily_protein_goal",
      ];
      for (const f of numFields) {
        if (body[f] !== undefined) {
          const val = Number(body[f]);
          if (!Number.isFinite(val) || val <= 0) {
            return jsonResponse({ error: `${f} must be a positive number.` }, 400);
          }
          (next[f] as number) = f === "sleep_hours_goal" ? Math.round(val * 10) / 10 : Math.round(val);
        }
      }
      next.updated_at = new Date().toISOString();
      state.user_settings = next;
      saveState(state);
      return jsonResponse({ settings: next, geminiConfigured: false });
    }
  }

  // Exercises list / create
  if (path === "/api/exercises") {
    if (method === "GET") {
      const search = url.searchParams.get("search")?.trim().toLowerCase() ?? "";
      const mg = url.searchParams.get("muscle_group") ?? "";
      const eq = url.searchParams.get("equipment") ?? "";
      const includeArchived = url.searchParams.get("includeArchived") === "true";
      const list = state.exercise_templates.filter((ex) => {
        if (!includeArchived && ex.is_archived === 1) return false;
        if (search && !ex.name.toLowerCase().includes(search)) return false;
        if (mg && mg !== "All" && ex.muscle_group !== mg) return false;
        if (eq && eq !== "All" && ex.equipment !== eq) return false;
        return true;
      });
      return jsonResponse({ exercises: list });
    }
    if (method === "POST") {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) return jsonResponse({ error: "Exercise name is required." }, 400);
      const ex: ExerciseTemplate = {
        id: `ex-custom-${uuid()}`,
        name,
        muscle_group: (body.muscle_group as MuscleGroup) ?? "Full Body",
        equipment: (body.equipment as Equipment) ?? "Other",
        exercise_type: (body.exercise_type as ExerciseType) ?? "weight_reps",
        instructions: typeof body.instructions === "string" ? body.instructions : "",
        notes: typeof body.notes === "string" ? body.notes : "",
        is_custom: 1,
        is_archived: 0,
        created_at: new Date().toISOString(),
      };
      state.exercise_templates.unshift(ex);
      saveState(state);
      return jsonResponse({ exercise: ex }, 201);
    }
  }

  // Exercise detail
  if (path.startsWith("/api/exercises/")) {
    const id = decodeURIComponent(path.replace("/api/exercises/", ""));
    const ex = state.exercise_templates.find((e) => e.id === id);
    if (!ex) return jsonResponse({ error: "Exercise not found." }, 404);

    if (method === "GET") {
      const wes = state.workout_exercises.filter((we) => we.exercise_id === id);
      const workoutMap = new Map(state.workouts.map((w) => [w.id, w]));
      const grouped = wes
        .map((we) => {
          const w = workoutMap.get(we.workout_id);
          if (!w) return null;
          const sets = state.workout_sets
            .filter((s) => s.workout_exercise_id === we.id && s.is_completed === 1)
            .sort((a, b) => a.set_order - b.set_order);
          return sets.length ? { workout: w, sets } : null;
        })
        .filter((x): x is { workout: OfflineDbState["workouts"][number]; sets: WorkoutSet[] } => x !== null)
        .sort((a, b) => a.workout.started_at.localeCompare(b.workout.started_at));

      let maxWeightKg: number | null = null;
      let bestEst1RmKg: number | null = null;
      let bestSetVolumeKg: number | null = null;
      let bestSessionVolumeKg: number | null = null;
      let maxReps: number | null = null;
      let maxDurationSeconds: number | null = null;
      let maxDistanceMeters: number | null = null;
      let bestPaceSecPerKm: number | null = null;

      const series = grouped.map(({ workout, sets }) => {
        let vol = 0;
        let sMaxW: number | null = null;
        let s1rm: number | null = null;
        let sReps: number | null = null;
        let sDur: number | null = null;
        let sDist: number | null = null;

        for (const s of sets) {
          if (s.set_type === "warmup") continue;
          const sv = computeSetVolumeKg(ex.exercise_type, s);
          vol += sv;
          if (sv > 0) bestSetVolumeKg = bestSetVolumeKg === null ? sv : Math.max(bestSetVolumeKg, sv);
          if (s.weight_kg && s.weight_kg > 0) {
            maxWeightKg = maxWeightKg === null ? s.weight_kg : Math.max(maxWeightKg, s.weight_kg);
            sMaxW = sMaxW === null ? s.weight_kg : Math.max(sMaxW, s.weight_kg);
          }
          if (s.reps && s.reps > 0) {
            maxReps = maxReps === null ? s.reps : Math.max(maxReps, s.reps);
            sReps = sReps === null ? s.reps : Math.max(sReps, s.reps);
          }
          if (s.weight_kg && s.reps && s.weight_kg > 0 && s.reps > 0) {
            const e1 = computeEpley1RM(s.weight_kg, s.reps);
            bestEst1RmKg = bestEst1RmKg === null ? e1 : Math.max(bestEst1RmKg, e1);
            s1rm = s1rm === null ? e1 : Math.max(s1rm, e1);
          }
          if (s.duration_seconds && s.duration_seconds > 0) {
            maxDurationSeconds =
              maxDurationSeconds === null ? s.duration_seconds : Math.max(maxDurationSeconds, s.duration_seconds);
            sDur = sDur === null ? s.duration_seconds : Math.max(sDur, s.duration_seconds);
          }
          if (s.distance_meters && s.distance_meters > 0) {
            maxDistanceMeters =
              maxDistanceMeters === null ? s.distance_meters : Math.max(maxDistanceMeters, s.distance_meters);
            sDist = sDist === null ? s.distance_meters : Math.max(sDist, s.distance_meters);
            if (s.duration_seconds && s.duration_seconds > 0) {
              const pace = Math.round((s.duration_seconds / (s.distance_meters / 1000)) * 10) / 10;
              bestPaceSecPerKm = bestPaceSecPerKm === null ? pace : Math.min(bestPaceSecPerKm, pace);
            }
          }
        }
        if (vol > 0) bestSessionVolumeKg = bestSessionVolumeKg === null ? vol : Math.max(bestSessionVolumeKg, vol);

        return {
          date: toLocalIsoDate(workout.started_at),
          maxWeightKg: sMaxW,
          est1RmKg: s1rm,
          volumeKg: Math.round(vol * 100) / 100,
          maxReps: sReps,
          maxDurationSec: sDur,
          maxDistanceMeters: sDist,
        };
      });

      const previousSets = grouped.length > 0 ? grouped[grouped.length - 1].sets : [];
      return jsonResponse({
        exercise: ex,
        previousSets,
        stats: {
          prs: {
            maxWeightKg,
            bestEst1RmKg,
            bestSetVolumeKg,
            bestSessionVolumeKg,
            maxReps,
            maxDurationSeconds,
            maxDistanceMeters,
            bestPaceSecPerKm,
          },
          series,
          history: grouped
            .map(({ workout, sets }) => ({
              workout_id: workout.id,
              workout_title: workout.title,
              started_at: workout.started_at,
              sets,
            }))
            .reverse(),
        },
      });
    }

    if (method === "PATCH") {
      if (typeof body.notes === "string") ex.notes = body.notes;
      if (typeof body.name === "string" && body.name.trim()) ex.name = body.name.trim();
      if (typeof body.is_archived === "boolean") ex.is_archived = body.is_archived ? 1 : 0;
      saveState(state);
      return jsonResponse({ exercise: ex });
    }

    if (method === "DELETE") {
      const used =
        state.workout_exercises.some((we) => we.exercise_id === id) ||
        state.routine_exercises.some((re) => re.exercise_id === id) ||
        ex.is_custom === 0;
      if (used) {
        ex.is_archived = 1;
        saveState(state);
        return jsonResponse({ deleted: false, archived: true });
      }
      state.exercise_templates = state.exercise_templates.filter((e) => e.id !== id);
      saveState(state);
      return jsonResponse({ deleted: true, archived: false });
    }
  }

  // Folders
  if (path === "/api/routines/folders") {
    if (method === "POST") {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) return jsonResponse({ error: "Folder name is required." }, 400);
      const folder: RoutineFolder = {
        id: `folder-${uuid()}`,
        name,
        sort_order: state.routine_folders.length,
        created_at: new Date().toISOString(),
      };
      state.routine_folders.push(folder);
      saveState(state);
      return jsonResponse({ folder }, 201);
    }
    if (method === "DELETE") {
      const id = url.searchParams.get("id");
      state.routine_folders = state.routine_folders.filter((f) => f.id !== id);
      state.routines.forEach((r) => {
        if (r.folder_id === id) r.folder_id = null;
      });
      saveState(state);
      return jsonResponse({ deleted: true });
    }
  }

  // Routines
  if (path === "/api/routines") {
    if (method === "GET") {
      const exMap = new Map(state.exercise_templates.map((e) => [e.id, e]));
      const routines: Routine[] = state.routines.map((r) => ({
        ...r,
        exercises: state.routine_exercises
          .filter((re) => re.routine_id === r.id)
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((re) => {
            const ex = exMap.get(re.exercise_id);
            return {
              ...re,
              exercise_name: ex?.name ?? "Exercise",
              muscle_group: ex?.muscle_group,
              equipment: ex?.equipment,
              exercise_type: ex?.exercise_type ?? "weight_reps",
            };
          }),
      }));
      return jsonResponse({ folders: state.routine_folders, routines });
    }
    if (method === "POST") {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) return jsonResponse({ error: "Routine name is required." }, 400);
      const now = new Date().toISOString();
      const id = `routine-${uuid()}`;
      const routine = {
        id,
        folder_id: typeof body.folder_id === "string" ? body.folder_id : null,
        name,
        notes: typeof body.notes === "string" ? body.notes : "",
        sort_order: state.routines.length,
        created_at: now,
        updated_at: now,
      };
      state.routines.push(routine);
      const exList = Array.isArray(body.exercises) ? body.exercises : [];
      exList.forEach((item: Record<string, unknown>, idx: number) => {
        state.routine_exercises.push({
          id: `re-${uuid()}`,
          routine_id: id,
          exercise_id: String(item.exercise_id),
          sort_order: idx,
          rest_seconds: Number(item.rest_seconds ?? 90),
          target_sets: Number(item.target_sets ?? 3),
          target_reps: item.target_reps !== null && item.target_reps !== undefined ? Number(item.target_reps) : null,
          target_weight_kg:
            item.target_weight_kg !== null && item.target_weight_kg !== undefined ? Number(item.target_weight_kg) : null,
          notes: "",
        });
      });
      saveState(state);
      return jsonResponse({ routine }, 201);
    }
  }

  if (path.startsWith("/api/routines/")) {
    const id = decodeURIComponent(path.replace("/api/routines/", ""));
    const r = state.routines.find((x) => x.id === id);
    if (!r) return jsonResponse({ error: "Routine not found." }, 404);

    if (method === "GET") {
      const exMap = new Map(state.exercise_templates.map((e) => [e.id, e]));
      const exercises = state.routine_exercises
        .filter((re) => re.routine_id === id)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((re) => {
          const ex = exMap.get(re.exercise_id);
          return {
            ...re,
            exercise_name: ex?.name ?? "Exercise",
            muscle_group: ex?.muscle_group,
            equipment: ex?.equipment,
            exercise_type: ex?.exercise_type ?? "weight_reps",
          };
        });
      return jsonResponse({ routine: { ...r, exercises } });
    }
    if (method === "PATCH") {
      if (typeof body.name === "string" && body.name.trim()) r.name = body.name.trim();
      if (body.folder_id !== undefined) r.folder_id = typeof body.folder_id === "string" ? body.folder_id : null;
      if (typeof body.notes === "string") r.notes = body.notes;
      r.updated_at = new Date().toISOString();
      if (Array.isArray(body.exercises)) {
        state.routine_exercises = state.routine_exercises.filter((re) => re.routine_id !== id);
        body.exercises.forEach((item: Record<string, unknown>, idx: number) => {
          state.routine_exercises.push({
            id: `re-${uuid()}`,
            routine_id: id,
            exercise_id: String(item.exercise_id),
            sort_order: idx,
            rest_seconds: Number(item.rest_seconds ?? 90),
            target_sets: Number(item.target_sets ?? 3),
            target_reps: item.target_reps !== null && item.target_reps !== undefined ? Number(item.target_reps) : null,
            target_weight_kg:
              item.target_weight_kg !== null && item.target_weight_kg !== undefined
                ? Number(item.target_weight_kg)
                : null,
            notes: "",
          });
        });
      }
      saveState(state);
      return jsonResponse({ routine: r });
    }
    if (method === "POST") {
      const now = new Date().toISOString();
      const newId = `routine-${uuid()}`;
      const copy = { ...r, id: newId, name: `${r.name} (Copy)`, created_at: now, updated_at: now };
      state.routines.push(copy);
      const children = state.routine_exercises.filter((re) => re.routine_id === id);
      for (const c of children) {
        state.routine_exercises.push({ ...c, id: `re-${uuid()}`, routine_id: newId });
      }
      saveState(state);
      return jsonResponse({ routine: copy }, 201);
    }
    if (method === "DELETE") {
      state.routines = state.routines.filter((x) => x.id !== id);
      state.routine_exercises = state.routine_exercises.filter((re) => re.routine_id !== id);
      saveState(state);
      return jsonResponse({ deleted: true });
    }
  }

  // Workouts
  if (path === "/api/workouts") {
    if (method === "GET") {
      const list = [...state.workouts]
        .sort((a, b) => b.started_at.localeCompare(a.started_at))
        .map((w) => hydrateWorkout(state, w));
      return jsonResponse({ workouts: list });
    }
    if (method === "POST") {
      const title = typeof body.title === "string" ? body.title.trim() : "";
      const exInputs = Array.isArray(body.exercises) ? body.exercises : [];
      if (!title) return jsonResponse({ error: "Workout title is required." }, 400);
      if (exInputs.length === 0) return jsonResponse({ error: "Workout must include at least one exercise." }, 400);

      const startedAt = String(body.started_at ?? new Date().toISOString());
      const endedAt = String(body.ended_at ?? new Date().toISOString());
      const durSec = Math.max(0, Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 1000) || 0);
      const workoutId = uuid();
      const exMap = new Map(state.exercise_templates.map((e) => [e.id, e]));
      const touched: string[] = [];
      let totalVol = 0;

      exInputs.forEach((exIn: Record<string, unknown>, exIdx: number) => {
        const exId = String(exIn.exercise_id);
        const ex = exMap.get(exId);
        if (!ex) return;
        touched.push(exId);
        const weId = uuid();
        state.workout_exercises.push({
          id: weId,
          workout_id: workoutId,
          exercise_id: exId,
          sort_order: exIdx,
          notes: typeof exIn.notes === "string" ? exIn.notes : "",
        });
        const sets = Array.isArray(exIn.sets) ? exIn.sets : [];
        sets.forEach((s: Record<string, unknown>, si: number) => {
          const setType = (s.set_type as SetType) ?? "normal";
          const completed = s.is_completed === false || s.is_completed === 0 ? 0 : 1;
          const weightKg = typeof s.weight_kg === "number" ? s.weight_kg : null;
          const reps = typeof s.reps === "number" ? Math.round(s.reps) : null;
          totalVol += computeSetVolumeKg(ex.exercise_type, {
            set_type: setType,
            weight_kg: weightKg,
            reps,
            is_completed: completed,
          });
          state.workout_sets.push({
            id: uuid(),
            workout_exercise_id: weId,
            set_order: si + 1,
            set_type: setType,
            weight_kg: weightKg,
            reps,
            duration_seconds: typeof s.duration_seconds === "number" ? Math.round(s.duration_seconds) : null,
            distance_meters: typeof s.distance_meters === "number" ? s.distance_meters : null,
            rpe: typeof s.rpe === "number" ? s.rpe : null,
            is_completed: completed,
            is_pr: 0,
          });
        });
      });

      const workoutRow = {
        id: workoutId,
        routine_id: typeof body.routine_id === "string" ? body.routine_id : null,
        title,
        notes: typeof body.notes === "string" ? body.notes : "",
        started_at: startedAt,
        ended_at: endedAt,
        duration_seconds: durSec,
        total_volume_kg: Math.round(totalVol * 100) / 100,
        created_at: new Date().toISOString(),
      };
      state.workouts.push(workoutRow);
      recomputePRs(state, touched);
      saveState(state);
      return jsonResponse({ workout: hydrateWorkout(state, workoutRow) }, 201);
    }
  }

  if (path.startsWith("/api/workouts/")) {
    const id = decodeURIComponent(path.replace("/api/workouts/", ""));
    const w = state.workouts.find((x) => x.id === id);
    if (!w) return jsonResponse({ error: "Workout not found." }, 404);
    if (method === "GET") {
      return jsonResponse({ workout: hydrateWorkout(state, w) });
    }
    if (method === "DELETE") {
      const wes = state.workout_exercises.filter((we) => we.workout_id === id);
      const weIds = new Set(wes.map((we) => we.id));
      const touched = wes.map((we) => we.exercise_id);
      state.workouts = state.workouts.filter((x) => x.id !== id);
      state.workout_exercises = state.workout_exercises.filter((we) => we.workout_id !== id);
      state.workout_sets = state.workout_sets.filter((ws) => !weIds.has(ws.workout_exercise_id));
      recomputePRs(state, touched);
      saveState(state);
      return jsonResponse({ deleted: true });
    }
  }

  // Sleep
  if (path === "/api/sleep") {
    if (method === "GET") {
      const days = Number(url.searchParams.get("days") ?? 30);
      const logs = [...state.sleep_logs]
        .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
        .slice(0, Number.isFinite(days) && days > 0 ? days : 30);
      return jsonResponse({ logs });
    }
    if (method === "POST") {
      const date = String(body.date ?? "");
      const bedtime = String(body.bedtime ?? "");
      const wakeTime = String(body.wake_time ?? "");
      if (!isValidIsoDate(date)) return jsonResponse({ error: "Valid YYYY-MM-DD date is required." }, 400);
      try {
        const dur = computeSleepDurationMinutes(bedtime, wakeTime);
        const rem = typeof body.rem_minutes === "number" ? body.rem_minutes : null;
        const deep = typeof body.deep_minutes === "number" ? body.deep_minutes : null;
        const light = typeof body.light_minutes === "number" ? body.light_minutes : null;
        const awake = typeof body.awake_minutes === "number" ? body.awake_minutes : null;
        const score = computeSleepScore({
          durationMinutes: dur,
          targetHours: state.user_settings.sleep_hours_goal,
          remMinutes: rem,
          deepMinutes: deep,
          awakeMinutes: awake,
        });
        const sleep: SleepLog = {
          id: uuid(),
          date,
          bedtime,
          wake_time: wakeTime,
          duration_minutes: dur,
          rem_minutes: rem,
          deep_minutes: deep,
          light_minutes: light,
          awake_minutes: awake,
          score,
          notes: typeof body.notes === "string" ? body.notes : "",
          created_at: new Date().toISOString(),
        };
        state.sleep_logs.push(sleep);
        saveState(state);
        return jsonResponse({ sleep }, 201);
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : "Invalid sleep input" }, 400);
      }
    }
    if (method === "DELETE") {
      const id = url.searchParams.get("id");
      state.sleep_logs = state.sleep_logs.filter((s) => s.id !== id);
      saveState(state);
      return jsonResponse({ deleted: true });
    }
  }

  // Health
  if (path === "/api/health") {
    if (method === "GET") {
      const days = Number(url.searchParams.get("days") ?? 30);
      const cutoff = isoDaysAgo(Number.isFinite(days) && days > 0 ? days : 30);
      const logs = state.daily_health_logs
        .filter((h) => h.date >= cutoff)
        .sort((a, b) => b.date.localeCompare(a.date));
      return jsonResponse({ logs });
    }
    if (method === "PUT") {
      const date = String(body.date ?? "");
      if (!isValidIsoDate(date)) return jsonResponse({ error: "Valid YYYY-MM-DD date is required." }, 400);
      const existing = state.daily_health_logs.find((h) => h.date === date);
      const addWater = typeof body.add_water_ml === "number" ? body.add_water_ml : null;
      const nextWater =
        addWater !== null
          ? Math.max(0, Math.round((existing?.water_ml ?? 0) + addWater))
          : body.water_ml !== undefined
            ? (body.water_ml as number | null)
            : existing?.water_ml ?? null;

      const updated: DailyHealthLog = {
        id: existing?.id ?? uuid(),
        date,
        weight_kg: body.weight_kg !== undefined ? (body.weight_kg as number | null) : existing?.weight_kg ?? null,
        resting_hr: body.resting_hr !== undefined ? (body.resting_hr as number | null) : existing?.resting_hr ?? null,
        hrv_ms: body.hrv_ms !== undefined ? (body.hrv_ms as number | null) : existing?.hrv_ms ?? null,
        spo2_pct: body.spo2_pct !== undefined ? (body.spo2_pct as number | null) : existing?.spo2_pct ?? null,
        breathing_rate:
          body.breathing_rate !== undefined ? (body.breathing_rate as number | null) : existing?.breathing_rate ?? null,
        steps: body.steps !== undefined ? (body.steps as number | null) : existing?.steps ?? null,
        water_ml: nextWater,
        calories: body.calories !== undefined ? (body.calories as number | null) : existing?.calories ?? null,
        protein_g: body.protein_g !== undefined ? (body.protein_g as number | null) : existing?.protein_g ?? null,
        cardio_load: body.cardio_load !== undefined ? (body.cardio_load as number | null) : existing?.cardio_load ?? null,
        energy_score:
          body.energy_score !== undefined ? (body.energy_score as number | null) : existing?.energy_score ?? null,
        notes: typeof body.notes === "string" ? body.notes : existing?.notes ?? "",
        updated_at: new Date().toISOString(),
      };

      if (existing) {
        Object.assign(existing, updated);
      } else {
        state.daily_health_logs.push(updated);
      }
      saveState(state);
      return jsonResponse({ log: updated });
    }
  }

  // Coach
  if (path === "/api/coach") {
    const dash = buildOfflineDashboard(state);
    if (method === "GET") {
      return jsonResponse({
        messages: state.coach_messages,
        insights: dash.proactiveInsights,
        readiness: dash.readiness,
        geminiConfigured: false,
      });
    }
    if (method === "POST") {
      const msgText = typeof body.message === "string" ? body.message.trim() : "";
      if (!msgText) return jsonResponse({ error: "message is required." }, 400);

      const userMessage: CoachMessage = {
        id: uuid(),
        role: "user",
        content: msgText,
        mode: "local",
        created_at: new Date().toISOString(),
      };
      const h = dash.todayHealth;
      const lines = [
        `**Readiness:** ${dash.readiness.score}/100 (${dash.readiness.label}).`,
        dash.latestSleep
          ? `**Sleep:** Last log ${(dash.latestSleep.duration_minutes / 60).toFixed(1)}h (score ${dash.latestSleep.score}/100).`
          : "**Sleep:** No sleep logged yet.",
        `**Training:** ${dash.weeklyWorkouts}/${state.user_settings.weekly_workout_goal} workouts in the last 7 days.`,
        `**Today:** Steps ${h?.steps ?? 0}/${state.user_settings.daily_step_goal}, Water ${h?.water_ml ?? 0}/${state.user_settings.daily_water_ml_goal} ml.`,
      ];
      const assistantMessage: CoachMessage = {
        id: uuid(),
        role: "assistant",
        content: lines.join("\n\n"),
        mode: "local",
        created_at: new Date().toISOString(),
      };
      state.coach_messages.push(userMessage, assistantMessage);
      saveState(state);
      return jsonResponse({ userMessage, assistantMessage }, 201);
    }
  }

  // Export
  if (path === "/api/export" && method === "GET") {
    const format = url.searchParams.get("format") ?? "json";
    if (format === "workouts-csv") {
      const exMap = new Map(state.exercise_templates.map((e) => [e.id, e]));
      const wUnit: WeightUnit = state.user_settings.weight_unit;
      const dUnit: DistanceUnit = state.user_settings.distance_unit;
      const lines = [
        `workout_id,workout_title,started_at,exercise_name,set_order,set_type,weight_${wUnit},reps,duration_seconds,distance_${dUnit},is_pr`,
      ];
      for (const w of state.workouts) {
        const hw = hydrateWorkout(state, w);
        for (const we of hw.exercises ?? []) {
          const ex = exMap.get(we.exercise_id);
          for (const s of we.sets) {
            lines.push(
              [
                w.id,
                w.title,
                w.started_at,
                ex?.name ?? "Exercise",
                s.set_order,
                s.set_type,
                s.weight_kg !== null ? (wUnit === "lbs" ? kgToLbs(s.weight_kg) : s.weight_kg) : "",
                s.reps ?? "",
                s.duration_seconds ?? "",
                s.distance_meters !== null ? metersToDisplayDistance(s.distance_meters, dUnit) : "",
                s.is_pr,
              ]
                .map(csvCell)
                .join(",")
            );
          }
        }
      }
      return new Response(lines.join("\n"), {
        status: 200,
        headers: { "Content-Type": "text/csv; charset=utf-8" },
      });
    }

    if (format === "health-csv") {
      const wUnit: WeightUnit = state.user_settings.weight_unit;
      const lines = [`date,weight_${wUnit},resting_hr,hrv_ms,steps,water_ml,calories,protein_g,notes`];
      for (const h of state.daily_health_logs) {
        lines.push(
          [
            h.date,
            h.weight_kg !== null ? (wUnit === "lbs" ? kgToLbs(h.weight_kg) : h.weight_kg) : "",
            h.resting_hr ?? "",
            h.hrv_ms ?? "",
            h.steps ?? "",
            h.water_ml ?? "",
            h.calories ?? "",
            h.protein_g ?? "",
            h.notes,
          ]
            .map(csvCell)
            .join(",")
        );
      }
      return new Response(lines.join("\n"), {
        status: 200,
        headers: { "Content-Type": "text/csv; charset=utf-8" },
      });
    }

    const backup: BackupPayload = {
      schema_version: 1,
      exported_at: new Date().toISOString(),
      app: "PulseLift",
      user_settings: state.user_settings,
      exercise_templates: state.exercise_templates,
      routine_folders: state.routine_folders,
      routines: state.routines,
      routine_exercises: state.routine_exercises,
      workouts: state.workouts,
      workout_exercises: state.workout_exercises,
      workout_sets: state.workout_sets,
      sleep_logs: state.sleep_logs,
      daily_health_logs: state.daily_health_logs,
      coach_messages: state.coach_messages,
    };
    return jsonResponse(backup);
  }

  // Import
  if (path === "/api/import" && method === "POST") {
    if (body.mode !== "restore" && body.mode !== "merge") {
      return jsonResponse({ error: "mode is required and must be 'restore' or 'merge'." }, 400);
    }
    const payload = body.payload as BackupPayload | undefined;
    if (!payload || payload.schema_version !== 1 || !Array.isArray(payload.workouts)) {
      return jsonResponse({ error: "Invalid backup payload." }, 400);
    }

    if (body.mode === "restore") {
      const next: OfflineDbState = {
        schema_version: 1,
        user_settings: body.preserveSettings ? state.user_settings : payload.user_settings,
        exercise_templates: payload.exercise_templates ?? [],
        routine_folders: payload.routine_folders ?? [],
        routines: payload.routines ?? [],
        routine_exercises: payload.routine_exercises ?? [],
        workouts: payload.workouts ?? [],
        workout_exercises: payload.workout_exercises ?? [],
        workout_sets: payload.workout_sets ?? [],
        sleep_logs: payload.sleep_logs ?? [],
        daily_health_logs: payload.daily_health_logs ?? [],
        coach_messages: payload.coach_messages ?? [],
      };
      recomputePRs(next, next.exercise_templates.map((e) => e.id));
      saveState(next);
      return jsonResponse({
        ok: true,
        mode: "restore",
        importedCounts: {
          workouts: next.workouts.length,
          routines: next.routines.length,
          sleep_logs: next.sleep_logs.length,
        },
      });
    }

    // Merge mode
    const mergeById = <T extends { id: string }>(target: T[], incoming: T[]) => {
      const map = new Map(target.map((x) => [x.id, x]));
      for (const item of incoming) map.set(item.id, item);
      return Array.from(map.values());
    };
    if (!body.preserveSettings && payload.user_settings) {
      state.user_settings = payload.user_settings;
    }
    state.exercise_templates = mergeById(state.exercise_templates, payload.exercise_templates ?? []);
    state.routine_folders = mergeById(state.routine_folders, payload.routine_folders ?? []);
    state.routines = mergeById(state.routines, payload.routines ?? []);
    state.routine_exercises = mergeById(state.routine_exercises, payload.routine_exercises ?? []);
    state.workouts = mergeById(state.workouts, payload.workouts ?? []);
    state.workout_exercises = mergeById(state.workout_exercises, payload.workout_exercises ?? []);
    state.workout_sets = mergeById(state.workout_sets, payload.workout_sets ?? []);
    state.sleep_logs = mergeById(state.sleep_logs, payload.sleep_logs ?? []);
    state.coach_messages = mergeById(state.coach_messages, payload.coach_messages ?? []);

    const healthByDate = new Map(state.daily_health_logs.map((h) => [h.date, h]));
    for (const h of payload.daily_health_logs ?? []) {
      const existing = healthByDate.get(h.date);
      if (!existing || Date.parse(h.updated_at) >= Date.parse(existing.updated_at)) {
        healthByDate.set(h.date, h);
      }
    }
    state.daily_health_logs = Array.from(healthByDate.values());
    recomputePRs(state, state.exercise_templates.map((e) => e.id));
    saveState(state);

    return jsonResponse({
      ok: true,
      mode: "merge",
      importedCounts: {
        workouts: (payload.workouts ?? []).length,
        routines: (payload.routines ?? []).length,
        sleep_logs: (payload.sleep_logs ?? []).length,
      },
    });
  }

  return jsonResponse({ error: `Unsupported offline endpoint: ${method} ${path}` }, 404);
}
