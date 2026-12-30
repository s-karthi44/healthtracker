"use client";

import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, Edit3, Flame, Sparkles, Trophy } from "lucide-react";
import type { MonthlySheetSummary } from "@/lib/fitnessOsTypes";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function MonthlyWeeklySheetView({
  sheet,
  todayDate,
  affirmationQuote,
  busyKey,
  onChangeMonth,
  onToggleCheckin,
  onUpdateMonthlyGoal,
  onSaveAffirmation,
}: {
  sheet: MonthlySheetSummary;
  todayDate: string;
  affirmationQuote: string;
  busyKey: string | null;
  onChangeMonth: (monthIso: string) => Promise<void>;
  onToggleCheckin: (habitId: string, date: string) => Promise<void>;
  onUpdateMonthlyGoal: (habitId: string, monthlyGoal: number) => Promise<void>;
  onSaveAffirmation: (quote: string) => Promise<void>;
}) {
  const [selectedWeek, setSelectedWeek] = useState<number | "all">("all");
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [goalInput, setGoalInput] = useState("");
  const [editingQuote, setEditingQuote] = useState(false);
  const [quoteInput, setQuoteInput] = useState(affirmationQuote);

  const shiftMonth = async (delta: number) => {
    const dt = new Date(Date.UTC(sheet.year, sheet.month - 1 + delta, 1));
    await onChangeMonth(dt.toISOString().slice(0, 7));
  };

  const handleSelectMonthYear = async (nextYear: number, nextMonth: number) => {
    await onChangeMonth(`${nextYear}-${String(nextMonth).padStart(2, "0")}`);
  };

  const visibleDays =
    selectedWeek === "all"
      ? sheet.dailyStats
      : sheet.dailyStats.filter((d) => d.weekNumber === selectedWeek);

  return (
    <div className="space-y-4">
      {/* Top Row: Month/Year Controls + Affirmation + Monthly Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Month & Year + Affirmation */}
        <div className="lg:col-span-5 rounded-xl bg-[#252525] border border-white/[0.08] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="p-1.5 rounded-lg bg-[#1b1b1b] border border-white/10 text-slate-300 hover:text-white"
                title="Previous month"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <select
                value={sheet.month}
                onChange={(e) => handleSelectMonthYear(sheet.year, Number(e.target.value))}
                className="rounded-lg bg-[#1b1b1b] border border-white/10 px-2 py-1 text-xs font-semibold text-white"
                aria-label="Select month"
              >
                {MONTH_NAMES.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={sheet.year}
                onChange={(e) => handleSelectMonthYear(Number(e.target.value), sheet.month)}
                className="rounded-lg bg-[#1b1b1b] border border-white/10 px-2 py-1 text-xs font-semibold text-white"
                aria-label="Select year"
              >
                {[sheet.year - 1, sheet.year, sheet.year + 1].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="p-1.5 rounded-lg bg-[#1b1b1b] border border-white/10 text-slate-300 hover:text-white"
                title="Next month"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => onChangeMonth(todayDate.slice(0, 7))}
              className="text-[11px] text-emerald-400 hover:underline"
            >
              This Month
            </button>
          </div>

          <div className="rounded-lg bg-[#1c1c1c] border border-white/[0.06] p-2.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1 font-medium text-amber-300">
                <Sparkles className="h-3 w-3" /> I am ...
              </span>
              <button
                type="button"
                onClick={() => {
                  setQuoteInput(affirmationQuote);
                  setEditingQuote((v) => !v);
                }}
                className="text-slate-400 hover:text-white"
                title="Edit affirmation"
              >
                <Edit3 className="h-3 w-3" />
              </button>
            </div>
            {editingQuote ? (
              <div className="flex gap-1.5">
                <input
                  value={quoteInput}
                  onChange={(e) => setQuoteInput(e.target.value)}
                  className="flex-1 rounded bg-[#141414] border border-white/15 px-2 py-1 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await onSaveAffirmation(quoteInput);
                    setEditingQuote(false);
                  }}
                  className="px-2.5 py-1 rounded bg-emerald-500 text-slate-950 font-semibold text-xs"
                >
                  Save
                </button>
              </div>
            ) : (
              <p className="text-xs italic text-slate-200">{affirmationQuote}</p>
            )}
          </div>
        </div>

        {/* Monthly Overall Progress + Weekly Breakdown */}
        <div className="lg:col-span-7 rounded-xl bg-[#252525] border border-white/[0.08] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Daily Progress ({MONTH_NAMES[sheet.month - 1]} {sheet.year})
              </div>
              <div className="flex items-baseline gap-2.5 mt-0.5">
                <span className="text-2xl font-bold text-white tabular-nums">
                  {sheet.overallPct.toFixed(1)}%
                </span>
                <span className="text-xs text-slate-400 tabular-nums">
                  {sheet.totalCompleted} / {sheet.totalGoal} completed
                </span>
              </div>
            </div>
            <div className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-[11px] font-medium text-emerald-300">
              {sheet.over100Count > 0
                ? `Over 100% on ${sheet.over100Count} habit${sheet.over100Count > 1 ? "s" : ""} — keep going! 🚀`
                : "Tick habits daily to hit 100%+ 🚀"}
            </div>
          </div>

          {/* Weekly-Wise Cards (Week 1..5) */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {sheet.weeks.map((w) => {
              const active = selectedWeek === w.weekNumber;
              return (
                <button
                  key={w.weekNumber}
                  type="button"
                  onClick={() => setSelectedWeek(active ? "all" : w.weekNumber)}
                  className={`rounded-lg border p-2 text-left transition-colors ${
                    active
                      ? "bg-emerald-500/15 border-emerald-500/50"
                      : "bg-[#1c1c1c] border-white/[0.08] hover:border-white/20"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-white">{w.label}</span>
                    <span className="text-slate-400">
                      {w.startDay}–{w.endDay}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-emerald-300 mt-0.5 tabular-nums">
                    {w.pct.toFixed(1)}%
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden mt-1">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${Math.min(100, w.pct)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Daily Progress Bar Chart across the Month / Selected Week */}
      <div className="rounded-xl bg-[#252525] border border-white/[0.08] p-3.5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-200">
            Daily Completion Rate {selectedWeek === "all" ? "(Full Month)" : `(Week ${selectedWeek})`}
          </span>
          {selectedWeek !== "all" && (
            <button
              type="button"
              onClick={() => setSelectedWeek("all")}
              className="text-[11px] text-emerald-400 hover:underline"
            >
              Show Full Month
            </button>
          )}
        </div>
        <div className="flex items-end gap-1 h-20 pt-2">
          {visibleDays.map((d) => (
            <div
              key={d.date}
              className="flex-1 flex flex-col items-center gap-1 min-w-0 group"
              title={`${d.date}: ${d.completedCount}/${d.totalHabits} (${d.pct}%)`}
            >
              <div className="w-full h-14 flex items-end bg-[#1b1b1b] rounded-sm overflow-hidden">
                <div
                  className="w-full bg-gradient-to-t from-emerald-500 to-cyan-400 transition-all"
                  style={{ height: `${Math.max(d.pct > 0 ? 8 : 0, d.pct)}%` }}
                />
              </div>
              <span className="text-[9px] text-slate-400 tabular-nums">{d.day}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Spreadsheet Checkbox Matrix + Top 10 Habits */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Matrix */}
        <div className="xl:col-span-9 rounded-xl bg-[#252525] border border-white/[0.08] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-[#1e1e1e] text-slate-400">
                  <th className="sticky left-0 z-10 bg-[#1e1e1e] py-2 px-3 text-left min-w-[155px] font-semibold text-slate-200">
                    Daily Habits
                  </th>
                  {visibleDays.map((d) => (
                    <th key={`dow-${d.day}`} className="py-1 px-0.5 text-center font-normal min-w-[26px]">
                      <div className="text-[9px] text-slate-500">{d.dowLabel}</div>
                      <div className={`text-[10px] font-semibold ${d.date === todayDate ? "text-emerald-400" : "text-slate-300"}`}>
                        {d.day}
                      </div>
                    </th>
                  ))}
                  <th className="py-2 px-2 text-center font-semibold text-slate-300 border-l border-white/10">Goal</th>
                  <th className="py-2 px-2 text-center font-semibold text-slate-300">Progress</th>
                  <th className="py-2 px-2 text-center font-semibold text-slate-300">Count</th>
                  <th className="py-2 px-2 text-center font-semibold text-slate-300">Streak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {sheet.rows.map((row) => {
                  const rowDays =
                    selectedWeek === "all"
                      ? row.days
                      : row.days.filter((d) => {
                          const wk = Math.floor((d.day - 1) / 7) + 1;
                          return wk === selectedWeek;
                        });
                  return (
                    <tr key={row.habitId} className="hover:bg-white/[0.02]">
                      <td className="sticky left-0 z-10 bg-[#252525] py-2 px-3 font-medium text-white border-r border-white/[0.06]">
                        <div className="flex items-center gap-1.5 truncate max-w-[160px]">
                          <span>{row.icon}</span>
                          <span className="truncate">{row.name}</span>
                        </div>
                      </td>
                      {rowDays.map((cell) => {
                        const isBusy = busyKey === `${row.habitId}-${cell.date}`;
                        return (
                          <td key={cell.date} className="py-1.5 px-0.5 text-center">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onToggleCheckin(row.habitId, cell.date)}
                              title={`${row.name} (${cell.date})`}
                              className={`h-5 w-5 rounded-[4px] border inline-flex items-center justify-center transition-colors ${
                                cell.completed
                                  ? "bg-emerald-500 border-emerald-400 text-slate-950"
                                  : cell.date === todayDate
                                    ? "bg-[#1b1b1b] border-emerald-500/50 hover:bg-white/10"
                                    : "bg-[#1b1b1b] border-white/15 hover:bg-white/10"
                              }`}
                            >
                              {cell.completed && <Check className="h-3 w-3 stroke-[3]" />}
                            </button>
                          </td>
                        );
                      })}

                      {/* Editable Monthly Goal */}
                      <td className="py-1.5 px-2 text-center border-l border-white/10">
                        {editingGoalId === row.habitId ? (
                          <input
                            type="number"
                            min={1}
                            max={31}
                            value={goalInput}
                            onChange={(e) => setGoalInput(e.target.value)}
                            onBlur={async () => {
                              const n = Number(goalInput);
                              if (n >= 1 && n <= 31) {
                                await onUpdateMonthlyGoal(row.habitId, Math.round(n));
                              }
                              setEditingGoalId(null);
                            }}
                            onKeyDown={async (e) => {
                              if (e.key === "Enter") {
                                const n = Number(goalInput);
                                if (n >= 1 && n <= 31) {
                                  await onUpdateMonthlyGoal(row.habitId, Math.round(n));
                                }
                                setEditingGoalId(null);
                              }
                            }}
                            autoFocus
                            className="w-11 rounded bg-[#141414] border border-emerald-500 px-1 py-0.5 text-center text-xs text-white"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGoalId(row.habitId);
                              setGoalInput(String(row.goal));
                            }}
                            className="px-1.5 py-0.5 rounded hover:bg-white/10 text-slate-200 tabular-nums"
                            title="Click to edit monthly goal"
                          >
                            {row.goal}
                          </button>
                        )}
                      </td>

                      {/* Percentage */}
                      <td className="py-1.5 px-2 text-center tabular-nums">
                        <span
                          className={`font-semibold ${
                            row.percentage >= 100 ? "text-emerald-300" : "text-slate-200"
                          }`}
                        >
                          {row.percentage.toFixed(0)}%
                        </span>
                      </td>

                      {/* Count */}
                      <td className="py-1.5 px-2 text-center text-slate-300 tabular-nums whitespace-nowrap">
                        {row.completedCount} / {row.goal}
                      </td>

                      {/* Longest Streak in Month */}
                      <td className="py-1.5 px-2 text-center text-amber-300 font-semibold tabular-nums whitespace-nowrap">
                        <span className="inline-flex items-center gap-0.5">
                          <Flame className="h-3 w-3" /> {row.longestStreakInMonth}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Top 10 Habits Ranking */}
        <div className="xl:col-span-3 rounded-xl bg-[#252525] border border-white/[0.08] p-3.5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.14em] uppercase text-slate-200">
            <Trophy className="h-4 w-4 text-amber-400" />
            <span>Top 10 Habits</span>
          </div>
          <div className="space-y-2">
            {sheet.topHabits.map((item, idx) => (
              <div key={item.habitId} className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-200 truncate">
                    <span className="text-slate-400 mr-1.5">{idx + 1}.</span>
                    {item.icon} {item.name}
                  </span>
                  <span
                    className={`font-semibold tabular-nums shrink-0 ${
                      item.percentage >= 100 ? "text-emerald-300" : "text-slate-300"
                    }`}
                  >
                    {item.percentage.toFixed(1)}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full ${item.percentage >= 100 ? "bg-emerald-400" : "bg-sky-400"}`}
                    style={{ width: `${Math.min(100, item.percentage)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
