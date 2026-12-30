"use client";

import { useState } from "react";
import { Check, Edit3, Flame, Grid3X3, Plus, Table2, Trash2, Trophy } from "lucide-react";
import { buildMonthCalendarGrid } from "@/lib/habitMath";
import type { ConsistencyHeatmap, HabitColor, HabitWithStats, MonthlySheetSummary } from "@/lib/fitnessOsTypes";
import { MonthlyWeeklySheetView } from "./MonthlyWeeklySheetView";

const COLOR_MAP: Record<
  HabitColor,
  { cell: string; bar: string; badge: string; btnDone: string }
> = {
  amber: {
    cell: "bg-amber-400 text-slate-950",
    bar: "bg-amber-400",
    badge: "text-amber-300",
    btnDone: "bg-amber-500/20 text-amber-200 border-amber-500/40",
  },
  blue: {
    cell: "bg-sky-400 text-slate-950",
    bar: "bg-sky-400",
    badge: "text-sky-300",
    btnDone: "bg-sky-500/20 text-sky-200 border-sky-500/40",
  },
  orange: {
    cell: "bg-orange-400 text-slate-950",
    bar: "bg-orange-400",
    badge: "text-orange-300",
    btnDone: "bg-orange-500/20 text-orange-200 border-orange-500/40",
  },
  emerald: {
    cell: "bg-emerald-400 text-slate-950",
    bar: "bg-emerald-400",
    badge: "text-emerald-300",
    btnDone: "bg-emerald-500/20 text-emerald-200 border-emerald-500/40",
  },
  pink: {
    cell: "bg-pink-400 text-slate-950",
    bar: "bg-pink-400",
    badge: "text-pink-300",
    btnDone: "bg-pink-500/20 text-pink-200 border-pink-500/40",
  },
  violet: {
    cell: "bg-violet-400 text-slate-950",
    bar: "bg-violet-400",
    badge: "text-violet-300",
    btnDone: "bg-violet-500/20 text-violet-200 border-violet-500/40",
  },
  cyan: {
    cell: "bg-cyan-400 text-slate-950",
    bar: "bg-cyan-400",
    badge: "text-cyan-300",
    btnDone: "bg-cyan-500/20 text-cyan-200 border-cyan-500/40",
  },
};

const HEATMAP_LEVELS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "bg-[#2a2a2a] border-white/5",
  1: "bg-emerald-950 border-emerald-900/60",
  2: "bg-emerald-700/80 border-emerald-600/50",
  3: "bg-emerald-500 border-emerald-400/60",
  4: "bg-emerald-400 border-emerald-300/80",
};

const DOW_LABELS = ["M", "T", "W", "T", "F", "S", "S"];

