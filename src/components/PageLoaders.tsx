"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { apiFetch } from "@/lib/apiClient";
import type {
  CoachInsight,
  CoachMessage,
  DailyHealthLog,
  DashboardSummary,
  ExerciseTemplate,
  ReadinessSummary,
  Routine,
  RoutineFolder,
  SleepLog,
  UserSettings,
  Workout,
} from "@/lib/types";
import { TodayHub } from "./TodayHub";
import { WorkoutHub } from "./WorkoutHub";
import { WorkoutLogger, type PrefillWorkoutInput } from "./WorkoutLogger";
import { WorkoutDetailView } from "./WorkoutDetailView";
import { RoutinesManager } from "./RoutinesManager";
import { RoutineEditor } from "./RoutineEditor";
import { ExerciseLibrary } from "./ExerciseLibrary";
import { ExerciseDetailView } from "./ExerciseDetailView";
import { SleepTracker } from "./SleepTracker";
import { HealthVitals } from "./HealthVitals";
import { CoachChat } from "./CoachChat";
import { SettingsPanel } from "./SettingsPanel";

function LoadingCard({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="rounded-2xl bg-[#111827] border border-slate-800 p-8 text-center text-sm text-slate-400">
      {label}
    </div>
  );
}

export function TodayPageLoader() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  useEffect(() => {
    apiFetch("/api/dashboard", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d));
  }, []);
  if (!data) return <LoadingCard label="Loading Today..." />;
  return <TodayHub initialData={data} />;
}

export function WorkoutPageLoader() {
  const [state, setState] = useState<{
    workouts: Workout[];
    routines: Routine[];
    folders: RoutineFolder[];
    settings: UserSettings;
  } | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch("/api/workouts", { cache: "no-store" }).then((r) => r.json()),
      apiFetch("/api/routines", { cache: "no-store" }).then((r) => r.json()),
      apiFetch("/api/settings", { cache: "no-store" }).then((r) => r.json()),
    ]).then(([w, r, s]) => {
      setState({
        workouts: w.workouts ?? [],
        routines: r.routines ?? [],
        folders: r.folders ?? [],
        settings: s.settings,
      });
    });
  }, []);

  if (!state) return <LoadingCard label="Loading Workouts..." />;
  return (
    <WorkoutHub
      workouts={state.workouts}
      routines={state.routines}
      folders={state.folders}
      weightUnit={state.settings.weight_unit}
    />
  );
}

function ActiveWorkoutInner() {
  const searchParams = useSearchParams();
  const routineId = searchParams.get("routineId");
  const repeatWorkoutId = searchParams.get("repeatWorkoutId");

  const [state, setState] = useState<{
    exercises: ExerciseTemplate[];
    settings: UserSettings;
    prefill: PrefillWorkoutInput | null;
  } | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch("/api/exercises", { cache: "no-store" }).then((r) => r.json()),
      apiFetch("/api/settings", { cache: "no-store" }).then((r) => r.json()),
      routineId
        ? apiFetch(`/api/routines/${routineId}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
        : Promise.resolve(null),
      repeatWorkoutId
        ? apiFetch(`/api/workouts/${repeatWorkoutId}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
        : Promise.resolve(null),
    ]).then(([exRes, sRes, rRes, wRes]) => {
      let prefill: PrefillWorkoutInput | null = null;
      if (rRes?.routine) {
        const routine: Routine = rRes.routine;
        prefill = {
          routine_id: routine.id,
          title: routine.name,
          notes: routine.notes,
          exercises: (routine.exercises ?? []).map((re) => ({
            exercise_id: re.exercise_id,
            exercise_name: re.exercise_name ?? "Exercise",
            exercise_type: re.exercise_type ?? "weight_reps",
            rest_seconds: re.rest_seconds ?? 90,
            sets: Array.from({ length: Math.max(1, re.target_sets || 3) }, () => ({
              set_type: "normal",
              weight_kg: re.target_weight_kg ?? null,
              reps: re.target_reps ?? null,
              duration_seconds: null,
              distance_meters: null,
            })),
          })),
        };
      } else if (wRes?.workout) {
        const past: Workout = wRes.workout;
        prefill = {
          routine_id: past.routine_id,
          title: past.title,
          notes: past.notes,
          exercises: (past.exercises ?? []).map((we) => ({
            exercise_id: we.exercise_id,
            exercise_name: we.exercise_name ?? "Exercise",
            exercise_type: we.exercise_type ?? "weight_reps",
            rest_seconds: 90,
            sets: we.sets.map((s) => ({
              set_type: s.set_type,
              weight_kg: s.weight_kg,
              reps: s.reps,
              duration_seconds: s.duration_seconds,
              distance_meters: s.distance_meters,
            })),
          })),
        };
      }

      setState({
        exercises: exRes.exercises ?? [],
        settings: sRes.settings,
        prefill,
      });
    });
  }, [routineId, repeatWorkoutId]);

  if (!state) return <LoadingCard label="Preparing Workout..." />;
  return (
    <WorkoutLogger
      exercises={state.exercises}
      weightUnit={state.settings.weight_unit}
      distanceUnit={state.settings.distance_unit}
      prefill={state.prefill}
    />
  );
}

