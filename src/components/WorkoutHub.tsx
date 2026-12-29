"use client";

import Link from "next/link";
import { Calendar, Dumbbell, Play, Plus, Trophy } from "lucide-react";
import type { Routine, RoutineFolder, WeightUnit, Workout } from "@/lib/types";
import { formatDurationSeconds, formatWeight } from "@/lib/units";

export function WorkoutHub({
  workouts,
  routines,
  folders,
  weightUnit,
}: {
  workouts: Workout[];
  routines: Routine[];
  folders: RoutineFolder[];
  weightUnit: WeightUnit;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Workout</h1>
          <p className="text-sm text-slate-400">Start an empty session, launch from a routine, or review past sessions</p>
        </div>
        <Link
          href="/workout/active"
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2.5 text-sm"
        >
          <Plus className="h-4 w-4" /> Start Empty Workout
        </Link>
      </div>

      {/* Quick Start Routines */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">Start From Routine</h2>
          <Link href="/routines" className="text-xs text-emerald-400 hover:text-emerald-300">
            Manage Routines
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {routines.map((r) => {
            const folder = folders.find((f) => f.id === r.folder_id);
            return (
              <div key={r.id} className="rounded-2xl bg-[#111827] border border-slate-800 p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  {folder && <div className="text-[11px] text-cyan-400 font-medium">{folder.name}</div>}
                  <div className="font-semibold text-sm text-white truncate">{r.name}</div>
                  <div className="text-xs text-slate-400">{r.exercises?.length ?? 0} exercises</div>
                </div>
                <Link
                  href={`/workout/active?routineId=${r.id}`}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 px-3 py-2 text-xs font-semibold shrink-0"
                >
                  <Play className="h-3.5 w-3.5" /> Start
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* Workout History */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
          Workout History ({workouts.length})
        </h2>
        {workouts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-400">
            No completed workouts yet. Hit &ldquo;Start Empty Workout&rdquo; or pick a routine above.
          </div>
        ) : (
          <div className="space-y-3">
            {workouts.map((w) => (
              <Link
                key={w.id}
                href={`/workout/detail?id=${w.id}`}
                className="block rounded-2xl bg-[#111827] hover:bg-slate-900 border border-slate-800/90 p-4 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-emerald-400">
                      <Dumbbell className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">{w.title}</div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-400">
                        <Calendar className="h-3 w-3" />
                        <span>{w.started_at.slice(0, 10)}</span>
                      </div>
                    </div>
                  </div>
                  {(w.pr_count ?? 0) > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 px-2.5 py-0.5 text-xs font-semibold">
                      <Trophy className="h-3 w-3" /> {w.pr_count} PR
                    </span>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-300">
                  <span>Duration: {formatDurationSeconds(w.duration_seconds)}</span>
                  <span>Volume: {formatWeight(w.total_volume_kg, weightUnit)}</span>
                  <span>Exercises: {w.exercise_count ?? 0}</span>
                  <span>Sets: {w.set_count ?? 0}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
