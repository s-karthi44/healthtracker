"use client";

import { useState, useMemo, useEffect } from "react";
import { HeartPulse, Save } from "lucide-react";
import type { DailyHealthLog, WeightUnit } from "@/lib/types";
import { apiFetch } from "@/lib/apiClient";
import { kgToLbs, lbsToKg, todayIsoDate } from "@/lib/units";
import { TrendLineChart } from "./SvgCharts";

export function HealthVitals({
  initialLogs,
  weightUnit,
}: {
  initialLogs: DailyHealthLog[];
  weightUnit: WeightUnit;
}) {
  const [logs, setLogs] = useState<DailyHealthLog[]>(initialLogs);
  const [range, setRange] = useState<7 | 30 | 90>(30);
  const [date, setDate] = useState(todayIsoDate());

  const existingForDate = useMemo(() => logs.find((l) => l.date === date), [logs, date]);

  const [weight, setWeight] = useState("");
  const [rhr, setRhr] = useState("");
  const [hrv, setHrv] = useState("");
  const [spo2, setSpo2] = useState("");
  const [breathing, setBreathing] = useState("");
  const [steps, setSteps] = useState("");
  const [water, setWater] = useState("");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [cardioLoad, setCardioLoad] = useState("");
  const [energy, setEnergy] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const h = existingForDate;
    setWeight(
      h?.weight_kg !== null && h?.weight_kg !== undefined
        ? String(weightUnit === "lbs" ? kgToLbs(h.weight_kg) : h.weight_kg)
        : ""
    );
    setRhr(h?.resting_hr !== null && h?.resting_hr !== undefined ? String(h.resting_hr) : "");
    setHrv(h?.hrv_ms !== null && h?.hrv_ms !== undefined ? String(h.hrv_ms) : "");
    setSpo2(h?.spo2_pct !== null && h?.spo2_pct !== undefined ? String(h.spo2_pct) : "");
    setBreathing(h?.breathing_rate !== null && h?.breathing_rate !== undefined ? String(h.breathing_rate) : "");
    setSteps(h?.steps !== null && h?.steps !== undefined ? String(h.steps) : "");
    setWater(h?.water_ml !== null && h?.water_ml !== undefined ? String(h.water_ml) : "");
    setCalories(h?.calories !== null && h?.calories !== undefined ? String(h.calories) : "");
    setProtein(h?.protein_g !== null && h?.protein_g !== undefined ? String(h.protein_g) : "");
    setCardioLoad(h?.cardio_load !== null && h?.cardio_load !== undefined ? String(h.cardio_load) : "");
    setEnergy(h?.energy_score !== null && h?.energy_score !== undefined ? String(h.energy_score) : "");
    setNotes(h?.notes ?? "");
  }, [existingForDate, weightUnit]);

  const reload = async (days: number) => {
    const res = await apiFetch(`/api/health?days=${days}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setLogs(data.logs);
    }
  };

  const handleRangeChange = async (d: 7 | 30 | 90) => {
    setRange(d);
    await reload(d);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg("");
    setErrorMsg("");
    try {
      const numOrNull = (v: string) => (v.trim() ? Number(v) : null);
      const wVal = numOrNull(weight);
      const res = await apiFetch("/api/health", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          weight_kg: wVal !== null ? (weightUnit === "lbs" ? lbsToKg(wVal) : wVal) : null,
          resting_hr: numOrNull(rhr),
          hrv_ms: numOrNull(hrv),
          spo2_pct: numOrNull(spo2),
          breathing_rate: numOrNull(breathing),
          steps: numOrNull(steps),
          water_ml: numOrNull(water),
          calories: numOrNull(calories),
          protein_g: numOrNull(protein),
          cardio_load: numOrNull(cardioLoad),
          energy_score: numOrNull(energy),
          notes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSavedMsg("Daily health metrics saved");
        await reload(range);
      } else {
        setErrorMsg(data.error ?? "Failed to save daily health metrics");
      }
    } finally {
      setSaving(false);
    }
  };

  const chronological = useMemo(() => [...logs].reverse(), [logs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Health &amp; Vitals</h1>
          <p className="text-sm text-slate-400">Daily biometrics, body weight, steps, hydration &amp; nutrition</p>
        </div>
        <div className="inline-flex rounded-xl bg-[#111827] border border-slate-800 p-1 text-xs">
          {([7, 30, 90] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleRangeChange(d)}
              className={`px-3 py-1.5 rounded-lg font-medium ${
                range === d ? "bg-cyan-500 text-slate-950" : "text-slate-400 hover:text-white"
              }`}
            >
              {d}D
            </button>
          ))}
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-2">
          <h2 className="text-sm font-semibold text-white">Body Weight ({weightUnit})</h2>
          <TrendLineChart
            points={chronological
              .filter((l) => l.weight_kg !== null)
              .map((l) => ({
                label: l.date,
                value: weightUnit === "lbs" ? kgToLbs(l.weight_kg!) : l.weight_kg!,
              }))}
            unit={weightUnit}
            color="#10b981"
          />
        </div>
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-2">
          <h2 className="text-sm font-semibold text-white">Resting Heart Rate (bpm)</h2>
          <TrendLineChart
            points={chronological
              .filter((l) => l.resting_hr !== null)
              .map((l) => ({ label: l.date, value: l.resting_hr! }))}
            unit="bpm"
            color="#f43f5e"
          />
        </div>
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-2">
          <h2 className="text-sm font-semibold text-white">HRV (ms)</h2>
          <TrendLineChart
            points={chronological
              .filter((l) => l.hrv_ms !== null)
              .map((l) => ({ label: l.date, value: l.hrv_ms! }))}
            unit="ms"
            color="#06b6d4"
          />
        </div>
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-2">
          <h2 className="text-sm font-semibold text-white">Daily Steps</h2>
          <TrendLineChart
            points={chronological
              .filter((l) => l.steps !== null)
              .map((l) => ({ label: l.date, value: l.steps! }))}
            unit="steps"
            color="#f59e0b"
          />
        </div>
      </div>

      {/* Daily Entry Form */}
      <form onSubmit={handleSave} className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <HeartPulse className="h-4 w-4 text-rose-400" />
            Log / Update Daily Metrics
          </h2>
          <div className="flex items-center gap-3">
            {savedMsg && <span className="text-xs text-emerald-400">{savedMsg}</span>}
            {errorMsg && <span className="text-xs text-rose-400">{errorMsg}</span>}
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-1.5 text-sm text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
          <MetricInput label={`Weight (${weightUnit})`} value={weight} onChange={setWeight} step="0.1" />
          <MetricInput label="Resting HR (bpm)" value={rhr} onChange={setRhr} />
          <MetricInput label="HRV (ms)" value={hrv} onChange={setHrv} step="0.5" />
          <MetricInput label="SpO2 (%)" value={spo2} onChange={setSpo2} step="0.1" />
          <MetricInput label="Breathing Rate (rpm)" value={breathing} onChange={setBreathing} step="0.5" />
          <MetricInput label="Steps" value={steps} onChange={setSteps} />
          <MetricInput label="Hydration (ml)" value={water} onChange={setWater} />
          <MetricInput label="Calories (kcal)" value={calories} onChange={setCalories} />
          <MetricInput label="Protein (g)" value={protein} onChange={setProtein} />
          <MetricInput label="Cardio Load (1-10)" value={cardioLoad} onChange={setCardioLoad} />
          <MetricInput label="Energy Score (1-10)" value={energy} onChange={setEnergy} />
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Daily check-in notes (soreness, stress, hydration)..."
            className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 text-sm text-white"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-5 py-2.5 text-sm"
          >
            <Save className="h-4 w-4" /> Save Day
          </button>
        </div>
      </form>
    </div>
  );
}

function MetricInput({
  label,
  value,
  onChange,
  step = "1",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  step?: string;
}) {
  return (
    <label className="block text-slate-400">
      {label}
      <input
        type="number"
        step={step}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
      />
    </label>
  );
}
