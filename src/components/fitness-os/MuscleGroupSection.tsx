"use client";

import { useState } from "react";
import Link from "next/link";
import { Dumbbell, Plus } from "lucide-react";
import type { MuscleGroupSummary } from "@/lib/fitnessOsTypes";
import { MuscleBodySvg } from "./MuscleBodySvg";

export function MuscleGroupSection({
  muscleGroups,
  onOpenNewExercise,
}: {
  muscleGroups: MuscleGroupSummary[];
  onOpenNewExercise: () => void;
}) {
  const [filter, setFilter] = useState<"Upper Body" | "Lower Body" | "All">("All");

  const visible =
    filter === "All" ? muscleGroups : muscleGroups.filter((m) => m.region === filter);

  return (
    <section id="section-muscles" className="rounded-xl bg-[#202020] border border-white/[0.08] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Dumbbell className="h-4 w-4 text-sky-400" />
          <h2 className="text-xs sm:text-sm font-semibold tracking-[0.18em] uppercase text-slate-200">
            MUSCLE-GROUP
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["Upper Body", "Lower Body", "All"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                filter === tab
                  ? "bg-white/15 text-white"
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              }`}
            >
              {tab === "All" ? "All Muscle Groups" : tab}
            </button>
          ))}
          <button
            type="button"
            onClick={onOpenNewExercise}
            className="ml-1 inline-flex items-center gap-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-medium px-2.5 py-1 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> Add Exercise
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {visible.map((m) => (
          <Link
            key={m.key}
            href="/exercises"
            className="rounded-xl bg-[#252525] border border-white/[0.08] hover:border-white/25 p-3 flex flex-col justify-between gap-2 transition-colors"
          >
            <div className="rounded-lg bg-[#1a1a1a] py-2">
              <MuscleBodySvg muscleKey={m.key} />
            </div>
            <div className="space-y-1">
              <div className="text-sm font-semibold text-white">{m.name}</div>
              <span className="inline-block rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                {m.region}
              </span>
              <div className="text-[11px] text-slate-400">
                Total Exercises: <span className="text-slate-200 font-medium">{m.exerciseCount}</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
