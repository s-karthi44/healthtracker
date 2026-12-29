"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Archive, Save, Trash2, Trophy } from "lucide-react";
import type { DistanceUnit, ExerciseTemplate, WeightUnit } from "@/lib/types";
import { apiFetch } from "@/lib/apiClient";
import {
  formatDurationSeconds,
  formatWeight,
  kgToLbs,
  metersToDisplayDistance,
} from "@/lib/units";
import { TrendLineChart } from "./SvgCharts";

interface ExerciseDetailProps {
  exercise: ExerciseTemplate;
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
  stats: {
    prs: {
      maxWeightKg: number | null;
      bestEst1RmKg: number | null;
      bestSetVolumeKg: number | null;
      bestSessionVolumeKg: number | null;
      maxReps: number | null;
      maxDurationSeconds: number | null;
      maxDistanceMeters: number | null;
      bestPaceSecPerKm: number | null;
    };
    series: Array<{
      date: string;
      maxWeightKg: number | null;
      est1RmKg: number | null;
      volumeKg: number;
      maxReps: number | null;
      maxDurationSec: number | null;
      maxDistanceMeters: number | null;
    }>;
    history: Array<{
      workout_id: string;
      workout_title: string;
      started_at: string;
      sets: Array<{
        id: string;
        set_order: number;
        set_type: string;
        weight_kg: number | null;
        reps: number | null;
        duration_seconds: number | null;
        distance_meters: number | null;
        rpe: number | null;
        is_pr: number;
      }>;
    }>;
  };
}

