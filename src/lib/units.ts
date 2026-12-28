import type { DistanceUnit, ExerciseType, SetType, WeightUnit } from "./types";

const KG_TO_LBS = 2.2046226218;
const METERS_PER_MILE = 1609.344;

export function kgToLbs(kg: number): number {
  return Math.round(kg * KG_TO_LBS * 100) / 100;
}

export function lbsToKg(lbs: number): number {
  return Math.round((lbs / KG_TO_LBS) * 1000) / 1000;
}

export function formatWeight(kg: number | null | undefined, unit: WeightUnit): string {
  if (kg === null || kg === undefined || Number.isNaN(kg)) return "—";
  const val = unit === "lbs" ? kgToLbs(kg) : Math.round(kg * 10) / 10;
  return `${val} ${unit}`;
}

export function metersToDisplayDistance(meters: number, unit: DistanceUnit): number {
  if (!Number.isFinite(meters) || meters <= 0) return 0;
  const val = unit === "mi" ? meters / METERS_PER_MILE : meters / 1000;
  return Math.round(val * 100) / 100;
}

export function displayDistanceToMeters(val: number, unit: DistanceUnit): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  const meters = unit === "mi" ? val * METERS_PER_MILE : val * 1000;
  return Math.round(meters * 100) / 100;
}

export function formatDurationSeconds(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined || totalSeconds < 0 || !Number.isFinite(totalSeconds)) {
    return "0:00";
  }
  const secs = Math.floor(totalSeconds);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function computeEpley1RM(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) {
    return 0;
  }
  if (reps === 1) return Math.round(weightKg * 100) / 100;
  return Math.round(weightKg * (1 + reps / 30) * 100) / 100;
}

export function computeSetVolumeKg(
  exerciseType: ExerciseType,
  set: {
    set_type: SetType;
    weight_kg: number | null;
    reps: number | null;
    is_completed: number | boolean;
  }
): number {
  const completed = typeof set.is_completed === "boolean" ? set.is_completed : set.is_completed === 1;
  if (!completed || set.set_type === "warmup") return 0;
  if (exerciseType !== "weight_reps" && exerciseType !== "bodyweight_reps") return 0;

  const weight = set.weight_kg ?? 0;
  const reps = set.reps ?? 0;
  if (!Number.isFinite(weight) || !Number.isFinite(reps) || weight <= 0 || reps <= 0) return 0;
  return Math.round(weight * reps * 100) / 100;
}

