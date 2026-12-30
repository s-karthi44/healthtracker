"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Bot,
  Calendar,
  Camera,
  ChevronDown,
  CreditCard,
  Dumbbell,
  Flame,
  HeartPulse,
  Moon,
  Plus,
  Receipt,
  Settings,
  SlidersHorizontal,
  Target,
  Trophy,
  Utensils,
} from "lucide-react";
import { apiFetch, getActiveProfileId, setActiveProfileId } from "@/lib/apiClient";
import type {
  FitnessOsSnapshot,
  HabitWithStats,
  HealthGoal,
  MealCategory,
  MealTemplate,
} from "@/lib/fitnessOsTypes";
import { HabitTrackingSection } from "./HabitTrackingSection";
import { MacroTrackerSection } from "./MacroTrackerSection";
import { MuscleGroupSection } from "./MuscleGroupSection";
import { WeeklySplitSection } from "./WeeklySplitSection";
import { HealthGoalsSection } from "./HealthGoalsSection";
import {
  ExpenseModal,
  GoalModal,
  HabitModal,
  MacroTargetModal,
  MealModal,
  MembershipModal,
  PhysiqueModal,
  PrBenchmarksModal,
  ProfileModal,
  QuickExerciseModal,
} from "./FitnessOsModals";

type ActiveModal =
  | null
  | { type: "profile" }
  | { type: "habit"; editing: HabitWithStats | null }
  | { type: "meal"; editing: MealTemplate | null; defaultCategory?: MealCategory; logDirectly?: boolean }
  | { type: "macroTargets" }
  | { type: "goal"; editing: HealthGoal | null }
  | { type: "prs" }
  | { type: "memberships" }
  | { type: "expenses" }
  | { type: "physique" }
  | { type: "exercise" };

