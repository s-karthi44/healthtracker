import type {
  ConsistencyHeatmap,
  Habit,
  HabitStats,
  HeatmapDayCell,
  MonthlyDailyStat,
  MonthlyHabitRowSummary,
  MonthlySheetSummary,
  MonthlyWeekStat,
} from "./fitnessOsTypes";

function parseIsoParts(iso: string): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split("-").map(Number);
  return { year: y, month: m, day: d };
}

export function addDaysIso(isoDate: string, deltaDays: number): string {
  const { year, month, day } = parseIsoParts(isoDate);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
}

/**
 * Computes consecutive streak & consistency stats for one habit.
 * Current streak continues if completed today OR yesterday (so streaks
 * don't reset to 0 at midnight before today's check-in).
 */
export function computeHabitStreaks(completedDates: string[], todayIso: string): HabitStats {
  const uniqueSet = new Set(completedDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
  const completedToday = uniqueSet.has(todayIso);

  const { year: todayYear, month: todayMonth } = parseIsoParts(todayIso);
  const monthPrefix = `${todayYear}-${String(todayMonth).padStart(2, "0")}-`;
  const yearPrefix = `${todayYear}-`;

  let monthCount = 0;
  let yearCount = 0;
  for (const d of uniqueSet) {
    if (d.startsWith(monthPrefix)) monthCount++;
    if (d.startsWith(yearPrefix)) yearCount++;
  }

  // Current streak
  let currentStreak = 0;
  let cursor = completedToday ? todayIso : addDaysIso(todayIso, -1);
  if (uniqueSet.has(cursor)) {
    while (uniqueSet.has(cursor)) {
      currentStreak++;
      cursor = addDaysIso(cursor, -1);
    }
  }

  // Best streak across all sorted completed dates
  const sorted = Array.from(uniqueSet).sort();
  let bestStreak = 0;
  let run = 0;
  let prevDate: string | null = null;
  for (const d of sorted) {
    if (prevDate && addDaysIso(prevDate, 1) === d) {
      run++;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prevDate = d;
  }

  // 30-day & 90-day completion rate ending today
  let count30 = 0;
  for (let i = 0; i < 30; i++) {
    if (uniqueSet.has(addDaysIso(todayIso, -i))) count30++;
  }
  let count90 = 0;
  for (let i = 0; i < 90; i++) {
    if (uniqueSet.has(addDaysIso(todayIso, -i))) count90++;
  }

  return {
    currentStreak,
    bestStreak,
    completedToday,
    monthCount,
    monthTarget: daysInMonth(todayYear, todayMonth - 1),
    yearCount,
    completionRate30d: Math.round((count30 / 30) * 100),
    completionRate90d: Math.round((count90 / 90) * 100),
  };
}

/**
 * Builds a GitHub-style daily consistency heatmap for the past `days` (30 or 90).
 */
export function buildConsistencyHeatmap(
  habits: Pick<Habit, "id" | "is_archived">[],
  completedDatesByHabit: Record<string, string[]>,
  days: 30 | 90,
  todayIso: string
): ConsistencyHeatmap {
  const activeHabits = habits.filter((h) => !h.is_archived);
  const totalHabits = activeHabits.length;
  const dateSets = activeHabits.map((h) => new Set(completedDatesByHabit[h.id] ?? []));

  const cells: HeatmapDayCell[] = [];
  let totalCompletions = 0;
  let ratioSum = 0;

  for (let offset = days - 1; offset >= 0; offset--) {
    const date = addDaysIso(todayIso, -offset);
    let completedCount = 0;
    for (const s of dateSets) {
      if (s.has(date)) completedCount++;
    }
    totalCompletions += completedCount;
    const ratio = totalHabits > 0 ? completedCount / totalHabits : 0;
    ratioSum += ratio;

    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (completedCount > 0 && totalHabits > 0) {
      if (ratio >= 1) level = 4;
      else if (ratio >= 0.66) level = 3;
      else if (ratio >= 0.33) level = 2;
      else level = 1;
    }

    cells.push({ date, completedCount, totalHabits, ratio, level });
  }

  return {
    days,
    cells,
    totalCompletions,
    averageRate: days > 0 ? Math.round((ratioSum / days) * 100) : 0,
  };
}

export interface MonthCalendarCell {
  day: number | null; // null = leading empty slot (Mon-first)
  date: string | null;
  completed: boolean;
  isToday: boolean;
  isFuture: boolean;
}

/**
 * Generates Mon-Sun calendar cells for a given month (matches Notion Fitness OS card grid).
 */
export function buildMonthCalendarGrid(
  year: number,
  monthIndex0: number,
  completedDates: string[],
  todayIso: string
): MonthCalendarCell[] {
  const set = new Set(completedDates);
  const firstDowUtc = new Date(Date.UTC(year, monthIndex0, 1)).getUTCDay(); // 0=Sun..6=Sat
  const monFirstOffset = (firstDowUtc + 6) % 7; // 0=Mon..6=Sun
  const totalDays = daysInMonth(year, monthIndex0);
  const cells: MonthCalendarCell[] = [];

  for (let i = 0; i < monFirstOffset; i++) {
    cells.push({ day: null, date: null, completed: false, isToday: false, isFuture: false });
  }

  for (let d = 1; d <= totalDays; d++) {
    const date = `${year}-${String(monthIndex0 + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    cells.push({
      day: d,
      date,
      completed: set.has(date),
      isToday: date === todayIso,
      isFuture: date > todayIso,
    });
  }

  return cells;
}

const DOW_SINGLE = ["S", "M", "T", "W", "T", "F", "S"];

/**
 * Computes the Google Sheets-style monthly & weekly breakdown:
 * - Week 1..5 completion percentages (days 1-7, 8-14, 15-21, 22-28, 29-31)
 * - Per-day completion count & percentage
 * - Per-habit monthly matrix, editable goal percentage (can exceed 100%), and longest streak in month
 * - Top 10 habits ranking for the selected month
 */
export function computeMonthlySheetSummary(
  habits: Habit[],
  completedDatesByHabit: Record<string, string[]>,
  year: number,
  month1To12: number
): MonthlySheetSummary {
  const activeHabits = habits.filter((h) => !h.is_archived);
  const totalDays = daysInMonth(year, month1To12 - 1);
  const monthIso = `${year}-${String(month1To12).padStart(2, "0")}`;

  const dateList: Array<{ day: number; date: string; dowLabel: string; weekNumber: number }> = [];
  for (let d = 1; d <= totalDays; d++) {
    const date = `${monthIso}-${String(d).padStart(2, "0")}`;
    const dow = new Date(Date.UTC(year, month1To12 - 1, d)).getUTCDay();
    dateList.push({
      day: d,
      date,
      dowLabel: DOW_SINGLE[dow],
      weekNumber: Math.floor((d - 1) / 7) + 1,
    });
  }

  const rows: MonthlyHabitRowSummary[] = activeHabits.map((h) => {
    const set = new Set((completedDatesByHabit[h.id] ?? []).filter((d) => d.startsWith(`${monthIso}-`)));
    const goal = h.monthly_goal && h.monthly_goal > 0 ? h.monthly_goal : totalDays;
    let completedCount = 0;
    let longestStreakInMonth = 0;
    let run = 0;

    const days = dateList.map((dl) => {
      const completed = set.has(dl.date);
      if (completed) {
        completedCount++;
        run++;
        if (run > longestStreakInMonth) longestStreakInMonth = run;
      } else {
        run = 0;
      }
      return { day: dl.day, date: dl.date, completed };
    });

    const percentage = goal > 0 ? Math.round((completedCount / goal) * 1000) / 10 : 0;

    return {
      habitId: h.id,
      name: h.name,
      icon: h.icon,
      color: h.color,
      goal,
      completedCount,
      percentage,
      longestStreakInMonth,
      days,
    };
  });

  const dailyStats: MonthlyDailyStat[] = dateList.map((dl, idx) => {
    let completedCount = 0;
    for (const r of rows) {
      if (r.days[idx]?.completed) completedCount++;
    }
    const totalHabits = rows.length;
    const pct = totalHabits > 0 ? Math.round((completedCount / totalHabits) * 100) : 0;
    return {
      day: dl.day,
      date: dl.date,
      dowLabel: dl.dowLabel,
      weekNumber: dl.weekNumber,
      completedCount,
      totalHabits,
      pct,
    };
  });

  const weekCount = Math.ceil(totalDays / 7);
  const weeks: MonthlyWeekStat[] = [];
  for (let w = 1; w <= weekCount; w++) {
    const startDay = (w - 1) * 7 + 1;
    const endDay = Math.min(totalDays, w * 7);
    const slice = dailyStats.filter((d) => d.weekNumber === w);
    const completedCount = slice.reduce((acc, d) => acc + d.completedCount, 0);
    const possibleCount = slice.length * rows.length;
    const pct = possibleCount > 0 ? Math.round((completedCount / possibleCount) * 1000) / 10 : 0;
    weeks.push({
      weekNumber: w,
      label: `Week ${w}`,
      startDay,
      endDay,
      completedCount,
      possibleCount,
      pct,
    });
  }

  const totalCompleted = rows.reduce((acc, r) => acc + r.completedCount, 0);
  const totalGoal = rows.reduce((acc, r) => acc + r.goal, 0);
  const overallPct = totalGoal > 0 ? Math.round((totalCompleted / totalGoal) * 10000) / 100 : 0;
  const over100Count = rows.filter((r) => r.percentage >= 100).length;

  const topHabits = [...rows]
    .sort((a, b) => b.percentage - a.percentage || b.completedCount - a.completedCount)
    .slice(0, 10)
    .map((r) => ({
      habitId: r.habitId,
      name: r.name,
      icon: r.icon,
      percentage: r.percentage,
      completedCount: r.completedCount,
      goal: r.goal,
    }));

  return {
    year,
    month: month1To12,
    monthIso,
    daysInMonth: totalDays,
    totalCompleted,
    totalGoal,
    overallPct,
    over100Count,
    weeks,
    dailyStats,
    rows,
    topHabits,
  };
}
