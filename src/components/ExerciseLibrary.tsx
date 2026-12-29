"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { Plus, Search, Dumbbell, ChevronRight } from "lucide-react";
import type { Equipment, ExerciseTemplate, ExerciseType, MuscleGroup } from "@/lib/types";
import { apiFetch } from "@/lib/apiClient";

const MUSCLE_GROUPS: Array<"All" | MuscleGroup> = [
  "All",
  "Chest",
  "Back",
  "Legs",
  "Shoulders",
  "Arms",
  "Core",
  "Full Body",
  "Cardio",
];

const EQUIPMENTS: Array<"All" | Equipment> = [
  "All",
  "Barbell",
  "Dumbbell",
  "Machine",
  "Cable",
  "Bodyweight",
  "Kettlebell",
  "Cardio",
  "Other",
];

export function ExerciseLibrary({ initialExercises }: { initialExercises: ExerciseTemplate[] }) {
  const [exercises, setExercises] = useState<ExerciseTemplate[]>(initialExercises);
  const [search, setSearch] = useState("");
  const [muscle, setMuscle] = useState<"All" | MuscleGroup>("All");
  const [equipment, setEquipment] = useState<"All" | Equipment>("All");
  const [modalOpen, setModalOpen] = useState(false);

  const [newName, setNewName] = useState("");
  const [newMuscle, setNewMuscle] = useState<MuscleGroup>("Chest");
  const [newEquip, setNewEquip] = useState<Equipment>("Barbell");
  const [newType, setNewType] = useState<ExerciseType>("weight_reps");
  const [newInstructions, setNewInstructions] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (muscle !== "All" && ex.muscle_group !== muscle) return false;
      if (equipment !== "All" && ex.equipment !== equipment) return false;
      if (q && !ex.name.toLowerCase().includes(q) && !ex.muscle_group.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [exercises, search, muscle, equipment]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSaving(true);
    setError("");
    try {
      const res = await apiFetch("/api/exercises", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          muscle_group: newMuscle,
          equipment: newEquip,
          exercise_type: newType,
          instructions: newInstructions.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to create exercise");
        return;
      }
      setExercises((prev) => [data.exercise, ...prev]);
      setModalOpen(false);
      setNewName("");
      setNewInstructions("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Exercise Library</h1>
          <p className="text-sm text-slate-400">{exercises.length} exercises · Tap any movement for PRs, charts &amp; history</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2.5 text-sm transition-colors"
        >
          <Plus className="h-4 w-4" />
          New Custom Exercise
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search exercises (e.g. Bench, Squat, Plank)..."
              className="w-full rounded-xl bg-slate-900 border border-slate-700 pl-10 pr-3 py-2 text-sm text-white"
            />
          </div>
          <select
            value={equipment}
            onChange={(e) => setEquipment(e.target.value as "All" | Equipment)}
            className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
          >
            {EQUIPMENTS.map((eq) => (
              <option key={eq} value={eq}>
                Equipment: {eq}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {MUSCLE_GROUPS.map((mg) => (
            <button
              key={mg}
              type="button"
              onClick={() => setMuscle(mg)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                muscle === mg
                  ? "bg-emerald-500 text-slate-950"
                  : "bg-slate-800/80 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {mg}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((ex) => (
          <Link
            key={ex.id}
            href={`/exercises/detail?id=${ex.id}`}
            className="flex items-center justify-between gap-3 rounded-2xl bg-[#111827] hover:bg-slate-900 border border-slate-800/90 p-4 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-emerald-400">
                <Dumbbell className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-white truncate">{ex.name}</span>
                  {ex.is_custom === 1 && (
                    <span className="rounded-md bg-cyan-500/15 text-cyan-300 px-1.5 py-0.5 text-[10px] font-medium">
                      Custom
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-400">
                  {ex.muscle_group} · {ex.equipment} · {ex.exercise_type.replace("_", " ")}
                </div>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-500 shrink-0" />
          </Link>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-400">
          No exercises match your filters.
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-4"
          >
            <h2 className="text-lg font-semibold text-white">Create Custom Exercise</h2>
            {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-2.5 text-xs text-rose-300">{error}</div>}
            <label className="block text-xs text-slate-400">
              Name
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Deficit Push-Up"
                className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-slate-400">
                Muscle Group
                <select
                  value={newMuscle}
                  onChange={(e) => setNewMuscle(e.target.value as MuscleGroup)}
                  className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                >
                  {MUSCLE_GROUPS.filter((m) => m !== "All").map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label className="block text-xs text-slate-400">
                Equipment
                <select
                  value={newEquip}
                  onChange={(e) => setNewEquip(e.target.value as Equipment)}
                  className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                >
                  {EQUIPMENTS.filter((e) => e !== "All").map((e) => (
                    <option key={e} value={e}>{e}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block text-xs text-slate-400">
              Tracking Type
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as ExerciseType)}
                className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              >
                <option value="weight_reps">Weight &amp; Reps</option>
                <option value="bodyweight_reps">Bodyweight (+ Added Weight) &amp; Reps</option>
                <option value="duration">Duration (Time)</option>
                <option value="distance_duration">Distance &amp; Duration</option>
              </select>
            </label>
            <label className="block text-xs text-slate-400">
              Instructions (optional)
              <textarea
                rows={2}
                value={newInstructions}
                onChange={(e) => setNewInstructions(e.target.value)}
                className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl bg-slate-800 px-4 py-2 text-sm text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