function daysUntil(dateStr: string, todayStr: string): number {
  const a = new Date(`${todayStr}T00:00:00Z`).getTime();
  const b = new Date(`${dateStr}T00:00:00Z`).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function FitnessOsDashboard() {
  const [snapshot, setSnapshot] = useState<FitnessOsSnapshot | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<ActiveModal>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadSnapshot = useCallback(async (monthOverride?: string) => {
    try {
      setError(null);
      const monthParam = monthOverride ?? selectedMonth;
      const url = monthParam ? `/api/fitness-os?month=${encodeURIComponent(monthParam)}` : "/api/fitness-os";
      const res = await apiFetch(url, { cache: "no-store" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error ?? `Failed to load Fitness OS (${res.status})`);
        return;
      }
      const data = (await res.json()) as FitnessOsSnapshot;
      if (data.activeProfile?.id && getActiveProfileId() !== data.activeProfile.id) {
        setActiveProfileId(data.activeProfile.id);
      }
      setSnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error loading Fitness OS");
    }
  }, []);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  const handleSelectProfile = async (profileId: string) => {
    setActiveProfileId(profileId);
    await loadSnapshot();
  };

  if (error) {
    return (
      <div className="min-h-screen bg-[#191919] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-[#202020] border border-rose-500/30 p-6 space-y-3 text-center">
          <div className="text-lg font-bold text-white">Unable to connect to Fitness OS</div>
          <p className="text-xs text-rose-300">{error}</p>
          <button
            type="button"
            onClick={() => loadSnapshot()}
            className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="min-h-screen bg-[#191919] text-slate-100 p-6">
        <div className="max-w-[1440px] mx-auto space-y-4">
          <div className="h-14 rounded-xl bg-[#202020] animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-3 h-96 rounded-xl bg-[#202020] animate-pulse" />
            <div className="lg:col-span-9 h-96 rounded-xl bg-[#202020] animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  const {
    todayDate,
    activeProfile,
    profiles,
    habits,
    monthlySheet,
    heatmap30,
    heatmap90,
    macroTargets,
    todayMacroTotals,
    weeklyMacroSummary,
    meals,
    todayMealLogs,
    muscleGroups,
    weeklySplits,
    goals,
    prBenchmarks,
    memberships,
    expenses,
    physiqueCheckIns,
  } = snapshot;

  const macroPct = (val: number, max: number) => Math.min(100, Math.round((val / Math.max(1, max)) * 100));
  const primaryMembership = memberships[0] ?? null;

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#191919] text-slate-100 pb-20 lg:pb-10">
      {/* Top Notion-style Header Bar */}
      <header className="sticky top-0 z-30 bg-[#191919]/95 backdrop-blur border-b border-white/[0.08]">
        <div className="max-w-[1480px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-2xl sm:text-3xl" aria-hidden="true">🥗</span>
            <div>
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white leading-none">
                Fitness OS
              </h1>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {todayDate} · Supabase Synced
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Quick Profile Switcher Pills */}
            <div className="hidden sm:flex items-center gap-1 rounded-xl bg-[#242424] border border-white/10 p-1">
              {profiles.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectProfile(p.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                    p.id === activeProfile.id
                      ? "bg-emerald-500 text-slate-950 font-semibold"
                      : "text-slate-300 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <span>{p.avatar_emoji}</span>
                  <span>{p.name}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setModal({ type: "profile" })}
                className="px-2 py-1 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-white/5"
                title="Manage profiles"
              >
                +
              </button>
            </div>

            {/* Mobile Profile Button */}
            <button
              type="button"
              onClick={() => setModal({ type: "profile" })}
              className="sm:hidden flex items-center gap-1.5 rounded-lg bg-[#242424] border border-white/10 px-2.5 py-1.5 text-xs font-medium text-white"
            >
              <span>{activeProfile.avatar_emoji}</span>
              <span>{activeProfile.name}</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden rounded-lg bg-[#242424] border border-white/10 px-2.5 py-1.5 text-xs text-slate-200"
            >
              {mobileMenuOpen ? "Close Tools" : "Actions & Stats"}
            </button>

            <Link
              href="/workout/active"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-3 py-1.5 text-xs transition-colors"
            >
              <Dumbbell className="h-3.5 w-3.5" /> Start Workout
            </Link>
          </div>
        </div>
      </header>

      {/* Main Two-Column Notion Layout */}
      <div className="max-w-[1480px] mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT SIDEBAR (Matches Notion Fitness OS Sidebar Cards) */}
        <aside className={`lg:col-span-3 space-y-4 ${mobileMenuOpen ? "block" : "hidden lg:block"}`}>
          {/* + ACTION Card */}
          <div className="rounded-xl bg-[#202020] border border-white/[0.08] p-3.5 space-y-2.5">
            <div className="text-[11px] font-semibold tracking-[0.18em] uppercase text-slate-300 flex items-center gap-1.5">
              <span>+</span> ACTION
            </div>
            <div className="space-y-1 text-xs">
              <button
                type="button"
                onClick={() => setModal({ type: "exercise" })}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <Dumbbell className="h-3.5 w-3.5 text-slate-400" /> Add Exercise
              </button>
              <button
                type="button"
                onClick={() => setModal({ type: "expenses" })}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <Receipt className="h-3.5 w-3.5 text-slate-400" /> Add Expense
              </button>
              <button
                type="button"
                onClick={() => setModal({ type: "goal", editing: null })}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <Target className="h-3.5 w-3.5 text-slate-400" /> Add Goal / Challenge
              </button>
              <button
                type="button"
                onClick={() => setModal({ type: "habit", editing: null })}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <Plus className="h-3.5 w-3.5 text-emerald-400" /> Add New Habit
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("section-muscles")}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <Activity className="h-3.5 w-3.5 text-slate-400" /> Muscle Groups
              </button>
              <button
                type="button"
                onClick={() => setModal({ type: "memberships" })}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <CreditCard className="h-3.5 w-3.5 text-slate-400" /> New Membership
              </button>
            </div>
          </div>

          {/* + ACTION (Meals) Card */}
          <div className="rounded-xl bg-[#202020] border border-white/[0.08] p-3.5 space-y-2.5">
            <div className="text-[11px] font-semibold tracking-[0.18em] uppercase text-slate-300 flex items-center gap-1.5">
              <span>+</span> ACTION
            </div>
            <div className="space-y-1 text-xs">
              <button
                type="button"
                onClick={() => setModal({ type: "macroTargets" })}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <Flame className="h-3.5 w-3.5 text-amber-400" /> Macro Target
              </button>
              {(["Breakfast", "Lunch", "Snack", "Dinner"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setModal({ type: "meal", editing: null, defaultCategory: cat, logDirectly: true })}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
                >
                  <Plus className="h-3.5 w-3.5 text-slate-400" /> {cat}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setModal({ type: "meal", editing: null })}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <Plus className="h-3.5 w-3.5 text-emerald-400" /> New Meal Template
              </button>
            </div>
          </div>

          {/* MACRO Daily Report Card */}
          <div className="rounded-xl bg-[#202020] border border-white/[0.08] p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold tracking-[0.18em] uppercase text-slate-300 flex items-center gap-1.5">
                <Utensils className="h-3.5 w-3.5 text-amber-400" /> MACRO
              </div>
              <button
                type="button"
                onClick={() => setModal({ type: "macroTargets" })}
                className="text-[11px] text-slate-400 hover:text-white"
              >
                Edit
              </button>
            </div>

            <div className="rounded-lg bg-[#252525] border border-white/[0.06] p-3 space-y-2.5 text-xs">
              <div className="font-medium text-slate-200">Daily Macro Report</div>

              {[
                { label: "Protein", val: todayMacroTotals.protein_g, max: macroTargets.daily_protein_goal, unit: "g", color: "bg-emerald-400" },
                { label: "Carbs", val: todayMacroTotals.carbs_g, max: macroTargets.daily_carbs_goal, unit: "g", color: "bg-sky-400" },
                { label: "Fat", val: todayMacroTotals.fat_g, max: macroTargets.daily_fat_goal, unit: "g", color: "bg-violet-400" },
                { label: "Calories", val: todayMacroTotals.calories, max: macroTargets.daily_calorie_goal, unit: "kcal", color: "bg-amber-400" },
              ].map((m) => {
                const pct = macroPct(m.val, m.max);
                return (
                  <div key={m.label} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">
                        {m.label}: <span className="text-white font-medium">{m.val}</span> / {m.max} {m.unit}
                      </span>
                      <span className="text-slate-400">{pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div className={`h-full ${m.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* NAVIGATION Card */}
          <div className="rounded-xl bg-[#202020] border border-white/[0.08] p-3.5 space-y-2.5">
            <div className="text-[11px] font-semibold tracking-[0.18em] uppercase text-slate-300">
              NAVIGATION
            </div>
            <nav className="space-y-1 text-xs">
              <button
                type="button"
                onClick={() => scrollToSection("section-macros")}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <Utensils className="h-3.5 w-3.5 text-slate-400" /> Meal Tracker
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("section-split")}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <Calendar className="h-3.5 w-3.5 text-slate-400" /> Workout Split
              </button>
              <Link
                href="/workout"
                className="flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06]"
              >
                <Dumbbell className="h-3.5 w-3.5 text-slate-400" /> Workout Logger
              </Link>
              <Link
                href="/exercises"
                className="flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06]"
              >
                <Activity className="h-3.5 w-3.5 text-slate-400" /> Exercises Library
              </Link>
              <button
                type="button"
                onClick={() => setModal({ type: "prs" })}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <Trophy className="h-3.5 w-3.5 text-slate-400" /> PR Tracker
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("section-muscles")}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" /> Muscle Groups
              </button>
              <button
                type="button"
                onClick={() => setModal({ type: "memberships" })}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <CreditCard className="h-3.5 w-3.5 text-slate-400" /> Membership
              </button>
              <button
                type="button"
                onClick={() => setModal({ type: "expenses" })}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <Receipt className="h-3.5 w-3.5 text-slate-400" /> Expense Tracker
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("section-goals")}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <Target className="h-3.5 w-3.5 text-slate-400" /> Habit Goal Setting
              </button>
              <button
                type="button"
                onClick={() => setModal({ type: "physique" })}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] text-left"
              >
                <Camera className="h-3.5 w-3.5 text-slate-400" /> Physique Check In
              </button>
              <div className="pt-2 mt-2 border-t border-white/10 space-y-1">
                <Link href="/sleep" className="flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06]">
                  <Moon className="h-3.5 w-3.5 text-indigo-400" /> Sleep Tracker
                </Link>
                <Link href="/health" className="flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06]">
                  <HeartPulse className="h-3.5 w-3.5 text-rose-400" /> Health &amp; Vitals
                </Link>
                <Link href="/coach" className="flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06]">
                  <Bot className="h-3.5 w-3.5 text-emerald-400" /> AI Health Coach
                </Link>
                <Link href="/settings" className="flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06]">
                  <Settings className="h-3.5 w-3.5 text-slate-400" /> Settings &amp; Backup
                </Link>
              </div>
            </nav>
          </div>

          {/* PR-TRACKER Card */}
          <div className="rounded-xl bg-[#202020] border border-white/[0.08] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold tracking-[0.18em] uppercase text-slate-300">
                PR-TRACKER
              </div>
              <button
                type="button"
                onClick={() => setModal({ type: "prs" })}
                className="text-[11px] text-slate-400 hover:text-white"
              >
                Edit
              </button>
            </div>
            <div className="rounded-lg bg-[#252525] border border-white/[0.06] p-3 space-y-2 text-[11px]">
              <div className="font-semibold text-white">My Stats</div>
              <div className="space-y-1 text-slate-300">
                {prBenchmarks.map((b) => (
                  <div key={`cur-${b.id}`}>
                    Current {b.label} = <span className="text-white font-semibold">{b.current_kg} kg</span>
                  </div>
                ))}
              </div>
              <div className="pt-1.5 border-t border-white/10 space-y-1 text-slate-400">
                {prBenchmarks.map((b) => (
                  <div key={`tgt-${b.id}`}>
                    Target {b.label} = <span className="text-emerald-300 font-medium">{b.target_kg} kg</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* MEMBERSHIP Card */}
          <div className="rounded-xl bg-[#202020] border border-white/[0.08] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold tracking-[0.18em] uppercase text-slate-300">
                MEMBERSHIP
              </div>
              <button
                type="button"
                onClick={() => setModal({ type: "memberships" })}
                className="text-[11px] text-slate-400 hover:text-white"
              >
                Manage
              </button>
            </div>
            {primaryMembership ? (
              <div className="rounded-lg bg-[#252525] border border-white/[0.06] p-3 space-y-1.5 text-xs">
                <div className="font-semibold text-white">{primaryMembership.name}</div>
                <div className="flex flex-wrap gap-1.5 text-[10px]">
                  <span className="rounded bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5">
                    {primaryMembership.status}
                  </span>
                  <span className="rounded bg-amber-500/20 text-amber-300 px-1.5 py-0.5">
                    {primaryMembership.billing_cycle}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  Next payment in {Math.max(0, daysUntil(primaryMembership.next_payment_date, todayDate))} days
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setModal({ type: "memberships" })}
                className="w-full py-2 rounded-lg border border-dashed border-white/10 text-xs text-slate-400 hover:text-white"
              >
                + Add Membership
              </button>
            )}
          </div>
        </aside>

        {/* MAIN COLUMN */}
        <main className="lg:col-span-9 space-y-5 min-w-0">
          <HabitTrackingSection
            habits={habits}
            monthlySheet={monthlySheet}
            heatmap30={heatmap30}
            heatmap90={heatmap90}
            todayDate={todayDate}
            affirmationQuote={activeProfile.affirmation_quote ?? "Focused, intentional, and ready for the month ahead."}
            onChangeMonth={async (monthIso) => {
              setSelectedMonth(monthIso);
              await loadSnapshot(monthIso);
            }}
            onToggleCheckin={async (habitId, date) => {
              await apiFetch("/api/habits/checkin", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ habitId, date }),
              });
              await loadSnapshot();
            }}
            onUpdateMonthlyGoal={async (habitId, monthlyGoal) => {
              await apiFetch(`/api/habits/${habitId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ monthly_goal: monthlyGoal }),
              });
              await loadSnapshot();
            }}
            onSaveAffirmation={async (quote) => {
              await apiFetch("/api/profiles", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: activeProfile.id, affirmation_quote: quote }),
              });
              await loadSnapshot();
            }}
            onOpenNewHabit={() => setModal({ type: "habit", editing: null })}
            onEditHabit={(h) => setModal({ type: "habit", editing: h })}
            onDeleteHabit={async (id) => {
              await apiFetch(`/api/habits/${id}`, { method: "DELETE" });
              await loadSnapshot();
            }}
          />

          <MacroTrackerSection
            meals={meals}
            todayMealLogs={todayMealLogs}
            weeklyMacroSummary={weeklyMacroSummary}
            macroTargets={macroTargets}
            onOpenNewMeal={(defaultCategory) =>
              setModal({ type: "meal", editing: null, defaultCategory })
            }
            onEditMeal={(m) => setModal({ type: "meal", editing: m })}
            onDeleteMeal={async (id) => {
              await apiFetch(`/api/meals/${id}`, { method: "DELETE" });
              await loadSnapshot();
            }}
            onToggleFavorite={async (m) => {
              await apiFetch(`/api/meals/${m.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ is_favorite: !m.is_favorite }),
              });
              await loadSnapshot();
            }}
            onLogMeal={async (m) => {
              await apiFetch("/api/meals/log", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ meal_id: m.id }),
              });
              await loadSnapshot();
            }}
            onDeleteMealLog={async (id) => {
              await apiFetch(`/api/meals/log?id=${encodeURIComponent(id)}`, { method: "DELETE" });
              await loadSnapshot();
            }}
          />

          <MuscleGroupSection
            muscleGroups={muscleGroups}
            onOpenNewExercise={() => setModal({ type: "exercise" })}
          />

          <WeeklySplitSection
            splits={weeklySplits}
            onSaveSplitDay={async (dayIndex, splitTitle, exList) => {
              await apiFetch("/api/splits", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ day_index: dayIndex, split_title: splitTitle, exercises: exList }),
              });
              await loadSnapshot();
            }}
          />

          <HealthGoalsSection
            goals={goals}
            todayDate={todayDate}
            onOpenNewGoal={() => setModal({ type: "goal", editing: null })}
            onEditGoal={(g) => setModal({ type: "goal", editing: g })}
            onToggleGoalDone={async (g) => {
              await apiFetch(`/api/goals/${g.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ is_completed: !g.is_completed }),
              });
              await loadSnapshot();
            }}
            onDeleteGoal={async (id) => {
              await apiFetch(`/api/goals/${id}`, { method: "DELETE" });
              await loadSnapshot();
            }}
          />
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 flex items-center justify-around bg-[#191919]/95 backdrop-blur border-t border-white/10 py-1.5">
        <button
          type="button"
          onClick={() => scrollToSection("section-habits")}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] text-emerald-400"
        >
          <Flame className="h-4 w-4" />
          <span>Habits</span>
        </button>
        <button
          type="button"
          onClick={() => scrollToSection("section-macros")}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] text-slate-300"
        >
          <Utensils className="h-4 w-4" />
          <span>Macros</span>
        </button>
        <Link href="/workout/active" className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] text-slate-300">
          <Dumbbell className="h-4 w-4" />
          <span>Workout</span>
        </Link>
        <button
          type="button"
          onClick={() => scrollToSection("section-split")}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] text-slate-300"
        >
          <Calendar className="h-4 w-4" />
          <span>Split</span>
        </button>
        <Link href="/coach" className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] text-slate-300">
          <Bot className="h-4 w-4" />
          <span>Coach</span>
        </Link>
      </nav>

      {/* Modals */}
      {modal?.type === "profile" && (
        <ProfileModal
          profiles={profiles}
          activeProfileId={activeProfile.id}
          onSelectProfile={handleSelectProfile}
          onClose={() => setModal(null)}
          onChanged={loadSnapshot}
        />
      )}
      {modal?.type === "habit" && (
        <HabitModal
          editing={modal.editing}
          onClose={() => setModal(null)}
          onSaved={loadSnapshot}
        />
      )}
      {modal?.type === "meal" && (
        <MealModal
          editing={modal.editing}
          defaultCategory={modal.defaultCategory}
          logDirectly={modal.logDirectly}
          onClose={() => setModal(null)}
          onSaved={loadSnapshot}
        />
      )}
      {modal?.type === "macroTargets" && (
        <MacroTargetModal
          targets={macroTargets}
          onClose={() => setModal(null)}
          onSaved={loadSnapshot}
        />
      )}
      {modal?.type === "goal" && (
        <GoalModal
          editing={modal.editing}
          onClose={() => setModal(null)}
          onSaved={loadSnapshot}
        />
      )}
      {modal?.type === "prs" && (
        <PrBenchmarksModal
          benchmarks={prBenchmarks}
          onClose={() => setModal(null)}
          onSaved={loadSnapshot}
        />
      )}
      {modal?.type === "memberships" && (
        <MembershipModal
          memberships={memberships}
          onClose={() => setModal(null)}
          onSaved={loadSnapshot}
        />
      )}
      {modal?.type === "expenses" && (
        <ExpenseModal
          expenses={expenses}
          onClose={() => setModal(null)}
          onSaved={loadSnapshot}
        />
      )}
      {modal?.type === "physique" && (
        <PhysiqueModal
          checkIns={physiqueCheckIns}
          onClose={() => setModal(null)}
          onSaved={loadSnapshot}
        />
      )}
      {modal?.type === "exercise" && (
        <QuickExerciseModal onClose={() => setModal(null)} onSaved={loadSnapshot} />
      )}
    </div>
  );
}
