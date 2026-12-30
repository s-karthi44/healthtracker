import { describe, it, expect } from "vitest";
import {
  addDaysIso,
  buildConsistencyHeatmap,
  buildMonthCalendarGrid,
  computeHabitStreaks,
} from "@/lib/habitMath";

describe("habit streak and consistency heatmap logic", () => {
  it("computes current streak, best streak, month/year counts, and 30/90d rates", () => {
    const today = "2026-12-30";
    const completed = [
      // Past best streak of 5 days in November
      "2026-11-01",
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
      "2026-11-05",
      // Active streak of 3 days ending today
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
    ];

    const stats = computeHabitStreaks(completed, today);
    expect(stats.completedToday).toBe(true);
    expect(stats.currentStreak).toBe(3);
    expect(stats.bestStreak).toBe(5);
    expect(stats.monthCount).toBe(3);
    expect(stats.monthTarget).toBe(31);
    expect(stats.yearCount).toBe(8);
    expect(stats.completionRate30d).toBe(10); // 3/30
  });

  it("preserves active streak until midnight if yesterday was completed and today is pending", () => {
    const today = "2026-12-30";
    const stats = computeHabitStreaks(["2026-12-28", "2026-12-29"], today);
    expect(stats.completedToday).toBe(false);
    expect(stats.currentStreak).toBe(2);
    expect(stats.bestStreak).toBe(2);
  });

  it("breaks current streak when neither today nor yesterday was completed", () => {
    const today = "2026-12-30";
    const stats = computeHabitStreaks(["2026-12-26", "2026-12-27"], today);
    expect(stats.completedToday).toBe(false);
    expect(stats.currentStreak).toBe(0);
    expect(stats.bestStreak).toBe(2);
  });

  it("builds 30-day and 90-day GitHub-style consistency heatmap intensity levels", () => {
    const today = "2026-12-30";
    const habits = [
      { id: "h1", is_archived: 0 },
      { id: "h2", is_archived: 0 },
      { id: "h3", is_archived: 0 },
    ];
    const logs = {
      h1: [today, addDaysIso(today, -1), addDaysIso(today, -2)],
      h2: [today, addDaysIso(today, -1)],
      h3: [today],
    };

    const hm30 = buildConsistencyHeatmap(habits, logs, 30, today);
    expect(hm30.cells.length).toBe(30);
    expect(hm30.totalCompletions).toBe(6);

    const lastCell = hm30.cells[29];
    expect(lastCell.date).toBe(today);
    expect(lastCell.completedCount).toBe(3);
    expect(lastCell.level).toBe(4); // 100%

    const yesterdayCell = hm30.cells[28];
    expect(yesterdayCell.completedCount).toBe(2);
    expect(yesterdayCell.level).toBe(3); // 66.7%

    const twoDaysAgoCell = hm30.cells[27];
    expect(twoDaysAgoCell.completedCount).toBe(1);
    expect(twoDaysAgoCell.level).toBe(2); // 33.3%

    const hm90 = buildConsistencyHeatmap(habits, logs, 90, today);
    expect(hm90.cells.length).toBe(90);
  });

  it("builds Mon-first monthly calendar grid cells", () => {
    // Dec 2026 starts on Tuesday -> 1 leading null (Monday) + 31 days
    const grid = buildMonthCalendarGrid(2026, 11, ["2026-12-30"], "2026-12-30");
    expect(grid[0].day).toBeNull();
    expect(grid[1].day).toBe(1);
    const dec30 = grid.find((c) => c.date === "2026-12-30");
    expect(dec30?.completed).toBe(true);
    expect(dec30?.isToday).toBe(true);
  });
});