export function computeSleepDurationMinutes(bedtimeHHMM: string, wakeTimeHHMM: string): number {
  const parse = (hhmm: string): number => {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
    if (!match) {
      throw new Error(`Invalid HH:MM time: ${hhmm}`);
    }
    return Number(match[1]) * 60 + Number(match[2]);
  };
  const bed = parse(bedtimeHHMM);
  const wake = parse(wakeTimeHHMM);
  let diff = wake - bed;
  if (diff <= 0) {
    diff += 24 * 60;
  }
  return diff;
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function finiteOrNull(val: number | null | undefined): number | null {
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

export function computeSleepScore(input: {
  durationMinutes: number;
  targetHours: number;
  remMinutes?: number | null;
  deepMinutes?: number | null;
  awakeMinutes?: number | null;
}): number {
  const targetHours = Number.isFinite(input.targetHours) && input.targetHours > 0 ? input.targetHours : 8;
  const targetMin = Math.max(60, targetHours * 60);
  const dur = Number.isFinite(input.durationMinutes) ? Math.max(0, input.durationMinutes) : 0;
  const durationRatio = clamp(dur / targetMin, 0, 1.1);
  const durationPoints = Math.min(1, durationRatio) * 70;

  const rem = finiteOrNull(input.remMinutes);
  const deep = finiteOrNull(input.deepMinutes);
  const awake = finiteOrNull(input.awakeMinutes);

  let restorativePoints = 20;
  if ((rem !== null && rem > 0) || (deep !== null && deep > 0)) {
    const totalRestorative = Math.max(0, rem ?? 0) + Math.max(0, deep ?? 0);
    const restorativeRatio = dur > 0 ? clamp(totalRestorative / (dur * 0.4), 0, 1) : 0;
    restorativePoints = restorativeRatio * 20;
  }

  let continuityPoints = 10;
  if (awake !== null && awake >= 0 && dur > 0) {
    const awakeRatio = awake / (dur + awake);
    continuityPoints = clamp((1 - awakeRatio * 3) * 10, 0, 10);
  }

  return Math.round(clamp(durationPoints + restorativePoints + continuityPoints, 0, 100));
}

export function computeReadinessScore(input: {
  latestSleepScore?: number | null;
  avgSleepMinutes3d?: number | null;
  targetSleepHours: number;
  latestRhr?: number | null;
  baselineRhr?: number | null;
  latestHrv?: number | null;
  baselineHrv?: number | null;
  recentHardWorkouts3d: number;
}): { score: number; label: "Peak" | "Ready" | "Moderate" | "Recover"; factors: string[] } {
  let score = 75;
  const factors: string[] = [];

  if (input.latestSleepScore !== null && input.latestSleepScore !== undefined && Number.isFinite(input.latestSleepScore)) {
    const delta = (input.latestSleepScore - 75) * 0.45;
    score += delta;
    if (input.latestSleepScore >= 85) factors.push(`Strong last sleep (${input.latestSleepScore}/100)`);
    else if (input.latestSleepScore < 65) factors.push(`Low sleep score (${input.latestSleepScore}/100)`);
  } else if (input.avgSleepMinutes3d !== null && input.avgSleepMinutes3d !== undefined && Number.isFinite(input.avgSleepMinutes3d)) {
    const ratio = input.avgSleepMinutes3d / Math.max(60, input.targetSleepHours * 60);
    score += (clamp(ratio, 0.5, 1.1) - 0.85) * 40;
  } else {
    factors.push("Log sleep to calibrate readiness");
  }

  if (
    input.latestRhr !== null &&
    input.latestRhr !== undefined &&
    input.baselineRhr !== null &&
    input.baselineRhr !== undefined &&
    input.baselineRhr > 0
  ) {
    const rhrDiff = input.latestRhr - input.baselineRhr;
    score -= clamp(rhrDiff * 1.5, -10, 15);
    if (rhrDiff >= 5) factors.push(`Elevated RHR (+${Math.round(rhrDiff)} bpm vs baseline)`);
    else if (rhrDiff <= -2) factors.push("Low resting heart rate");
  }

  if (
    input.latestHrv !== null &&
    input.latestHrv !== undefined &&
    input.baselineHrv !== null &&
    input.baselineHrv !== undefined &&
    input.baselineHrv > 0
  ) {
    const hrvRatio = (input.latestHrv - input.baselineHrv) / input.baselineHrv;
    score += clamp(hrvRatio * 25, -15, 12);
    if (hrvRatio <= -0.15) factors.push("HRV suppressed below baseline");
    else if (hrvRatio >= 0.1) factors.push("HRV above baseline");
  }

  if (input.recentHardWorkouts3d >= 3) {
    score -= 10;
    factors.push(`${input.recentHardWorkouts3d} workouts in last 3 days`);
  } else if (input.recentHardWorkouts3d === 0) {
    score += 4;
    factors.push("Fresh legs — no recent training fatigue");
  } else {
    factors.push(`${input.recentHardWorkouts3d} workout(s) in last 3 days`);
  }

  const finalScore = Math.round(clamp(score, 0, 100));
  const label: "Peak" | "Ready" | "Moderate" | "Recover" =
    finalScore >= 80 ? "Peak" : finalScore >= 65 ? "Ready" : finalScore >= 50 ? "Moderate" : "Recover";

  return { score: finalScore, label, factors };
}

export function toLocalIsoDate(input: Date | string = new Date()): string {
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid date value: ${String(input)}`);
  }
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function todayIsoDate(): string {
  return toLocalIsoDate(new Date());
}

export function isValidIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}
