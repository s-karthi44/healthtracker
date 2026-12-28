import { describe, it, expect } from "vitest";
import {
  kgToLbs,
  lbsToKg,
  metersToDisplayDistance,
  displayDistanceToMeters,
  computeEpley1RM,
  computeSetVolumeKg,
  computeSleepDurationMinutes,
  computeSleepScore,
  computeReadinessScore,
  toLocalIsoDate,
} from "@/lib/units";

describe("unit conversions", () => {
  it("converts kg <-> lbs accurately", () => {
    const lbs = kgToLbs(100);
    expect(lbs).toBeCloseTo(220.46, 1);
    expect(lbsToKg(lbs)).toBeCloseTo(100, 1);
  });

  it("converts meters <-> km and mi accurately", () => {
    expect(metersToDisplayDistance(5000, "km")).toBeCloseTo(5, 3);
    expect(metersToDisplayDistance(1609.344, "mi")).toBeCloseTo(1, 3);
    expect(displayDistanceToMeters(2, "km")).toBe(2000);
    expect(displayDistanceToMeters(1, "mi")).toBeCloseTo(1609.344, 2);
  });
});

describe("strength calculations", () => {
  it("computes Epley 1RM accurately", () => {
    expect(computeEpley1RM(100, 5)).toBeCloseTo(116.67, 1);
    expect(computeEpley1RM(100, 1)).toBe(100);
    expect(computeEpley1RM(0, 10)).toBe(0);
    expect(computeEpley1RM(80, 0)).toBe(0);
  });

  it("excludes warmup and incomplete sets from volume", () => {
    expect(
      computeSetVolumeKg("weight_reps", {
        set_type: "normal",
        weight_kg: 100,
        reps: 5,
        is_completed: true,
      })
    ).toBe(500);

    expect(
      computeSetVolumeKg("weight_reps", {
        set_type: "warmup",
        weight_kg: 60,
        reps: 10,
        is_completed: true,
      })
    ).toBe(0);

    expect(
      computeSetVolumeKg("weight_reps", {
        set_type: "normal",
        weight_kg: 100,
        reps: 5,
        is_completed: false,
      })
    ).toBe(0);

    expect(
      computeSetVolumeKg("bodyweight_reps", {
        set_type: "normal",
        weight_kg: 0,
        reps: 12,
        is_completed: true,
      })
    ).toBe(0);

    expect(
      computeSetVolumeKg("bodyweight_reps", {
        set_type: "dropset",
        weight_kg: 15,
        reps: 8,
        is_completed: true,
      })
    ).toBe(120);
  });
});

describe("sleep and readiness engines", () => {
  it("computes cross-midnight sleep duration and rejects malformed HH:MM strings", () => {
    expect(computeSleepDurationMinutes("23:30", "06:45")).toBe(435);
    expect(computeSleepDurationMinutes("00:15", "07:15")).toBe(420);
    expect(() => computeSleepDurationMinutes("23:", "07:00")).toThrow();
    expect(() => computeSleepDurationMinutes("23:30:00", "07:00")).toThrow();
  });

  it("handles NaN or partial sleep stages without NaN and formats local ISO dates", () => {
    const scoreWithNaN = computeSleepScore({
      durationMinutes: 480,
      targetHours: 8,
      remMinutes: Number.NaN,
      deepMinutes: 80,
      awakeMinutes: Number.NaN,
    });
    expect(Number.isFinite(scoreWithNaN)).toBe(true);
    expect(toLocalIsoDate(new Date(2026, 11, 29, 0, 5, 0))).toBe("2026-12-29");
  });

  it("handles missing or partial sleep stages without NaN and clamps 0..100", () => {
    const scoreNoStages = computeSleepScore({
      durationMinutes: 480,
      targetHours: 8,
      remMinutes: null,
      deepMinutes: null,
      awakeMinutes: null,
    });
    expect(scoreNoStages).toBeGreaterThanOrEqual(80);
    expect(scoreNoStages).toBeLessThanOrEqual(100);

    const scorePoor = computeSleepScore({
      durationMinutes: 180,
      targetHours: 8,
      remMinutes: 10,
      deepMinutes: 10,
      awakeMinutes: 90,
    });
    expect(scorePoor).toBeGreaterThanOrEqual(0);
    expect(scorePoor).toBeLessThan(60);
  });

  it("computes readiness label from sleep, vitals, and training load", () => {
    const peak = computeReadinessScore({
      latestSleepScore: 92,
      avgSleepMinutes3d: 470,
      targetSleepHours: 8,
      latestRhr: 54,
      baselineRhr: 56,
      latestHrv: 68,
      baselineHrv: 60,
      recentHardWorkouts3d: 1,
    });
    expect(peak.score).toBeGreaterThanOrEqual(80);
    expect(peak.label).toBe("Peak");

    const recover = computeReadinessScore({
      latestSleepScore: 45,
      avgSleepMinutes3d: 310,
      targetSleepHours: 8,
      latestRhr: 68,
      baselineRhr: 56,
      latestHrv: 34,
      baselineHrv: 60,
      recentHardWorkouts3d: 4,
    });
    expect(recover.score).toBeLessThan(55);
    expect(recover.label).toBe("Recover");
  });
});