export function ExerciseDetailView({
  exercise,
  weightUnit,
  distanceUnit,
  stats,
}: ExerciseDetailProps) {
  const router = useRouter();
  const [notes, setNotes] = useState(exercise.notes);
  const [savedMsg, setSavedMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const saveNotes = async () => {
    setBusy(true);
    setSavedMsg("");
    setErrorMsg("");
    try {
      const res = await apiFetch(`/api/exercises/${exercise.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes }),
      });
      if (res.ok) setSavedMsg("Notes saved");
      else {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error ?? "Failed to save notes");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveOrDelete = async () => {
    const label = exercise.is_custom === 1 && stats.history.length === 0 ? "delete" : "archive";
    if (!window.confirm(`Are you sure you want to ${label} "${exercise.name}"?`)) return;
    setBusy(true);
    setErrorMsg("");
    try {
      const res = await apiFetch(`/api/exercises/${exercise.id}`, { method: "DELETE" });
      if (res.ok) {
        router.push("/exercises");
        router.refresh();
      } else {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error ?? `Failed to ${label} exercise`);
      }
    } finally {
      setBusy(false);
    }
  };

  const chartPoints = stats.series.map((pt) => {
    if (exercise.exercise_type === "weight_reps") {
      const v = pt.est1RmKg ?? pt.maxWeightKg ?? 0;
      return { label: pt.date, value: weightUnit === "lbs" ? kgToLbs(v) : v };
    }
    if (exercise.exercise_type === "bodyweight_reps") {
      return { label: pt.date, value: pt.maxReps ?? 0 };
    }
    if (exercise.exercise_type === "duration") {
      return { label: pt.date, value: pt.maxDurationSec ?? 0 };
    }
    return {
      label: pt.date,
      value: metersToDisplayDistance(pt.maxDistanceMeters ?? 0, distanceUnit),
    };
  });

  const chartTitle =
    exercise.exercise_type === "weight_reps"
      ? `Estimated 1RM Progression (${weightUnit})`
      : exercise.exercise_type === "bodyweight_reps"
        ? "Max Reps Progression"
        : exercise.exercise_type === "duration"
          ? "Duration Progression (sec)"
          : `Distance Progression (${distanceUnit})`;

  const chartUnit =
    exercise.exercise_type === "weight_reps"
      ? weightUnit
      : exercise.exercise_type === "bodyweight_reps"
        ? "reps"
        : exercise.exercise_type === "duration"
          ? "s"
          : distanceUnit;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <Link href="/exercises" className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Exercises
          </Link>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-white">{exercise.name}</h1>
            {exercise.is_archived === 1 && (
              <span className="rounded-lg bg-amber-500/15 text-amber-300 px-2 py-0.5 text-xs">Archived</span>
            )}
          </div>
          <p className="text-sm text-slate-400">
            {exercise.muscle_group} · {exercise.equipment} · {exercise.exercise_type.replace("_", " ")}
          </p>
        </div>

        {exercise.is_archived === 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={handleArchiveOrDelete}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/40 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-rose-200 transition-colors"
          >
            {exercise.is_custom === 1 && stats.history.length === 0 ? (
              <>
                <Trash2 className="h-3.5 w-3.5" /> Delete Custom Exercise
              </>
            ) : (
              <>
                <Archive className="h-3.5 w-3.5" /> Archive Exercise
              </>
            )}
          </button>
        )}
      </div>

      {/* PR Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {exercise.exercise_type === "weight_reps" && (
          <>
            <PrCard label="Heaviest Weight" value={formatWeight(stats.prs.maxWeightKg, weightUnit)} />
            <PrCard label="Best Est. 1RM" value={formatWeight(stats.prs.bestEst1RmKg, weightUnit)} />
            <PrCard label="Best Set Volume" value={formatWeight(stats.prs.bestSetVolumeKg, weightUnit)} />
            <PrCard label="Best Session Volume" value={formatWeight(stats.prs.bestSessionVolumeKg, weightUnit)} />
          </>
        )}
        {exercise.exercise_type === "bodyweight_reps" && (
          <>
            <PrCard label="Max Reps" value={stats.prs.maxReps !== null ? `${stats.prs.maxReps} reps` : "—"} />
            <PrCard label="Max Added Weight" value={formatWeight(stats.prs.maxWeightKg, weightUnit)} />
          </>
        )}
        {exercise.exercise_type === "duration" && (
          <PrCard label="Longest Hold / Time" value={stats.prs.maxDurationSeconds ? formatDurationSeconds(stats.prs.maxDurationSeconds) : "—"} />
        )}
        {exercise.exercise_type === "distance_duration" && (
          <>
            <PrCard
              label="Longest Distance"
              value={
                stats.prs.maxDistanceMeters
                  ? `${metersToDisplayDistance(stats.prs.maxDistanceMeters, distanceUnit)} ${distanceUnit}`
                  : "—"
              }
            />
            <PrCard
              label="Best Pace"
              value={
                stats.prs.bestPaceSecPerKm
                  ? `${formatDurationSeconds(
                      distanceUnit === "mi"
                        ? stats.prs.bestPaceSecPerKm * 1.609344
                        : stats.prs.bestPaceSecPerKm
                    )} /${distanceUnit}`
                  : "—"
              }
            />
          </>
        )}
      </div>
      {errorMsg && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Progression Chart */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-3">
        <h2 className="text-sm font-semibold text-white">{chartTitle}</h2>
        <TrendLineChart points={chartPoints} unit={chartUnit} color="#10b981" />
      </div>

      {/* Instructions & Personal Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-2">
          <h2 className="text-sm font-semibold text-white">Form &amp; Cues</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            {exercise.instructions || "No instructions recorded."}
          </p>
        </div>
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Personal Exercise Notes</h2>
            {savedMsg && <span className="text-xs text-emerald-400">{savedMsg}</span>}
          </div>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Seat height, grip width, cue reminders..."
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
          />
          <button
            type="button"
            disabled={busy}
            onClick={saveNotes}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-3.5 py-2 text-xs"
          >
            <Save className="h-3.5 w-3.5" /> Save Notes
          </button>
        </div>
      </div>

      {/* History */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-4">
        <h2 className="text-sm font-semibold text-white">Workout History</h2>
        {stats.history.length === 0 ? (
          <p className="text-sm text-slate-400">No completed sets recorded for this exercise yet.</p>
        ) : (
          <div className="space-y-3">
            {stats.history.map((h) => (
              <div key={h.workout_id} className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <Link href={`/workout/detail?id=${h.workout_id}`} className="font-semibold text-sm text-emerald-300 hover:underline">
                    {h.workout_title}
                  </Link>
                  <span className="text-xs text-slate-400">{h.started_at.slice(0, 10)}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {h.sets.map((s) => (
                    <span
                      key={s.id}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs ${
                        s.is_pr
                          ? "bg-amber-500/20 border border-amber-500/40 text-amber-200"
                          : "bg-slate-800 text-slate-300"
                      }`}
                    >
                      {s.set_type === "warmup" && <span className="text-amber-400 font-semibold">W</span>}
                      {exercise.exercise_type === "weight_reps" &&
                        `${formatWeight(s.weight_kg, weightUnit)} × ${s.reps ?? 0}`}
                      {exercise.exercise_type === "bodyweight_reps" &&
                        `${s.weight_kg ? `+${formatWeight(s.weight_kg, weightUnit)} × ` : ""}${s.reps ?? 0} reps`}
                      {exercise.exercise_type === "duration" && formatDurationSeconds(s.duration_seconds)}
                      {exercise.exercise_type === "distance_duration" &&
                        `${metersToDisplayDistance(s.distance_meters ?? 0, distanceUnit)} ${distanceUnit} · ${formatDurationSeconds(s.duration_seconds)}`}
                      {s.is_pr === 1 && <Trophy className="h-3 w-3 text-amber-300" />}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PrCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4">
      <div className="text-xs text-slate-400 flex items-center gap-1">
        <Trophy className="h-3.5 w-3.5 text-amber-400" /> {label}
      </div>
      <div className="mt-1 text-lg font-bold text-white">{value}</div>
    </div>
  );
}
