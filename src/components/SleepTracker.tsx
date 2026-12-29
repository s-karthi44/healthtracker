"use client";

import { useState, useMemo } from "react";
import { Moon, Plus, Trash2 } from "lucide-react";
import type { SleepLog } from "@/lib/types";
import { apiFetch } from "@/lib/apiClient";
import { computeSleepDurationMinutes, todayIsoDate } from "@/lib/units";
import { SleepStageBar, TrendLineChart } from "./SvgCharts";

export function SleepTracker({
  initialLogs,
  sleepGoalHours,
}: {
  initialLogs: SleepLog[];
  sleepGoalHours: number;
}) {
  const [logs, setLogs] = useState<SleepLog[]>(initialLogs);
  const [range, setRange] = useState<7 | 30>(30);

  const [date, setDate] = useState(todayIsoDate());
  const [bedtime, setBedtime] = useState("23:15");
  const [wakeTime, setWakeTime] = useState("07:00");
  const [rem, setRem] = useState("");
  const [deep, setDeep] = useState("");
  const [light, setLight] = useState("");
  const [awake, setAwake] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const previewDurationMin = useMemo(() => {
    try {
      return computeSleepDurationMinutes(bedtime, wakeTime);
    } catch {
      return 0;
    }
  }, [bedtime, wakeTime]);

  const reload = async () => {
    const res = await apiFetch("/api/sleep?days=90", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setLogs(data.logs);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await apiFetch("/api/sleep", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          bedtime,
          wake_time: wakeTime,
          rem_minutes: rem.trim() ? Number(rem) : null,
          deep_minutes: deep.trim() ? Number(deep) : null,
          light_minutes: light.trim() ? Number(light) : null,
          awake_minutes: awake.trim() ? Number(awake) : null,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to log sleep");
        return;
      }
      setRem("");
      setDeep("");
      setLight("");
      setAwake("");
      setNotes("");
      await reload();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/sleep?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await reload();
  };

  const sliced = useMemo(() => logs.slice(0, range).reverse(), [logs, range]);
  const latest = logs[0] ?? null;

  const avgHours =
    sliced.length > 0
      ? Math.round((sliced.reduce((s, l) => s + l.duration_minutes, 0) / sliced.length / 60) * 10) / 10
      : 0;
  const avgScore =
    sliced.length > 0 ? Math.round(sliced.reduce((s, l) => s + l.score, 0) / sliced.length) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Sleep</h1>
          <p className="text-sm text-slate-400">
            Track duration, sleep stages, score &amp; consistency (Goal: {sleepGoalHours}h)
          </p>
        </div>
        <div className="inline-flex rounded-xl bg-[#111827] border border-slate-800 p-1 text-xs">
          {([7, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setRange(d)}
              className={`px-3 py-1.5 rounded-lg font-medium ${
                range === d ? "bg-indigo-500 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              {d}D
            </button>
          ))}
        </div>
      </div>

      {/* Summary & Latest Stage Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-1">
          <div className="text-xs text-slate-400">Average Sleep ({range}D)</div>
          <div className="text-3xl font-bold text-white">{avgHours ? `${avgHours}h` : "—"}</div>
          <div className="text-xs text-indigo-300">Avg Score: {avgScore ? `${avgScore}/100` : "—"}</div>
        </div>
        <div className="lg:col-span-2 rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-white flex items-center gap-2">
              <Moon className="h-4 w-4 text-indigo-400" />
              {latest ? `Last Night (${latest.date}) — ${(latest.duration_minutes / 60).toFixed(1)}h` : "Latest Sleep Stages"}
            </div>
            {latest && (
              <span className="rounded-full bg-indigo-500/20 text-indigo-300 px-2.5 py-0.5 text-xs font-semibold">
                Score {latest.score}/100
              </span>
            )}
          </div>
          {latest ? (
            <SleepStageBar
              deep={latest.deep_minutes ?? 0}
              rem={latest.rem_minutes ?? 0}
              light={latest.light_minutes ?? Math.max(0, latest.duration_minutes - (latest.deep_minutes ?? 0) - (latest.rem_minutes ?? 0))}
              awake={latest.awake_minutes ?? 0}
            />
          ) : (
            <p className="text-xs text-slate-400">Log your first night below to see stage breakdown.</p>
          )}
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Sleep Duration (hours)</h2>
          <TrendLineChart
            points={sliced.map((l) => ({
              label: l.date,
              value: Math.round((l.duration_minutes / 60) * 10) / 10,
            }))}
            unit="h"
            color="#818cf8"
          />
        </div>
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Sleep Score</h2>
          <TrendLineChart
            points={sliced.map((l) => ({ label: l.date, value: l.score }))}
            unit="/100"
            color="#06b6d4"
          />
        </div>
      </div>

      {/* Log Form + History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSubmit} className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Log Sleep</h2>
            <span className="text-xs text-indigo-300 font-medium">
              {(previewDurationMin / 60).toFixed(1)}h ({previewDurationMin}m)
            </span>
          </div>
          {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-2.5 text-xs text-rose-300">{error}</div>}
          <label className="block text-xs text-slate-400">
            Wake Date
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-slate-400">
              Bedtime
              <input
                type="time"
                required
                value={bedtime}
                onChange={(e) => setBedtime(e.target.value)}
                className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block text-xs text-slate-400">
              Wake Time
              <input
                type="time"
                required
                value={wakeTime}
                onChange={(e) => setWakeTime(e.target.value)}
                className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-slate-400">
              REM (min, opt)
              <input
                type="number"
                min={0}
                value={rem}
                onChange={(e) => setRem(e.target.value)}
                className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block text-xs text-slate-400">
              Deep (min, opt)
              <input
                type="number"
                min={0}
                value={deep}
                onChange={(e) => setDeep(e.target.value)}
                className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block text-xs text-slate-400">
              Light (min, opt)
              <input
                type="number"
                min={0}
                value={light}
                onChange={(e) => setLight(e.target.value)}
                className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block text-xs text-slate-400">
              Awake (min, opt)
              <input
                type="number"
                min={0}
                value={awake}
                onChange={(e) => setAwake(e.target.value)}
                className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </label>
          </div>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (caffeine, late meal, dreams)..."
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-semibold py-2.5 text-sm"
          >
            <Plus className="h-4 w-4" /> Save Sleep Log
          </button>
        </form>

        <div className="lg:col-span-2 rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">Sleep History ({logs.length})</h2>
          {logs.length === 0 ? (
            <p className="text-sm text-slate-400">No sleep entries recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {logs.map((l) => (
                <div key={l.id} className="rounded-xl bg-slate-900/70 border border-slate-800 p-3.5 flex items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="font-semibold text-sm text-white">{l.date}</span>
                      <span className="text-xs text-slate-400">
                        {l.bedtime} → {l.wake_time} ({(l.duration_minutes / 60).toFixed(1)}h)
                      </span>
                      <span className="rounded-md bg-indigo-500/20 text-indigo-300 px-2 py-0.5 text-xs font-medium">
                        {l.score}/100
                      </span>
                    </div>
                    {l.notes && <p className="text-xs text-slate-400">{l.notes}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(l.id)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-500/15"
                    title="Delete entry"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