export function ActiveWorkoutPageLoader() {
  return (
    <Suspense fallback={<LoadingCard label="Preparing Workout..." />}>
      <ActiveWorkoutInner />
    </Suspense>
  );
}

function WorkoutDetailInner() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id");
  const [state, setState] = useState<{ workout: Workout; settings: UserSettings } | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!id) {
      setNotFound(true);
      return;
    }
    Promise.all([
      apiFetch(`/api/workouts/${id}`, { cache: "no-store" }),
      apiFetch("/api/settings", { cache: "no-store" }),
    ]).then(async ([wRes, sRes]) => {
      if (!wRes.ok) {
        setNotFound(true);
        return;
      }
      const wData = await wRes.json();
      const sData = await sRes.json();
      setState({ workout: wData.workout, settings: sData.settings });
    });
  }, [id]);

  if (notFound) return <LoadingCard label="Workout not found." />;
  if (!state) return <LoadingCard label="Loading Workout..." />;
  return (
    <WorkoutDetailView
      workout={state.workout}
      weightUnit={state.settings.weight_unit}
      distanceUnit={state.settings.distance_unit}
    />
  );
}

export function WorkoutDetailPageLoader() {
  return (
    <Suspense fallback={<LoadingCard label="Loading Workout..." />}>
      <WorkoutDetailInner />
    </Suspense>
  );
}

export function RoutinesPageLoader() {
  const [state, setState] = useState<{ folders: RoutineFolder[]; routines: Routine[] } | null>(null);
  useEffect(() => {
    apiFetch("/api/routines", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setState({ folders: d.folders ?? [], routines: d.routines ?? [] }));
  }, []);
  if (!state) return <LoadingCard label="Loading Routines..." />;
  return <RoutinesManager initialFolders={state.folders} initialRoutines={state.routines} />;
}

export function NewRoutinePageLoader() {
  const [state, setState] = useState<{
    folders: RoutineFolder[];
    exercises: ExerciseTemplate[];
    settings: UserSettings;
  } | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch("/api/routines", { cache: "no-store" }).then((r) => r.json()),
      apiFetch("/api/exercises", { cache: "no-store" }).then((r) => r.json()),
      apiFetch("/api/settings", { cache: "no-store" }).then((r) => r.json()),
    ]).then(([rData, exData, sData]) => {
      setState({
        folders: rData.folders ?? [],
        exercises: exData.exercises ?? [],
        settings: sData.settings,
      });
    });
  }, []);

  if (!state) return <LoadingCard label="Loading Routine Editor..." />;
  return (
    <RoutineEditor
      folders={state.folders}
      exercises={state.exercises}
      weightUnit={state.settings.weight_unit}
    />
  );
}

function RoutineEditInner() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id");
  const [state, setState] = useState<{
    routine: Routine;
    folders: RoutineFolder[];
    exercises: ExerciseTemplate[];
    settings: UserSettings;
  } | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!id) {
      setNotFound(true);
      return;
    }
    Promise.all([
      apiFetch(`/api/routines/${id}`, { cache: "no-store" }),
      apiFetch("/api/routines", { cache: "no-store" }),
      apiFetch("/api/exercises", { cache: "no-store" }),
      apiFetch("/api/settings", { cache: "no-store" }),
    ]).then(async ([oneRes, allRes, exRes, sRes]) => {
      if (!oneRes.ok) {
        setNotFound(true);
        return;
      }
      const [oneData, allData, exData, sData] = await Promise.all([
        oneRes.json(),
        allRes.json(),
        exRes.json(),
        sRes.json(),
      ]);
      setState({
        routine: oneData.routine,
        folders: allData.folders ?? [],
        exercises: exData.exercises ?? [],
        settings: sData.settings,
      });
    });
  }, [id]);

  if (notFound) return <LoadingCard label="Routine not found." />;
  if (!state) return <LoadingCard label="Loading Routine..." />;
  return (
    <RoutineEditor
      routine={state.routine}
      folders={state.folders}
      exercises={state.exercises}
      weightUnit={state.settings.weight_unit}
    />
  );
}