export function HabitTrackingSection({
  habits,
  monthlySheet,
  heatmap30,
  heatmap90,
  todayDate,
  affirmationQuote,
  onChangeMonth,
  onToggleCheckin,
  onUpdateMonthlyGoal,
  onSaveAffirmation,
  onOpenNewHabit,
  onEditHabit,
  onDeleteHabit,
  externalTab,
}: {
  habits: HabitWithStats[];
  monthlySheet: MonthlySheetSummary;
  heatmap30: ConsistencyHeatmap;
  heatmap90: ConsistencyHeatmap;
  todayDate: string;
  affirmationQuote: string;
  onChangeMonth: (monthIso: string) => Promise<void>;
  onToggleCheckin: (habitId: string, date: string) => Promise<void>;
  onUpdateMonthlyGoal: (habitId: string, monthlyGoal: number) => Promise<void>;
  onSaveAffirmation: (quote: string) => Promise<void>;
  onOpenNewHabit: () => void;
  onEditHabit: (habit: HabitWithStats) => void;
  onDeleteHabit: (habitId: string) => Promise<void>;
  externalTab?: "habits" | "sheet" | "heatmap30" | "heatmap90" | "manage";
}) {
  const [tab, setTab] = useState<"habits" | "sheet" | "heatmap30" | "heatmap90" | "manage">(externalTab ?? "habits");
  const activeTab = externalTab && externalTab !== tab ? tab : tab;
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [todayYear, todayMonth] = todayDate.split("-").map(Number);

  const handleToggle = async (habitId: string, date: string) => {
    const key = `${habitId}-${date}`;
    setBusyKey(key);
    try {
      await onToggleCheckin(habitId, date);
    } finally {
      setBusyKey(null);
    }
  };

  const completedTodayCount = habits.filter((h) => h.stats.completedToday).length;
  const currentHeatmap = activeTab === "heatmap90" ? heatmap90 : heatmap30;

  return (
    <section id="section-habits" className="rounded-xl bg-[#202020] border border-white/[0.08] p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-emerald-500/20 text-emerald-400 text-xs">
            ✓
          </span>
          <h2 className="text-xs sm:text-sm font-semibold tracking-[0.18em] uppercase text-slate-200">
            HABIT-TRACKING
          </h2>
          <span className="text-xs text-slate-400">
            ({completedTodayCount}/{habits.length} done today)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab("habits")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              activeTab === "habits"
                ? "bg-white/15 text-white"
                : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            Habits
          </button>
          <button
            type="button"
            onClick={() => setTab("sheet")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors inline-flex items-center gap-1 ${
              activeTab === "sheet"
                ? "bg-white/15 text-white"
                : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <Table2 className="h-3 w-3" /> Monthly &amp; Weekly
          </button>
          <button
            type="button"
            onClick={() => setTab("heatmap30")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors inline-flex items-center gap-1 ${
              activeTab === "heatmap30"
                ? "bg-white/15 text-white"
                : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <Grid3X3 className="h-3 w-3" /> 30d Heatmap
          </button>
          <button
            type="button"
            onClick={() => setTab("heatmap90")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors inline-flex items-center gap-1 ${
              activeTab === "heatmap90"
                ? "bg-white/15 text-white"
                : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <Grid3X3 className="h-3 w-3" /> 90d Heatmap
          </button>
          <button
            type="button"
            onClick={() => setTab("manage")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              activeTab === "manage"
                ? "bg-white/15 text-white"
                : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            Manage
          </button>
          <button
            type="button"
            onClick={onOpenNewHabit}
            className="ml-1 inline-flex items-center gap-1 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-2.5 py-1 text-xs transition-colors"
          >
            <Plus className="h-3.5 w-3.5" /> New Habit
          </button>
        </div>
      </div>

      {habits.length === 0 ? (
        <div className="rounded-lg border border-dashed border-white/10 p-8 text-center text-sm text-slate-400">
          No habits yet. Click <span className="text-emerald-400 font-medium">+ New Habit</span> to create your first daily habit.
        </div>
      ) : activeTab === "sheet" ? (
        <MonthlyWeeklySheetView
          sheet={monthlySheet}
          todayDate={todayDate}
          affirmationQuote={affirmationQuote}
          busyKey={busyKey}
          onChangeMonth={onChangeMonth}
          onToggleCheckin={handleToggle}
          onUpdateMonthlyGoal={onUpdateMonthlyGoal}
          onSaveAffirmation={onSaveAffirmation}
        />
      ) : activeTab === "habits" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {habits.map((h) => {
            const theme = COLOR_MAP[h.color] ?? COLOR_MAP.emerald;
            const cells = buildMonthCalendarGrid(todayYear, todayMonth - 1, h.completedDates, todayDate);
            const pct = h.stats.monthTarget > 0 ? Math.round((h.stats.monthCount / h.stats.monthTarget) * 100) : 0;

            return (
              <div
                key={h.id}
                className="rounded-xl bg-[#252525] border border-white/[0.08] p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  {/* Card Title & Edit/Delete */}
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm shrink-0">{h.icon}</span>
                      <span className="text-sm font-semibold text-white truncate">{h.name}</span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditHabit(h)}
                        className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10"
                        title="Edit habit"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteHabit(h.id)}
                        className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-white/10"
                        title="Delete habit"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {/* Today Status + Streak Counter */}
                  <div className="space-y-1 text-[11px]">
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <span className={h.stats.completedToday ? theme.badge : "text-slate-500"}>
                        {h.stats.completedToday ? "☑ Completed today" : "☐ Not done today"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-400">
                      <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                        <Flame className="h-3 w-3" /> {h.stats.currentStreak}d streak
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <Trophy className="h-3 w-3 text-slate-500" /> Best {h.stats.bestStreak}d
                      </span>
                    </div>
                    <div className="text-slate-400 leading-tight">
                      <div>Stats This Month = <span className="text-slate-200 font-medium">{h.stats.monthCount}</span></div>
                      <div>Stats This Year = <span className="text-slate-200 font-medium">{h.stats.yearCount}</span></div>
                    </div>
                  </div>

                  {/* Mini Monthly Calendar Grid */}
                  <div className="pt-1">
                    <div className="grid grid-cols-7 gap-1 mb-1">
                      {DOW_LABELS.map((d, idx) => (
                        <div key={idx} className="text-[9px] text-center text-slate-500 font-medium">
                          {d}
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-1">
                      {cells.map((c, idx) =>
                        c.day === null ? (
                          <div key={`empty-${idx}`} className="h-4" />
                        ) : (
                          <button
                            key={c.date}
                            type="button"
                            disabled={c.isFuture || busyKey === `${h.id}-${c.date}`}
                            onClick={() => c.date && handleToggle(h.id, c.date)}
                            title={`${c.date}${c.completed ? " (Completed)" : ""}`}
                            className={`h-4 rounded-[3px] text-[9px] font-semibold flex items-center justify-center transition-all ${
                              c.completed
                                ? theme.cell
                                : c.isToday
                                  ? "bg-[#323232] text-white ring-1 ring-white/40 hover:bg-white/20"
                                  : c.isFuture
                                    ? "bg-[#1e1e1e] text-slate-600 cursor-not-allowed"
                                    : "bg-[#2f2f2f] text-slate-400 hover:bg-white/15"
                            }`}
                          >
                            {c.day}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>

                {/* Progress Bar + 1-Click Check-in CTA */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2 text-[10px] text-slate-300">
                    <span className="w-2.5 h-2.5 rounded-full bg-white/15 inline-block shrink-0" />
                    <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div className={`h-full ${theme.bar}`} style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                    <span className="tabular-nums text-slate-400">
                      {pct}% ({h.stats.monthCount}/{h.stats.monthTarget})
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={busyKey === `${h.id}-${todayDate}`}
                    onClick={() => handleToggle(h.id, todayDate)}
                    className={`w-full py-1.5 px-2.5 rounded-lg text-xs font-medium border transition-colors flex items-center justify-center gap-1.5 ${
                      h.stats.completedToday
                        ? theme.btnDone
                        : "bg-[#1b1b1b] border-white/10 text-slate-200 hover:bg-white/10"
                    }`}
                  >
                    {h.stats.completedToday ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Completed
                      </>
                    ) : (
                      "Mark as completed"
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : activeTab === "heatmap30" || activeTab === "heatmap90" ? (
        <div className="space-y-5">
          {/* Aggregate GitHub-style Contribution Grid */}
          <div className="rounded-xl bg-[#252525] border border-white/[0.08] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-white">
                  Past {currentHeatmap.days} Days Consistency Graph
                </div>
                <div className="text-xs text-slate-400">
                  {currentHeatmap.totalCompletions} total check-ins · {currentHeatmap.averageRate}% daily consistency
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <span>Less</span>
                {([0, 1, 2, 3, 4] as const).map((lvl) => (
                  <span key={lvl} className={`h-3 w-3 rounded-[3px] border ${HEATMAP_LEVELS[lvl]}`} />
                ))}
                <span>More</span>
              </div>
            </div>

            <div className="grid grid-cols-10 sm:grid-cols-15 md:grid-cols-18 lg:grid-cols-30 gap-1.5">
              {currentHeatmap.cells.map((cell) => (
                <div
                  key={cell.date}
                  title={`${cell.date}: ${cell.completedCount}/${cell.totalHabits} habits (${Math.round(cell.ratio * 100)}%)`}
                  className={`aspect-square rounded-[4px] border ${HEATMAP_LEVELS[cell.level]} transition-transform hover:scale-110`}
                />
              ))}
            </div>
          </div>

          {/* Per-Habit Streak + 30/90d Strip */}
          <div className="space-y-2.5">
            {habits.map((h) => {
              const theme = COLOR_MAP[h.color] ?? COLOR_MAP.emerald;
              const set = new Set(h.completedDates);
              const rate = activeTab === "heatmap90" ? h.stats.completionRate90d : h.stats.completionRate30d;
              return (
                <div
                  key={h.id}
                  className="rounded-xl bg-[#252525] border border-white/[0.08] p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span>{h.icon}</span>
                      <span className="text-sm font-semibold text-white">{h.name}</span>
                      <span className="text-xs text-amber-300 font-medium">🔥 {h.stats.currentStreak}d</span>
                      <span className="text-xs text-slate-400">Best {h.stats.bestStreak}d</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-slate-300 font-medium">{rate}% consistency</span>
                      <button
                        type="button"
                        onClick={() => handleToggle(h.id, todayDate)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                          h.stats.completedToday
                            ? theme.btnDone
                            : "bg-[#1b1b1b] border-white/10 text-slate-200 hover:bg-white/10"
                        }`}
                      >
                        {h.stats.completedToday ? "✓ Done Today" : "Tick Today"}
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {currentHeatmap.cells.map((cell) => {
                      const done = set.has(cell.date);
                      return (
                        <button
                          key={`${h.id}-${cell.date}`}
                          type="button"
                          onClick={() => handleToggle(h.id, cell.date)}
                          title={`${h.name} — ${cell.date}: ${done ? "Completed" : "Missed"} (click to toggle)`}
                          className={`h-3 w-3 rounded-[2px] transition-colors ${
                            done ? theme.bar : "bg-[#303030] hover:bg-white/20"
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Manage Habits CRUD Table */
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="py-2 px-2">Habit</th>
                <th className="py-2 px-2">Current Streak</th>
                <th className="py-2 px-2">Best Streak</th>
                <th className="py-2 px-2">30d Rate</th>
                <th className="py-2 px-2">Today</th>
                <th className="py-2 px-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {habits.map((h) => (
                <tr key={h.id} className="hover:bg-white/[0.03]">
                  <td className="py-2.5 px-2 font-medium text-white">
                    {h.icon} {h.name}
                  </td>
                  <td className="py-2.5 px-2 text-amber-300">{h.stats.currentStreak} days</td>
                  <td className="py-2.5 px-2 text-slate-300">{h.stats.bestStreak} days</td>
                  <td className="py-2.5 px-2 text-slate-300">{h.stats.completionRate30d}%</td>
                  <td className="py-2.5 px-2">
                    <button
                      type="button"
                      onClick={() => handleToggle(h.id, todayDate)}
                      className={`px-2 py-0.5 rounded border text-[11px] ${
                        h.stats.completedToday
                          ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                          : "bg-white/5 border-white/10 text-slate-300"
                      }`}
                    >
                      {h.stats.completedToday ? "Done" : "Mark"}
                    </button>
                  </td>
                  <td className="py-2.5 px-2 text-right space-x-1">
                    <button
                      type="button"
                      onClick={() => onEditHabit(h)}
                      className="px-2 py-1 rounded bg-white/5 hover:bg-white/15 text-slate-200"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteHabit(h.id)}
                      className="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-300"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
