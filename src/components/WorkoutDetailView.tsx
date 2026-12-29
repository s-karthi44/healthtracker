"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Repeat, Trash2, Trophy } from "lucide-react";
import type { DistanceUnit, WeightUnit, Workout } from "@/lib/types";
import { apiFetch } from "@/lib/apiClient";
import {
  formatDurationSeconds,
  formatWeight,
  metersToDisplayDistance,
} from "@/lib/units";

export function WorkoutDetailView({
  workout,
  weightUnit,
  distanceUnit,
}: {
  workout: Workout;
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleDelete = async () => {
    if (!window.confirm(`Delete "${workout.title}"? Affected exercise PRs will be recalculated.`)) return;
    setDeleting(true);
    setErrorMsg("");
    try {
      const res = await apiFetch(`/api/workouts/${workout.id}`, { method: "DELETE" });
      if (res.ok) {
        router.push("/workout");
        router.refresh();
      } else {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error ?? "Failed to delete workout");
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <Link href="/workout" className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Workouts
          </Link>
          <h1 className="text-2xl font-bold text-white mt-1">{workout.title}</h1>
          <p className="text-sm text-slate-400">{new Date(workout.started_at).toLocaleString()}</p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href={`/workout/active?repeatWorkoutId=${workout.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2 text-sm"
          >
            <Repeat className="h-4 w-4" /> Repeat Workout
          </Link>
          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/40 text-slate-300 hover:text-rose-200 px-3.5 py-2 text-sm"
          >
            <Trash2 className="h-4 w-4" /> Delete
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Duration</div>
          <div className="text-lg font-bold text-white">{formatDurationSeconds(workout.duration_seconds)}</div>
        </div>
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Total Volume</div>
          <div className="text-lg font-bold text-white">{formatWeight(workout.total_volume_kg, weightUnit)}</div>
        </div>
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Completed Sets</div>
          <div className="text-lg font-bold text-white">{workout.set_count ?? 0}</div>
        </div>
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Personal Records</div>
          <div className="text-lg font-bold text-amber-300">{workout.pr_count ?? 0}</div>
        </div>
      </div>

      {workout.notes && (
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4 text-sm text-slate-300">
          {workout.notes}
        </div>
      )}

      {/* Exercise Breakdown */}
      <div className="space-y-4">
        {(workout.exercises ?? []).map((ex) => (
          <div key={ex.id} className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-3">
            <Link href={`/exercises/detail?id=${ex.exercise_id}`} className="font-bold text-base text-emerald-300 hover:underline">
              {ex.exercise_name}
            </Link>
            <div className="space-y-1.5">
              {ex.sets.map((s) => (
                <div
                  key={s.id}
                  className={`flex items-center justify-between rounded-xl px-3.5 py-2 text-sm ${
                    s.is_pr ? "bg-amber-500/15 border border-amber-500/30 text-amber-100" : "bg-slate-900/70 text-slate-200"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono text-slate-400 w-6">
                      {s.set_type === "warmup" ? "W" : s.set_type === "dropset" ? "D" : s.set_type === "failure" ? "F" : s.set_order}
                    </span>
                    <span>
                      {ex.exercise_type === "weight_reps" && `${formatWeight(s.weight_kg, weightUnit)} × ${s.reps ?? 0} reps`}
                      {ex.exercise_type === "bodyweight_reps" &&
                        `${s.weight_kg ? `+${formatWeight(s.weight_kg, weightUnit)} × ` : ""}${s.reps ?? 0} reps`}
                      {ex.exercise_type === "duration" && formatDurationSeconds(s.duration_seconds)}
                      {ex.exercise_type === "distance_duration" &&
                        `${metersToDisplayDistance(s.distance_meters ?? 0, distanceUnit)} ${distanceUnit} · ${formatDurationSeconds(s.duration_seconds)}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    {s.rpe !== null && <span className="text-slate-400">RPE {s.rpe}</span>}
                    {s.is_pr === 1 && (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                        <Trophy className="h-3.5 w-3.5" /> PR
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