export function RoutineEditPageLoader() {
  return (
    <Suspense fallback={<LoadingCard label="Loading Routine..." />}>
      <RoutineEditInner />
    </Suspense>
  );
}

export function ExercisesPageLoader() {
  const [exercises, setExercises] = useState<ExerciseTemplate[] | null>(null);
  useEffect(() => {
    apiFetch("/api/exercises", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setExercises(d.exercises ?? []));
  }, []);
  if (!exercises) return <LoadingCard label="Loading Exercises..." />;
  return <ExerciseLibrary initialExercises={exercises} />;
}

function ExerciseDetailInner() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id");
  const [state, setState] = useState<{
    exercise: ExerciseTemplate;
    stats: Parameters<typeof ExerciseDetailView>[0]["stats"];
    settings: UserSettings;
  } | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!id) {
      setNotFound(true);
      return;
    }
    Promise.all([
      apiFetch(`/api/exercises/${id}`, { cache: "no-store" }),
      apiFetch("/api/settings", { cache: "no-store" }),
    ]).then(async ([exRes, sRes]) => {
      if (!exRes.ok) {
        setNotFound(true);
        return;
      }
      const exData = await exRes.json();
      const sData = await sRes.json();
      setState({ exercise: exData.exercise, stats: exData.stats, settings: sData.settings });
    });
  }, [id]);

  if (notFound) return <LoadingCard label="Exercise not found." />;
  if (!state) return <LoadingCard label="Loading Exercise..." />;
  return (
    <ExerciseDetailView
      exercise={state.exercise}
      stats={state.stats}
      weightUnit={state.settings.weight_unit}
      distanceUnit={state.settings.distance_unit}
    />
  );
}

export function ExerciseDetailPageLoader() {
  return (
    <Suspense fallback={<LoadingCard label="Loading Exercise..." />}>
      <ExerciseDetailInner />
    </Suspense>
  );
}

export function SleepPageLoader() {
  const [state, setState] = useState<{ logs: SleepLog[]; settings: UserSettings } | null>(null);
  useEffect(() => {
    Promise.all([
      apiFetch("/api/sleep?days=90", { cache: "no-store" }).then((r) => r.json()),
      apiFetch("/api/settings", { cache: "no-store" }).then((r) => r.json()),
    ]).then(([sl, st]) => setState({ logs: sl.logs ?? [], settings: st.settings }));
  }, []);
  if (!state) return <LoadingCard label="Loading Sleep..." />;
  return <SleepTracker initialLogs={state.logs} sleepGoalHours={state.settings.sleep_hours_goal} />;
}

export function HealthPageLoader() {
  const [state, setState] = useState<{ logs: DailyHealthLog[]; settings: UserSettings } | null>(null);
  useEffect(() => {
    Promise.all([
      apiFetch("/api/health?days=30", { cache: "no-store" }).then((r) => r.json()),
      apiFetch("/api/settings", { cache: "no-store" }).then((r) => r.json()),
    ]).then(([h, st]) => setState({ logs: h.logs ?? [], settings: st.settings }));
  }, []);
  if (!state) return <LoadingCard label="Loading Health & Vitals..." />;
  return <HealthVitals initialLogs={state.logs} weightUnit={state.settings.weight_unit} />;
}

export function CoachPageLoader() {
  const [state, setState] = useState<{
    messages: CoachMessage[];
    insights: CoachInsight[];
    readiness: ReadinessSummary;
    geminiConfigured: boolean;
  } | null>(null);
  useEffect(() => {
    apiFetch("/api/coach", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setState(d));
  }, []);
  if (!state) return <LoadingCard label="Loading Coach..." />;
  return (
    <CoachChat
      initialMessages={state.messages}
      initialInsights={state.insights}
      readiness={state.readiness}
      geminiConfigured={state.geminiConfigured}
    />
  );
}

export function SettingsPageLoader() {
  const [state, setState] = useState<{ settings: UserSettings; geminiConfigured: boolean } | null>(null);
  useEffect(() => {
    apiFetch("/api/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setState(d));
  }, []);
  if (!state) return <LoadingCard label="Loading Settings..." />;
  return <SettingsPanel initialSettings={state.settings} geminiConfigured={state.geminiConfigured} />;
}
