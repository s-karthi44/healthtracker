import type { ConsistencyHeatmap, Habit, HabitStats, HeatmapDayCell } from "./fitnessOsTypes";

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
