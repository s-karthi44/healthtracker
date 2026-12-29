"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import type {
  DistanceUnit,
  Equipment,
  ExerciseTemplate,
  ExerciseType,
  MuscleGroup,
  SetType,
  WeightUnit,
  Workout,
} from "@/lib/types";
import { apiFetch } from "@/lib/apiClient";
import {
  displayDistanceToMeters,
  formatDurationSeconds,
  formatWeight,
  kgToLbs,
  lbsToKg,
  metersToDisplayDistance,
} from "@/lib/units";

const DRAFT_KEY = "pulselift_active_workout_v1";

interface DraftSet {
  id: string;
  set_type: SetType;
  weight: string;
  reps: string;
  duration_seconds: string;
  distance: string;
  rpe: string;
  is_completed: boolean;
}

interface DraftExercise {
  key: string;
  exercise_id: string;
  exercise_name: string;
  exercise_type: ExerciseType;
  rest_seconds: number;
  notes: string;
  sets: DraftSet[];
}

interface WorkoutDraft {
  routine_id: string | null;
  title: string;
  notes: string;
  started_at: string;
  exercises: DraftExercise[];
}

export interface PrefillWorkoutInput {
  routine_id: string | null;
  title: string;
  notes: string;
  exercises: Array<{
    exercise_id: string;
    exercise_name: string;
    exercise_type: ExerciseType;
    rest_seconds: number;
    sets: Array<{
      set_type: SetType;
      weight_kg: number | null;
      reps: number | null;
      duration_seconds: number | null;
      distance_meters: number | null;
    }>;
  }>;
}

function cycleSetType(t: SetType): SetType {
  const order: SetType[] = ["normal", "warmup", "dropset", "failure"];
  return order[(order.indexOf(t) + 1) % order.length];
}

function setTypeBadge(t: SetType, normalIndex: number): string {
  if (t === "warmup") return "W";
  if (t === "dropset") return "D";
  if (t === "failure") return "F";
  return String(normalIndex);
}

