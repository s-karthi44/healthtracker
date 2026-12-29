"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Save, ShieldCheck, Upload } from "lucide-react";
import type { DistanceUnit, UserSettings, WeightUnit } from "@/lib/types";
import { apiFetch, triggerExportDownload } from "@/lib/apiClient";

export function SettingsPanel({
  initialSettings,
  geminiConfigured,
}: {
  initialSettings: UserSettings;
  geminiConfigured: boolean;
}) {
  const router = useRouter();
  const [settings, setSettings] = useState<UserSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [saveError, setSaveError] = useState("");

  const [importMode, setImportMode] = useState<"restore" | "merge">("restore");
  const [preserveSettings, setPreserveSettings] = useState(false);
  const [importStatus, setImportStatus] = useState("");
  const [importError, setImportError] = useState("");

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg("");
    setSaveError("");
    try {
      const res = await apiFetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSettings(data.settings);
        setSaveMsg("Settings updated");
        router.refresh();
      } else {
        setSaveError(data.error ?? "Failed to save preferences");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportStatus("");
    setImportError("");

    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      const res = await apiFetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: importMode,
          preserveSettings,
          payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImportError(data.error ?? "Import failed");
        return;
      }
      const settingsRes = await apiFetch("/api/settings", { cache: "no-store" });
      if (settingsRes.ok) {
        const sData = await settingsRes.json();
        if (sData.settings) setSettings(sData.settings);
      }
      router.refresh();
      setImportStatus(
        `Import (${data.mode}) succeeded: ${data.importedCounts.workouts} workouts, ${data.importedCounts.routines} routines, ${data.importedCounts.sleep_logs} sleep logs.`
      );
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Invalid JSON file");
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Settings &amp; Data</h1>
        <p className="text-sm text-slate-400">Units, daily health targets, Gemini status &amp; local SQLite backups</p>
      </div>

      {/* Preferences & Goals */}
      <form onSubmit={handleSave} className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Units &amp; Daily Goals</h2>
          {saveMsg && <span className="text-xs text-emerald-400">{saveMsg}</span>}
          {saveError && <span className="text-xs text-rose-400">{saveError}</span>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <label className="block text-slate-400">
            Weight Unit
            <select
              value={settings.weight_unit}
              onChange={(e) => setSettings({ ...settings, weight_unit: e.target.value as WeightUnit })}
              className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
            >
              <option value="kg">Kilograms (kg)</option>
              <option value="lbs">Pounds (lbs)</option>
            </select>
          </label>
          <label className="block text-slate-400">
            Distance Unit
            <select
              value={settings.distance_unit}
              onChange={(e) => setSettings({ ...settings, distance_unit: e.target.value as DistanceUnit })}
              className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
            >
              <option value="km">Kilometers (km)</option>
              <option value="mi">Miles (mi)</option>
            </select>
          </label>
          <label className="block text-slate-400">
            Daily Step Goal
            <input
              type="number"
              value={settings.daily_step_goal}
              onChange={(e) => setSettings({ ...settings, daily_step_goal: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block text-slate-400">
            Daily Water Goal (ml)
            <input
              type="number"
              value={settings.daily_water_ml_goal}
              onChange={(e) => setSettings({ ...settings, daily_water_ml_goal: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block text-slate-400">
            Sleep Goal (hours)
            <input
              type="number"
              step="0.5"
              value={settings.sleep_hours_goal}
              onChange={(e) => setSettings({ ...settings, sleep_hours_goal: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block text-slate-400">
            Weekly Workouts Goal
            <input
              type="number"
              value={settings.weekly_workout_goal}
              onChange={(e) => setSettings({ ...settings, weekly_workout_goal: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block text-slate-400">
            Daily Calorie Goal
            <input
              type="number"
              value={settings.daily_calorie_goal}
              onChange={(e) => setSettings({ ...settings, daily_calorie_goal: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block text-slate-400">
            Daily Protein Goal (g)
            <input
              type="number"
              value={settings.daily_protein_goal}
              onChange={(e) => setSettings({ ...settings, daily_protein_goal: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2 text-sm"
        >
          <Save className="h-4 w-4" /> Save Preferences
        </button>
      </form>

      {/* Gemini Coach Server Status */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-5 flex items-start gap-3">
        <ShieldCheck className={`h-5 w-5 shrink-0 mt-0.5 ${geminiConfigured ? "text-emerald-400" : "text-slate-400"}`} />
        <div className="space-y-1">
          <div className="text-sm font-semibold text-white">
            Coach Engine: {geminiConfigured ? "Gemini AI Enabled (via GEMINI_API_KEY)" : "Local Rule-Based Coach"}
          </div>
          <p className="text-xs text-slate-400">
            For security, API keys are never stored in SQLite or exported in backups. To enable Gemini AI coaching, add{" "}
            <code className="text-slate-200 bg-slate-800 px-1.5 py-0.5 rounded">GEMINI_API_KEY=your_key</code> to{" "}
            <code className="text-slate-200 bg-slate-800 px-1.5 py-0.5 rounded">.env.local</code> and restart the server.
          </p>
        </div>
      </div>

      {/* Export & Import */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">Export Data</h2>
          <p className="text-xs text-slate-400">Download full JSON backups or CSV spreadsheets from data/health.db.</p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => triggerExportDownload("json")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-3.5 py-2 text-xs"
            >
              <Download className="h-3.5 w-3.5" /> Full JSON Backup
            </button>
            <button
              type="button"
              onClick={() => triggerExportDownload("workouts-csv")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 px-3.5 py-2 text-xs font-medium"
            >
              <Download className="h-3.5 w-3.5" /> Workouts CSV
            </button>
            <button
              type="button"
              onClick={() => triggerExportDownload("health-csv")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 px-3.5 py-2 text-xs font-medium"
            >
              <Download className="h-3.5 w-3.5" /> Health &amp; Sleep CSV
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">Import JSON Backup</h2>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="importMode"
                checked={importMode === "restore"}
                onChange={() => setImportMode("restore")}
                className="accent-emerald-500"
              />
              Full Restore (replace DB)
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="importMode"
                checked={importMode === "merge"}
                onChange={() => setImportMode("merge")}
                className="accent-emerald-500"
              />
              Merge (upsert by UUID / date)
            </label>
          </div>
          {importMode === "merge" && (
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={preserveSettings}
                onChange={(e) => setPreserveSettings(e.target.checked)}
                className="accent-emerald-500"
              />
              Keep my current unit &amp; goal settings
            </label>
          )}
          <div>
            <label className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-medium text-white cursor-pointer">
              <Upload className="h-3.5 w-3.5" /> Choose JSON File
              <input type="file" accept="application/json,.json" onChange={handleImportFile} className="hidden" />
            </label>
          </div>
          {importStatus && <p className="text-xs text-emerald-400">{importStatus}</p>}
          {importError && <p className="text-xs text-rose-400">{importError}</p>}
        </div>
      </div>
    </div>
  );
}
