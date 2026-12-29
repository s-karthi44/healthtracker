"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Save, Search, Trash2 } from "lucide-react";
import type { ExerciseTemplate, Routine, RoutineFolder, WeightUnit } from "@/lib/types";
import { apiFetch } from "@/lib/apiClient";
import { kgToLbs, lbsToKg } from "@/lib/units";

interface DraftRoutineEx {
  key: string;
  exercise_id: string;
  exercise_name: string;
  rest_seconds: number;
  target_sets: number;
  target_reps: number | null;
  target_weight_display: string;
}

export function RoutineEditor({
  routine,
  folders,
  exercises,
  weightUnit,
}: {
  routine?: Routine;
  folders: RoutineFolder[];
  exercises: ExerciseTemplate[];
  weightUnit: WeightUnit;
}) {
  const router = useRouter();
  const [name, setName] = useState(routine?.name ?? "");
  const [folderId, setFolderId] = useState<string>(routine?.folder_id ?? "");
  const [notes, setNotes] = useState(routine?.notes ?? "");
  const [items, setItems] = useState<DraftRoutineEx[]>(() =>
    (routine?.exercises ?? []).map((ex, i) => ({
      key: ex.id || `${ex.exercise_id}-${i}`,
      exercise_id: ex.exercise_id,
      exercise_name: ex.exercise_name ?? "Exercise",
      rest_seconds: ex.rest_seconds ?? 90,
      target_sets: ex.target_sets ?? 3,
      target_reps: ex.target_reps ?? 8,
      target_weight_display:
        ex.target_weight_kg !== null && ex.target_weight_kg !== undefined
          ? String(weightUnit === "lbs" ? kgToLbs(ex.target_weight_kg) : ex.target_weight_kg)
          : "",
    }))
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter(
      (ex) => !q || ex.name.toLowerCase().includes(q) || ex.muscle_group.toLowerCase().includes(q)
    );
  }, [exercises, search]);

  const addExercise = (ex: ExerciseTemplate) => {
    setItems((prev) => [
      ...prev,
      {
        key: `${ex.id}-${Date.now()}`,
        exercise_id: ex.id,
        exercise_name: ex.name,
        rest_seconds: 90,
        target_sets: 3,
        target_reps: ex.exercise_type === "duration" ? null : 10,
        target_weight_display: "",
      },
    ]);
    setPickerOpen(false);
    setSearch("");
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const [removed] = next.splice(idx, 1);
      next.splice(target, 0, removed);
      return next;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Routine name is required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload = {
        name: name.trim(),
        folder_id: folderId || null,
        notes: notes.trim(),
        exercises: items.map((it) => {
          const wNum = it.target_weight_display.trim() ? Number(it.target_weight_display) : null;
          return {
            exercise_id: it.exercise_id,
            rest_seconds: Math.max(0, Number(it.rest_seconds) || 90),
            target_sets: Math.max(1, Number(it.target_sets) || 3),
            target_reps: it.target_reps,
            target_weight_kg:
              wNum !== null && Number.isFinite(wNum)
                ? weightUnit === "lbs"
                  ? lbsToKg(wNum)
                  : wNum
                : null,
          };
        }),
      };

      const res = await apiFetch(routine ? `/api/routines/${routine.id}` : "/api/routines", {
        method: routine ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to save routine");
        return;
      }
      router.push("/routines");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link href="/routines" className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Routines
          </Link>
          <h1 className="text-2xl font-bold text-white mt-1">
            {routine ? `Edit ${routine.name}` : "Create Routine"}
          </h1>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2.5 text-sm"
        >
          <Save className="h-4 w-4" /> Save Routine
        </button>
      </div>

      {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-sm text-rose-200">{error}</div>}

      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="block text-xs text-slate-400">
          Routine Name
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Upper Body Power"
            className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
          />
        </label>
        <label className="block text-xs text-slate-400">
          Folder
          <select
            value={folderId}
            onChange={(e) => setFolderId(e.target.value)}
            className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
          >
            <option value="">No Folder</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-slate-400 md:col-span-2">
          Notes
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional session focus..."
            className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
          />
        </label>
      </div>

      {/* Exercises */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Exercises ({items.length})</h2>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-medium text-emerald-300"
          >
            <Plus className="h-3.5 w-3.5" /> Add Exercise
          </button>
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
            Add exercises to build your routine template.
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item, idx) => (
              <div
                key={item.key}
                className="rounded-2xl bg-[#111827] border border-slate-800 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="font-semibold text-sm text-white">{item.exercise_name}</div>
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <label className="flex items-center gap-1 text-slate-400">
                    Sets
                    <input
                      type="number"
                      min={1}
                      value={item.target_sets}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, target_sets: Number(e.target.value) } : x))
                        )
                      }
                      className="w-14 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-white"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-slate-400">
                    Reps
                    <input
                      type="number"
                      min={1}
                      value={item.target_reps ?? ""}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, target_reps: e.target.value ? Number(e.target.value) : null } : x
                          )
                        )
                      }
                      className="w-14 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-white"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-slate-400">
                    {weightUnit}
                    <input
                      type="number"
                      step="0.5"
                      value={item.target_weight_display}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, target_weight_display: e.target.value } : x))
                        )
                      }
                      placeholder="—"
                      className="w-16 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-white"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-slate-400">
                    Rest (s)
                    <input
                      type="number"
                      step={15}
                      min={0}
                      value={item.rest_seconds}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, rest_seconds: Number(e.target.value) } : x))
                        )
                      }
                      className="w-16 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-white"
                    />
                  </label>
                  <button type="button" onClick={() => move(idx, -1)} className="p-1.5 rounded-lg bg-slate-800 text-slate-300">
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => move(idx, 1)} className="p-1.5 rounded-lg bg-slate-800 text-slate-300">
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Picker Modal */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-4 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-white">Select Exercise</h3>
              <button type="button" onClick={() => setPickerOpen(false)} className="text-xs text-slate-400 hover:text-white">
                Close
              </button>
            </div>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search exercise..."
                className="w-full rounded-xl bg-slate-900 border border-slate-700 pl-9 pr-3 py-2 text-sm text-white"
              />
            </div>
            <div className="overflow-y-auto space-y-1.5 flex-1 pr-1">
              {filteredExercises.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => addExercise(ex)}
                  className="w-full text-left rounded-xl bg-slate-900/70 hover:bg-slate-800 px-3.5 py-2.5 flex items-center justify-between"
                >
                  <div>
                    <div className="text-sm font-medium text-white">{ex.name}</div>
                    <div className="text-xs text-slate-400">{ex.muscle_group} · {ex.equipment}</div>
                  </div>
                  <Plus className="h-4 w-4 text-emerald-400" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