export function WorkoutLogger({
  exercises: initialExercises,
  weightUnit,
  distanceUnit,
  prefill,
}: {
  exercises: ExerciseTemplate[];
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
  prefill?: PrefillWorkoutInput | null;
}) {
  const router = useRouter();
  const [exercises, setExercises] = useState<ExerciseTemplate[]>(initialExercises);

  const buildFromPrefill = (p: PrefillWorkoutInput): WorkoutDraft => ({
    routine_id: p.routine_id,
    title: p.title,
    notes: p.notes,
    started_at: new Date().toISOString(),
    exercises: p.exercises.map((ex, i) => ({
      key: `${ex.exercise_id}-${Date.now()}-${i}`,
      exercise_id: ex.exercise_id,
      exercise_name: ex.exercise_name,
      exercise_type: ex.exercise_type,
      rest_seconds: ex.rest_seconds,
      notes: "",
      sets: ex.sets.map((s, si) => ({
        id: `set-${Date.now()}-${i}-${si}`,
        set_type: s.set_type,
        weight:
          s.weight_kg !== null && s.weight_kg !== undefined
            ? String(weightUnit === "lbs" ? kgToLbs(s.weight_kg) : s.weight_kg)
            : "",
        reps: s.reps !== null && s.reps !== undefined ? String(s.reps) : "",
        duration_seconds:
          s.duration_seconds !== null && s.duration_seconds !== undefined ? String(s.duration_seconds) : "",
        distance:
          s.distance_meters !== null && s.distance_meters !== undefined
            ? String(metersToDisplayDistance(s.distance_meters, distanceUnit))
            : "",
        rpe: "",
        is_completed: false,
      })),
    })),
  });

  const [draft, setDraft] = useState<WorkoutDraft>(() =>
    prefill
      ? buildFromPrefill(prefill)
      : {
          routine_id: null,
          title: "Workout",
          notes: "",
          started_at: new Date().toISOString(),
          exercises: [],
        }
  );
  const [savedDraftPrompt, setSavedDraftPrompt] = useState<WorkoutDraft | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  // Rest timer state
  const [restSecondsLeft, setRestSecondsLeft] = useState(0);
  const [restRunning, setRestRunning] = useState(false);
  const [autoStartRest, setAutoStartRest] = useState(true);
  const hydratedRef = useRef(false);
  const fetchedPrevIdsRef = useRef<Set<string>>(new Set());

  // Previous sets cache per exercise_id
  const [prevMap, setPrevMap] = useState<
    Record<
      string,
      Array<{
        set_order: number;
        weight_kg: number | null;
        reps: number | null;
        duration_seconds: number | null;
        distance_meters: number | null;
      }>
    >
  >({});

  // Picker modal & inline custom exercise
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [inlineCustomOpen, setInlineCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customMuscle, setCustomMuscle] = useState<MuscleGroup>("Chest");
  const [customEquip, setCustomEquip] = useState<Equipment>("Barbell");
  const [customType, setCustomType] = useState<ExerciseType>("weight_reps");

  // Finish state
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [finishedWorkout, setFinishedWorkout] = useState<Workout | null>(null);

  // Check localStorage on mount
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as WorkoutDraft;
        if (parsed && Array.isArray(parsed.exercises) && parsed.exercises.length > 0) {
          if (prefill) {
            setSavedDraftPrompt(parsed);
          } else {
            setDraft(parsed);
          }
        }
      }
    } catch {
      // ignore corrupted draft
    } finally {
      hydratedRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist draft (only after initial hydration and once any resume prompt is resolved)
  useEffect(() => {
    if (!hydratedRef.current || savedDraftPrompt || finishedWorkout) return;
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage quota
    }
  }, [draft, savedDraftPrompt, finishedWorkout]);

  // Elapsed timer
  useEffect(() => {
    const startMs = Date.parse(draft.started_at) || Date.now();
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [draft.started_at]);

  // Rest countdown timer
  useEffect(() => {
    if (!restRunning || restSecondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setRestSecondsLeft((s) => {
        if (s <= 1) {
          setRestRunning(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restRunning, restSecondsLeft]);

  // Fetch previous sets once per exercise_id
  useEffect(() => {
    for (const ex of draft.exercises) {
      if (fetchedPrevIdsRef.current.has(ex.exercise_id)) continue;
      fetchedPrevIdsRef.current.add(ex.exercise_id);
      apiFetch(`/api/exercises/${ex.exercise_id}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.previousSets) {
            setPrevMap((prev) => ({ ...prev, [ex.exercise_id]: data.previousSets }));
          }
        })
        .catch(() => {});
    }
  }, [draft.exercises]);

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter(
      (ex) => !q || ex.name.toLowerCase().includes(q) || ex.muscle_group.toLowerCase().includes(q)
    );
  }, [exercises, search]);

  const addExerciseToWorkout = (ex: ExerciseTemplate) => {
    setDraft((prev) => ({
      ...prev,
      exercises: [
        ...prev.exercises,
        {
          key: `${ex.id}-${Date.now()}`,
          exercise_id: ex.id,
          exercise_name: ex.name,
          exercise_type: ex.exercise_type,
          rest_seconds: 90,
          notes: "",
          sets: [
            {
              id: `set-${Date.now()}`,
              set_type: "normal",
              weight: "",
              reps: "",
              duration_seconds: "",
              distance: "",
              rpe: "",
              is_completed: false,
            },
          ],
        },
      ],
    }));
    setPickerOpen(false);
    setSearch("");
  };

  const createAndAddCustomExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    const res = await apiFetch("/api/exercises", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: customName.trim(),
        muscle_group: customMuscle,
        equipment: customEquip,
        exercise_type: customType,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setExercises((prev) => [data.exercise, ...prev]);
      addExerciseToWorkout(data.exercise);
      setCustomName("");
      setInlineCustomOpen(false);
    }
  };

  const toggleSetComplete = (exIdx: number, setIdx: number) => {
    const ex = draft.exercises[exIdx];
    const nextDone = !ex.sets[setIdx].is_completed;
    setDraft((prev) => ({
      ...prev,
      exercises: prev.exercises.map((item, i) =>
        i === exIdx
          ? {
              ...item,
              sets: item.sets.map((s, si) => (si === setIdx ? { ...s, is_completed: nextDone } : s)),
            }
          : item
      ),
    }));
    if (nextDone && autoStartRest && ex.rest_seconds > 0) {
      setRestSecondsLeft(ex.rest_seconds);
      setRestRunning(true);
    }
  };

  const moveExercise = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draft.exercises.length) return;
    setDraft((prev) => {
      const next = [...prev.exercises];
      const [removed] = next.splice(idx, 1);
      next.splice(target, 0, removed);
      return { ...prev, exercises: next };
    });
  };

  const discardWorkout = () => {
    window.localStorage.removeItem(DRAFT_KEY);
    router.push("/workout");
  };

  const finishWorkout = async () => {
    setError("");
    const nonEmptyExercises = draft.exercises
      .map((ex) => ({
        exercise_id: ex.exercise_id,
        notes: ex.notes,
        sets: ex.sets
          .filter((s) => s.is_completed)
          .map((s) => {
            const wNum = s.weight.trim() ? Number(s.weight) : null;
            const dNum = s.distance.trim() ? Number(s.distance) : null;
            return {
              set_type: s.set_type,
              weight_kg:
                wNum !== null && Number.isFinite(wNum)
                  ? weightUnit === "lbs"
                    ? lbsToKg(wNum)
                    : wNum
                  : null,
              reps: s.reps.trim() ? Math.round(Number(s.reps)) : null,
              duration_seconds: s.duration_seconds.trim() ? Math.round(Number(s.duration_seconds)) : null,
              distance_meters:
                dNum !== null && Number.isFinite(dNum) ? displayDistanceToMeters(dNum, distanceUnit) : null,
              rpe: s.rpe.trim() ? Number(s.rpe) : null,
              is_completed: true,
            };
          }),
      }))
      .filter((ex) => ex.sets.length > 0);

    if (nonEmptyExercises.length === 0) {
      setError("Complete at least one set (✓) before finishing the workout.");
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch("/api/workouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          routine_id: draft.routine_id,
          title: draft.title.trim() || "Workout",
          notes: draft.notes,
          started_at: draft.started_at,
          ended_at: new Date().toISOString(),
          exercises: nonEmptyExercises,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to save workout");
        return;
      }
      window.localStorage.removeItem(DRAFT_KEY);
      setFinishedWorkout(data.workout);
    } finally {
      setSaving(false);
    }
  };

  const renderPrevHint = (ex: DraftExercise, setIdx: number) => {
    const prev = prevMap[ex.exercise_id]?.[setIdx];
    if (!prev) return "—";
    if (ex.exercise_type === "weight_reps") {
      return `${formatWeight(prev.weight_kg, weightUnit)} × ${prev.reps ?? 0}`;
    }
    if (ex.exercise_type === "bodyweight_reps") {
      return `${prev.weight_kg ? `+${formatWeight(prev.weight_kg, weightUnit)} × ` : ""}${prev.reps ?? 0}`;
    }
    if (ex.exercise_type === "duration") {
      return `${prev.duration_seconds ?? 0}s`;
    }
    return `${metersToDisplayDistance(prev.distance_meters ?? 0, distanceUnit)}${distanceUnit} · ${prev.duration_seconds ?? 0}s`;
  };

  if (finishedWorkout) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl bg-[#111827] border border-emerald-500/40 p-6 space-y-5 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
          <Trophy className="h-7 w-7" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white">Workout Saved!</h1>
          <p className="text-sm text-slate-400 mt-1">{finishedWorkout.title}</p>
        </div>
        <div className="grid grid-cols-3 gap-3 text-sm">
          <div className="rounded-xl bg-slate-900 p-3">
            <div className="text-xs text-slate-400">Duration</div>
            <div className="font-bold text-white">{formatDurationSeconds(finishedWorkout.duration_seconds)}</div>
          </div>
          <div className="rounded-xl bg-slate-900 p-3">
            <div className="text-xs text-slate-400">Volume</div>
            <div className="font-bold text-white">{formatWeight(finishedWorkout.total_volume_kg, weightUnit)}</div>
          </div>
          <div className="rounded-xl bg-slate-900 p-3">
            <div className="text-xs text-slate-400">PRs Hit</div>
            <div className="font-bold text-amber-300">{finishedWorkout.pr_count ?? 0}</div>
          </div>
        </div>
        <div className="flex justify-center gap-3">
          <Link
            href={`/workout/detail?id=${finishedWorkout.id}`}
            className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-5 py-2.5 text-sm"
          >
            View Summary
          </Link>
          <Link href="/" className="rounded-xl bg-slate-800 hover:bg-slate-700 text-white px-5 py-2.5 text-sm">
            Back to Today
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Unsaved draft banner */}
      {savedDraftPrompt && (
        <div className="rounded-2xl bg-amber-500/15 border border-amber-500/30 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-amber-200">
            Found an in-progress draft (&ldquo;{savedDraftPrompt.title}&rdquo;). Resume it instead?
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setDraft(savedDraftPrompt);
                setSavedDraftPrompt(null);
              }}
              className="rounded-lg bg-amber-400 text-slate-950 font-semibold px-3 py-1.5"
            >
              Resume Draft
            </button>
            <button
              type="button"
              onClick={() => setSavedDraftPrompt(null)}
              className="rounded-lg bg-slate-800 text-slate-300 px-3 py-1.5"
            >
              Keep Current
            </button>
          </div>
        </div>
      )}

      {/* Top Bar */}
      <div className="sticky top-12 md:top-0 z-20 rounded-2xl bg-[#111827]/95 backdrop-blur border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex-1 min-w-0">
          <input
            value={draft.title}
            onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
            className="w-full bg-transparent text-xl font-bold text-white focus:outline-none"
            placeholder="Workout Title"
          />
          <div className="flex items-center gap-3 text-xs text-slate-400 mt-0.5">
            <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
              <Clock className="h-3.5 w-3.5" /> {formatDurationSeconds(elapsedSec)}
            </span>
            <span>·</span>
            <span>{draft.exercises.length} exercises</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={discardWorkout}
            className="rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 px-3.5 py-2 text-xs font-medium"
          >
            Discard
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={finishWorkout}
            className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2 text-sm"
          >
            {saving ? "Saving..." : "Finish Workout"}
          </button>
        </div>
      </div>

      {/* Rest Timer Bar */}
      <div className="rounded-2xl bg-[#0d1320] border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Rest Timer</span>
          <span className={`font-mono text-lg font-bold ${restSecondsLeft > 0 ? "text-cyan-300" : "text-slate-500"}`}>
            {formatDurationSeconds(restSecondsLeft)}
          </span>
          <button
            type="button"
            onClick={() => setRestRunning((r) => !r)}
            disabled={restSecondsLeft <= 0}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-200 disabled:opacity-40"
            title={restRunning ? "Pause" : "Resume"}
          >
            {restRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setRestRunning(false);
              setRestSecondsLeft(0);
            }}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
            title="Reset"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {[60, 90, 120, 180].map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => {
                setRestSecondsLeft(sec);
                setRestRunning(true);
              }}
              className="rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-slate-200"
            >
              {sec}s
            </button>
          ))}
          <button
            type="button"
            onClick={() => setRestSecondsLeft((s) => Math.max(0, s + 15))}
            className="rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-cyan-300"
          >
            +15s
          </button>
          <label className="ml-2 inline-flex items-center gap-1.5 text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={autoStartRest}
              onChange={(e) => setAutoStartRest(e.target.checked)}
              className="accent-emerald-500"
            />
            Auto-start
          </label>
        </div>
      </div>

      {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-sm text-rose-200">{error}</div>}

      {/* Workout Notes */}
      <input
        value={draft.notes}
        onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
        placeholder="Session notes (how you felt, cues, energy)..."
        className="w-full rounded-xl bg-[#111827] border border-slate-800 px-3.5 py-2.5 text-sm text-white"
      />

      {/* Exercise Cards */}
      <div className="space-y-4">
        {draft.exercises.map((ex, exIdx) => {
          let normalCounter = 0;
          return (
            <div key={ex.key} className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Link href={`/exercises/detail?id=${ex.exercise_id}`} className="font-bold text-base text-emerald-300 hover:underline">
                  {ex.exercise_name}
                </Link>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => moveExercise(exIdx, -1)}
                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
                    title="Move up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveExercise(exIdx, 1)}
                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
                    title="Move down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        exercises: prev.exercises.filter((_, i) => i !== exIdx),
                      }))
                    }
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                    title="Remove exercise"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Sets Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-800">
                      <th className="py-1.5 px-1 text-left w-10">Set</th>
                      <th className="py-1.5 px-2 text-left">Previous</th>
                      {(ex.exercise_type === "weight_reps" || ex.exercise_type === "bodyweight_reps") && (
                        <>
                          <th className="py-1.5 px-1 text-left">
                            {ex.exercise_type === "bodyweight_reps" ? `+${weightUnit}` : weightUnit}
                          </th>
                          <th className="py-1.5 px-1 text-left">Reps</th>
                          <th className="py-1.5 px-1 text-left">RPE</th>
                        </>
                      )}
                      {ex.exercise_type === "duration" && (
                        <th className="py-1.5 px-1 text-left">Duration (sec)</th>
                      )}
                      {ex.exercise_type === "distance_duration" && (
                        <>
                          <th className="py-1.5 px-1 text-left">Dist ({distanceUnit})</th>
                          <th className="py-1.5 px-1 text-left">Time (sec)</th>
                        </>
                      )}
                      <th className="py-1.5 px-1 text-center w-12">Done</th>
                      <th className="py-1.5 px-1 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {ex.sets.map((s, setIdx) => {
                      if (s.set_type === "normal") normalCounter++;
                      const badge = setTypeBadge(s.set_type, normalCounter);

                      const updateField = (field: keyof DraftSet, val: string) => {
                        setDraft((prev) => ({
                          ...prev,
                          exercises: prev.exercises.map((item, i) =>
                            i === exIdx
                              ? {
                                  ...item,
                                  sets: item.sets.map((st, si) => (si === setIdx ? { ...st, [field]: val } : st)),
                                }
                              : item
                          ),
                        }));
                      };

                      return (
                        <tr key={s.id} className={s.is_completed ? "bg-emerald-500/5" : ""}>
                          <td className="py-2 px-1">
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((prev) => ({
                                  ...prev,
                                  exercises: prev.exercises.map((item, i) =>
                                    i === exIdx
                                      ? {
                                          ...item,
                                          sets: item.sets.map((st, si) =>
                                            si === setIdx ? { ...st, set_type: cycleSetType(st.set_type) } : st
                                          ),
                                        }
                                      : item
                                  ),
                                }))
                              }
                              title="Tap to cycle Normal / Warmup / Dropset / Failure"
                              className={`h-7 w-7 rounded-lg font-bold ${
                                s.set_type === "warmup"
                                  ? "bg-amber-500/20 text-amber-300"
                                  : s.set_type === "dropset"
                                    ? "bg-purple-500/20 text-purple-300"
                                    : s.set_type === "failure"
                                      ? "bg-rose-500/20 text-rose-300"
                                      : "bg-slate-800 text-slate-200"
                              }`}
                            >
                              {badge}
                            </button>
                          </td>
                          <td className="py-2 px-2 text-slate-400 whitespace-nowrap">{renderPrevHint(ex, setIdx)}</td>

                          {(ex.exercise_type === "weight_reps" || ex.exercise_type === "bodyweight_reps") && (
                            <>
                              <td className="py-2 px-1">
                                <input
                                  type="number"
                                  step="0.5"
                                  value={s.weight}
                                  onChange={(e) => updateField("weight", e.target.value)}
                                  placeholder="0"
                                  className="w-16 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-white"
                                />
                              </td>
                              <td className="py-2 px-1">
                                <input
                                  type="number"
                                  value={s.reps}
                                  onChange={(e) => updateField("reps", e.target.value)}
                                  placeholder="0"
                                  className="w-14 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-white"
                                />
                              </td>
                              <td className="py-2 px-1">
                                <input
                                  type="number"
                                  step="0.5"
                                  min={5}
                                  max={10}
                                  value={s.rpe}
                                  onChange={(e) => updateField("rpe", e.target.value)}
                                  placeholder="—"
                                  className="w-12 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-white"
                                />
                              </td>
                            </>
                          )}

                          {ex.exercise_type === "duration" && (
                            <td className="py-2 px-1">
                              <input
                                type="number"
                                value={s.duration_seconds}
                                onChange={(e) => updateField("duration_seconds", e.target.value)}
                                placeholder="60"
                                className="w-24 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-white"
                              />
                            </td>
                          )}

                          {ex.exercise_type === "distance_duration" && (
                            <>
                              <td className="py-2 px-1">
                                <input
                                  type="number"
                                  step="0.1"
                                  value={s.distance}
                                  onChange={(e) => updateField("distance", e.target.value)}
                                  placeholder="5.0"
                                  className="w-20 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-white"
                                />
                              </td>
                              <td className="py-2 px-1">
                                <input
                                  type="number"
                                  value={s.duration_seconds}
                                  onChange={(e) => updateField("duration_seconds", e.target.value)}
                                  placeholder="1500"
                                  className="w-20 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-white"
                                />
                              </td>
                            </>
                          )}

                          <td className="py-2 px-1 text-center">
                            <button
                              type="button"
                              onClick={() => toggleSetComplete(exIdx, setIdx)}
                              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                                s.is_completed
                                  ? "bg-emerald-500 border-emerald-400 text-slate-950"
                                  : "bg-slate-900 border-slate-700 text-slate-500 hover:text-white"
                              }`}
                            >
                              <Check className="h-4 w-4" />
                            </button>
                          </td>
                          <td className="py-2 px-1 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((prev) => ({
                                  ...prev,
                                  exercises: prev.exercises.map((item, i) =>
                                    i === exIdx
                                      ? { ...item, sets: item.sets.filter((_, si) => si !== setIdx) }
                                      : item
                                  ),
                                }))
                              }
                              className="p-1 text-slate-500 hover:text-rose-300"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    exercises: prev.exercises.map((item, i) => {
                      if (i !== exIdx) return item;
                      const last = item.sets[item.sets.length - 1];
                      return {
                        ...item,
                        sets: [
                          ...item.sets,
                          {
                            id: `set-${Date.now()}-${item.sets.length}`,
                            set_type: "normal",
                            weight: last?.weight ?? "",
                            reps: last?.reps ?? "",
                            duration_seconds: last?.duration_seconds ?? "",
                            distance: last?.distance ?? "",
                            rpe: "",
                            is_completed: false,
                          },
                        ],
                      };
                    }),
                  }))
                }
                className="w-full rounded-xl bg-slate-800/80 hover:bg-slate-800 py-2 text-xs font-medium text-slate-200"
              >
                + Add Set
              </button>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => setPickerOpen(true)}
        className="w-full rounded-2xl border border-dashed border-emerald-500/40 bg-emerald-500/5 hover:bg-emerald-500/10 py-3.5 text-sm font-semibold text-emerald-300 flex items-center justify-center gap-2"
      >
        <Plus className="h-4 w-4" /> Add Exercise
      </button>

      {/* Exercise Picker Modal */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-slate-800 p-5 space-y-4 max-h-[82vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-white">Add Exercise</h3>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setInlineCustomOpen((v) => !v)}
                  className="text-xs text-cyan-300 hover:underline"
                >
                  {inlineCustomOpen ? "Back to List" : "+ Custom Exercise"}
                </button>
                <button type="button" onClick={() => setPickerOpen(false)} className="text-xs text-slate-400 hover:text-white">
                  Close
                </button>
              </div>
            </div>

            {inlineCustomOpen ? (
              <form onSubmit={createAndAddCustomExercise} className="space-y-3">
                <input
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Exercise name..."
                  className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                />
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <select
                    value={customMuscle}
                    onChange={(e) => setCustomMuscle(e.target.value as MuscleGroup)}
                    className="rounded-xl bg-slate-900 border border-slate-700 px-2 py-2 text-white"
                  >
                    {["Chest", "Back", "Legs", "Shoulders", "Arms", "Core", "Full Body", "Cardio"].map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                  <select
                    value={customEquip}
                    onChange={(e) => setCustomEquip(e.target.value as Equipment)}
                    className="rounded-xl bg-slate-900 border border-slate-700 px-2 py-2 text-white"
                  >
                    {["Barbell", "Dumbbell", "Machine", "Cable", "Bodyweight", "Kettlebell", "Cardio", "Other"].map((eq) => (
                      <option key={eq} value={eq}>{eq}</option>
                    ))}
                  </select>
                  <select
                    value={customType}
                    onChange={(e) => setCustomType(e.target.value as ExerciseType)}
                    className="rounded-xl bg-slate-900 border border-slate-700 px-2 py-2 text-white"
                  >
                    <option value="weight_reps">Weight+Reps</option>
                    <option value="bodyweight_reps">Bodyweight</option>
                    <option value="duration">Duration</option>
                    <option value="distance_duration">Cardio</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-emerald-500 text-slate-950 font-semibold py-2 text-sm"
                >
                  Create &amp; Add
                </button>
              </form>
            ) : (
              <>
                <div className="relative">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search exercises..."
                    className="w-full rounded-xl bg-slate-900 border border-slate-700 pl-9 pr-3 py-2 text-sm text-white"
                  />
                </div>
                <div className="overflow-y-auto space-y-1.5 flex-1 pr-1">
                  {filteredExercises.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => addExerciseToWorkout(ex)}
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
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
