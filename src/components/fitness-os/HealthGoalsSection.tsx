"use client";

import { useState } from "react";
import { CheckCircle2, Edit3, Plus, Target, Trash2 } from "lucide-react";
import type { HealthGoal } from "@/lib/fitnessOsTypes";

function computeGoalPercent(goal: HealthGoal): number {
  const span = goal.target_value - goal.start_value;
  if (span === 0) return goal.is_completed ? 100 : 0;
  const pct = ((goal.current_value - goal.start_value) / span) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

function daysRemaining(deadline: string | null, todayDate: string): string {
  if (!deadline) return "No due date";
  const d1 = new Date(`${todayDate}T00:00:00Z`).getTime();
  const d2 = new Date(`${deadline}T00:00:00Z`).getTime();
  const diff = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
  if (diff < 0) return `${Math.abs(diff)} days overdue`;
  if (diff === 0) return "Due today";
  return `${diff} days left`;
}

export function HealthGoalsSection({
  goals,
  todayDate,
  onOpenNewGoal,
  onEditGoal,
  onToggleGoalDone,
  onDeleteGoal,
}: {
  goals: HealthGoal[];
  todayDate: string;
  onOpenNewGoal: () => void;
  onEditGoal: (goal: HealthGoal) => void;
  onToggleGoalDone: (goal: HealthGoal) => Promise<void>;
  onDeleteGoal: (id: string) => Promise<void>;
}) {
  const [tab, setTab] = useState<"current" | "completed">("current");
  const visible = goals.filter((g) => (tab === "completed" ? g.is_completed : !g.is_completed));

  return (
    <section id="section-goals" className="rounded-xl bg-[#202020] border border-white/[0.08] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Target className="h-4 w-4 text-rose-400" />
          <h2 className="text-xs sm:text-sm font-semibold tracking-[0.18em] uppercase text-slate-200">
            HEALTH-GOALS
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab("current")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              tab === "current" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            Current Goals ({goals.filter((g) => !g.is_completed).length})
          </button>
          <button
            type="button"
            onClick={() => setTab("completed")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              tab === "completed" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            Completed ({goals.filter((g) => g.is_completed).length})
          </button>
          <button
            type="button"
            onClick={onOpenNewGoal}
            className="ml-1 inline-flex items-center gap-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-medium px-2.5 py-1 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> New Goal
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-lg border border-dashed border-white/10 p-6 text-center text-xs text-slate-400">
          No {tab === "completed" ? "completed" : "active"} goals yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {visible.map((g) => {
            const pct = computeGoalPercent(g);
            return (
              <div
                key={g.id}
                className="rounded-xl bg-[#252525] border border-white/[0.08] p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="text-sm font-semibold text-white leading-snug">{g.title}</div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleGoalDone(g)}
                        className={`p-1 rounded ${
                          g.is_completed ? "text-emerald-400" : "text-slate-400 hover:text-emerald-400"
                        }`}
                        title={g.is_completed ? "Reopen goal" : "Mark completed"}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditGoal(g)}
                        className="p-1 rounded text-slate-400 hover:text-white"
                        title="Edit goal"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteGoal(g.id)}
                        className="p-1 rounded text-slate-400 hover:text-rose-400"
                        title="Delete goal"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1 text-[11px] text-slate-300">
                    <div>
                      Start: <span className="text-slate-400">{g.start_value} {g.unit}</span>
                    </div>
                    <div>
                      Current: <span className="text-white font-medium">{g.current_value} {g.unit}</span>
                    </div>
                    <div>
                      Target: <span className="text-emerald-300 font-medium">{g.target_value} {g.unit}</span>
                    </div>
                    <div>
                      Deadline: <span className="text-amber-300">{daysRemaining(g.deadline_date, todayDate)}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1 pt-1">
                  <div className="flex items-center gap-2 text-[11px]">
                    <div className="flex-1 h-2 rounded bg-white/10 overflow-hidden">
                      <div
                        className={`h-full ${g.is_completed ? "bg-emerald-400" : "bg-sky-400"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-slate-300 font-medium tabular-nums">{pct}%</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
