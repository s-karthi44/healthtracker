"use client";

import { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import {
  Bot,
  ChevronRight,
  Droplets,
  Dumbbell,
  Flame,
  Moon,
  Plus,
  Trophy,
  Activity,
} from "lucide-react";
import type { DashboardSummary } from "@/lib/types";
import { apiFetch } from "@/lib/apiClient";
import { formatDurationSeconds, formatWeight } from "@/lib/units";
import { ProgressRing } from "./SvgCharts";

export function TodayHub({ initialData }: { initialData: DashboardSummary }) {
  const [data, setData] = useState<DashboardSummary>(initialData);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [weightInput, setWeightInput] = useState("");
  const [stepsInput, setStepsInput] = useState("");
  const [rhrInput, setRhrInput] = useState("");

  const refresh = useCallback(async () => {
    const res = await apiFetch("/api/dashboard", { cache: "no-store" });
    if (res.ok) {
      setData(await res.json());
    }
  }, []);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  const addWater = async (ml: number) => {
    setBusy(true);
    setErrorMsg("");
    try {
      const res = await apiFetch("/api/health", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: data.todayDate, add_water_ml: ml }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setErrorMsg(errData.error ?? "Failed to log hydration");
        return;
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const saveQuickVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg("");
    try {
      const payload: Record<string, unknown> = { date: data.todayDate };
      if (weightInput.trim()) {
        const num = Number(weightInput);
        payload.weight_kg = data.settings.weight_unit === "lbs" ? Math.round((num / 2.2046226218) * 100) / 100 : num;
      }
      if (stepsInput.trim()) payload.steps = Math.round(Number(stepsInput));
      if (rhrInput.trim()) payload.resting_hr = Math.round(Number(rhrInput));

      const res = await apiFetch("/api/health", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setErrorMsg(errData.error ?? "Failed to save vitals");
        return;
      }
      setQuickModalOpen(false);
      setWeightInput("");
      setStepsInput("");
      setRhrInput("");
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const readinessColor =
    data.readiness.label === "Peak"
      ? "text-emerald-400 bg-emerald-500/15 border-emerald-500/30"
      : data.readiness.label === "Ready"
        ? "text-cyan-300 bg-cyan-500/15 border-cyan-500/30"
        : data.readiness.label === "Moderate"
          ? "text-amber-300 bg-amber-500/15 border-amber-500/30"
          : "text-rose-300 bg-rose-500/15 border-rose-500/30";

  const sleepHours = data.latestSleep ? Math.round((data.latestSleep.duration_minutes / 60) * 10) / 10 : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Today</h1>
          <p className="text-sm text-slate-400">{data.todayDate} · Holistic fitness, sleep &amp; recovery hub</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => addWater(250)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 px-3.5 py-2 text-sm font-medium transition-colors"
          >
            <Droplets className="h-4 w-4" />
            +250 ml Water
          </button>
          <button
            type="button"
            onClick={() => setQuickModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 px-3.5 py-2 text-sm font-medium transition-colors"
          >
            <Plus className="h-4 w-4" />
            Quick Vitals
          </button>
          <Link
            href="/workout/active"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-4 py-2 text-sm font-semibold transition-colors"
          >
            <Dumbbell className="h-4 w-4" />
            Start Workout
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Readiness Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#111827] to-[#132033] border border-slate-800/90 p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Daily Readiness</span>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${readinessColor}`}>
                {data.readiness.label}
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-4xl font-extrabold text-white">{data.readiness.score}</span>
              <span className="text-sm text-slate-400">/ 100</span>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {data.readiness.factors.map((f, i) => (
                <span key={i} className="text-xs text-slate-300 bg-slate-800/80 px-2.5 py-1 rounded-lg">
                  {f}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl bg-slate-900/70 border border-slate-800 px-3.5 py-2.5">
              <div className="text-xs text-slate-400">Resting HR</div>
              <div className="font-semibold text-white">
                {data.todayHealth?.resting_hr ? `${data.todayHealth.resting_hr} bpm` : "—"}
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/70 border border-slate-800 px-3.5 py-2.5">
              <div className="text-xs text-slate-400">HRV</div>
              <div className="font-semibold text-white">
                {data.todayHealth?.hrv_ms ? `${data.todayHealth.hrv_ms} ms` : "—"}
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/70 border border-slate-800 px-3.5 py-2.5">
              <div className="text-xs text-slate-400">Weight</div>
              <div className="font-semibold text-white">
                {formatWeight(data.todayHealth?.weight_kg, data.settings.weight_unit)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Progress Rings */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <ProgressRing
          value={data.todayHealth?.steps ?? 0}
          max={data.settings.daily_step_goal}
          label="Steps"
          displayValue={(data.todayHealth?.steps ?? 0).toLocaleString()}
          sublabel={`Goal ${data.settings.daily_step_goal.toLocaleString()}`}
          color="#10b981"
        />
        <ProgressRing
          value={data.todayHealth?.water_ml ?? 0}
          max={data.settings.daily_water_ml_goal}
          label="Hydration"
          displayValue={`${data.todayHealth?.water_ml ?? 0} ml`}
          sublabel={`Goal ${data.settings.daily_water_ml_goal} ml`}
          color="#06b6d4"
        />
        <ProgressRing
          value={sleepHours}
          max={data.settings.sleep_hours_goal}
          label="Last Sleep"
          displayValue={data.latestSleep ? `${sleepHours}h` : "Not logged"}
          sublabel={data.latestSleep ? `Score ${data.latestSleep.score}/100` : `Target ${data.settings.sleep_hours_goal}h`}
          color="#818cf8"
        />
        <ProgressRing
          value={data.weeklyWorkouts}
          max={data.settings.weekly_workout_goal}
          label="Workouts (7d)"
          displayValue={`${data.weeklyWorkouts} / ${data.settings.weekly_workout_goal}`}
          sublabel="Weekly consistency"
          color="#f59e0b"
        />
      </div>

      {/* Coach Insights & Recent Workouts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Proactive Insights */}
        <section className="rounded-2xl bg-[#111827] border border-slate-800/90 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Bot className="h-4 w-4 text-emerald-400" />
              Coach Insights
            </h2>
            <Link href="/coach" className="text-xs font-medium text-emerald-400 hover:text-emerald-300 flex items-center gap-0.5">
              Ask Coach <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-2.5">
            {data.proactiveInsights.map((insight) => (
              <div
                key={insight.id}
                className="rounded-xl bg-slate-900/70 border border-slate-800/80 p-3.5 space-y-1"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      insight.level === "caution"
                        ? "bg-amber-400"
                        : insight.level === "positive"
                          ? "bg-emerald-400"
                          : "bg-cyan-400"
                    }`}
                  />
                  <span className="text-sm font-semibold text-white">{insight.title}</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{insight.detail}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <Link
              href="/sleep"
              className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 py-2.5 text-xs font-medium text-slate-200"
            >
              <Moon className="h-3.5 w-3.5 text-indigo-400" /> Log Sleep
            </Link>
            <Link
              href="/health"
              className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 py-2.5 text-xs font-medium text-slate-200"
            >
              <Activity className="h-3.5 w-3.5 text-cyan-400" /> Vitals &amp; Trends
            </Link>
          </div>
        </section>

        {/* Recent Workouts */}
        <section className="rounded-2xl bg-[#111827] border border-slate-800/90 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Flame className="h-4 w-4 text-amber-400" />
              Recent Workouts
            </h2>
            <Link href="/workout" className="text-xs font-medium text-emerald-400 hover:text-emerald-300 flex items-center gap-0.5">
              All Workouts <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {data.recentWorkouts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center space-y-3">
              <p className="text-sm text-slate-400">No workouts logged yet.</p>
              <div className="flex justify-center gap-2">
                <Link
                  href="/routines"
                  className="rounded-xl bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200"
                >
                  Browse Routines
                </Link>
                <Link
                  href="/workout/active"
                  className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-semibold text-slate-950"
                >
                  Log First Workout
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {data.recentWorkouts.map((w) => (
                <Link
                  key={w.id}
                  href={`/workout/detail?id=${w.id}`}
                  className="block rounded-xl bg-slate-900/70 hover:bg-slate-900 border border-slate-800/80 p-3.5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-sm text-white truncate">{w.title}</div>
                    <div className="text-xs text-slate-400 shrink-0">{w.started_at.slice(0, 10)}</div>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span>{formatDurationSeconds(w.duration_seconds)}</span>
                    <span>·</span>
                    <span>{formatWeight(w.total_volume_kg, data.settings.weight_unit)} vol</span>
                    <span>·</span>
                    <span>{w.set_count ?? 0} sets</span>
                    {(w.pr_count ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                        <Trophy className="h-3 w-3" /> {w.pr_count} PR
                      </span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Quick Vitals Modal */}
      {quickModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={saveQuickVitals}
            className="w-full max-w-md rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">Quick Vitals ({data.todayDate})</h3>
              <button
                type="button"
                onClick={() => setQuickModalOpen(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3">
              <label className="block text-xs text-slate-400">
                Body Weight ({data.settings.weight_unit})
                <input
                  type="number"
                  step="0.1"
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  placeholder={
                    data.todayHealth?.weight_kg
                      ? String(formatWeight(data.todayHealth.weight_kg, data.settings.weight_unit))
                      : "e.g. 74.5"
                  }
                  className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </label>
              <label className="block text-xs text-slate-400">
                Steps
                <input
                  type="number"
                  value={stepsInput}
                  onChange={(e) => setStepsInput(e.target.value)}
                  placeholder={String(data.todayHealth?.steps ?? 8000)}
                  className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </label>
              <label className="block text-xs text-slate-400">
                Resting Heart Rate (bpm)
                <input
                  type="number"
                  value={rhrInput}
                  onChange={(e) => setRhrInput(e.target.value)}
                  placeholder={String(data.todayHealth?.resting_hr ?? 58)}
                  className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setQuickModalOpen(false)}
                className="rounded-xl bg-slate-800 px-4 py-2 text-sm text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
