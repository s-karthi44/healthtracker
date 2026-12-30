"use client";

import { useState } from "react";
import { Edit3, Plus, Star, Trash2, Utensils } from "lucide-react";
import type { MacroTargets, MealCategory, MealLog, MealTemplate } from "@/lib/fitnessOsTypes";

export function MacroTrackerSection({
  meals,
  todayMealLogs,
  weeklyMacroSummary,
  macroTargets,
  onOpenNewMeal,
  onEditMeal,
  onDeleteMeal,
  onToggleFavorite,
  onLogMeal,
  onDeleteMealLog,
}: {
  meals: MealTemplate[];
  todayMealLogs: MealLog[];
  weeklyMacroSummary: Array<{ date: string; calories: number; protein_g: number; carbs_g: number; fat_g: number }>;
  macroTargets: MacroTargets;
  onOpenNewMeal: (defaultCategory?: MealCategory) => void;
  onEditMeal: (meal: MealTemplate) => void;
  onDeleteMeal: (id: string) => Promise<void>;
  onToggleFavorite: (meal: MealTemplate) => Promise<void>;
  onLogMeal: (meal: MealTemplate) => Promise<void>;
  onDeleteMealLog: (id: string) => Promise<void>;
}) {
  const [tab, setTab] = useState<"favorites" | "all" | "week">("favorites");
  const visibleMeals = tab === "favorites" ? meals.filter((m) => m.is_favorite) : meals;

  return (
    <section id="section-macros" className="rounded-xl bg-[#202020] border border-white/[0.08] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Utensils className="h-4 w-4 text-amber-400" />
          <h2 className="text-xs sm:text-sm font-semibold tracking-[0.18em] uppercase text-slate-200">
            MACRO-TRACKER
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab("favorites")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              tab === "favorites" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            Favorite Meals
          </button>
          <button
            type="button"
            onClick={() => setTab("all")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              tab === "all" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            All Meals ({meals.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("week")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              tab === "week" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            Current Week Report
          </button>
          <button
            type="button"
            onClick={() => onOpenNewMeal()}
            className="ml-1 inline-flex items-center gap-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-medium px-2.5 py-1 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> New Meal
          </button>
        </div>
      </div>

      {tab === "week" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {weeklyMacroSummary.map((d) => {
              const pct = Math.min(100, Math.round((d.calories / Math.max(1, macroTargets.daily_calorie_goal)) * 100));
              return (
                <div key={d.date} className="rounded-lg bg-[#252525] border border-white/[0.08] p-2.5 space-y-1.5 text-xs">
                  <div className="text-slate-400 font-medium">{d.date.slice(5)}</div>
                  <div className="text-white font-bold">{d.calories} kcal</div>
                  <div className="text-[11px] text-slate-400">
                    P {d.protein_g}g · C {d.carbs_g}g · F {d.fat_g}g
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          {todayMealLogs.length > 0 && (
            <div className="rounded-lg bg-[#252525] border border-white/[0.08] p-3 space-y-2">
              <div className="text-xs font-semibold text-slate-300">Today&apos;s Logged Meals</div>
              <div className="divide-y divide-white/5">
                {todayMealLogs.map((l) => (
                  <div key={l.id} className="py-1.5 flex items-center justify-between text-xs gap-2">
                    <div>
                      <span className="text-white font-medium">{l.name}</span>{" "}
                      <span className="text-slate-400">({l.category})</span>
                    </div>
                    <div className="flex items-center gap-3 text-slate-300">
                      <span>{l.calories} kcal · P {l.protein_g}g</span>
                      <button
                        type="button"
                        onClick={() => onDeleteMealLog(l.id)}
                        className="text-slate-500 hover:text-rose-400"
                        title="Remove meal log"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {visibleMeals.map((m) => (
              <div
                key={m.id}
                className="rounded-xl bg-[#252525] border border-white/[0.08] overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className={`h-24 bg-gradient-to-br ${m.accent} flex items-center justify-center relative`}>
                    <span className="text-4xl">{m.image_emoji}</span>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(m)}
                      className={`absolute top-2 right-2 p-1 rounded-md bg-black/40 ${
                        m.is_favorite ? "text-amber-400" : "text-slate-400 hover:text-white"
                      }`}
                      title="Toggle favorite"
                    >
                      <Star className="h-3.5 w-3.5" fill={m.is_favorite ? "currentColor" : "none"} />
                    </button>
                  </div>
                  <div className="p-3 space-y-2">
                    <div className="flex items-start justify-between gap-1">
                      <div>
                        <div className="text-sm font-semibold text-white leading-snug">{m.name}</div>
                        <div className="text-[10px] text-slate-400 uppercase tracking-wider">{m.category}</div>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onEditMeal(m)}
                          className="p-1 text-slate-400 hover:text-white"
                          title="Edit meal"
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMeal(m.id)}
                          className="p-1 text-slate-400 hover:text-rose-400"
                          title="Delete meal"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1 text-[11px] text-slate-300">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Calories</span>
                        <span className="text-amber-300 font-medium">{m.calories} kcal</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Protein</span>
                        <span className="text-emerald-300 font-medium">{m.protein_g} g</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Carbs</span>
                        <span className="text-sky-300 font-medium">{m.carbs_g} g</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Fat</span>
                        <span className="text-violet-300 font-medium">{m.fat_g} g</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="px-3 pb-3">
                  <button
                    type="button"
                    onClick={() => onLogMeal(m)}
                    className="w-full py-1.5 rounded-lg bg-[#1b1b1b] hover:bg-emerald-500 hover:text-slate-950 border border-white/10 text-xs font-medium text-slate-200 transition-colors"
                  >
                    + Log Today
                  </button>
                </div>
              </div>
            ))}
          </div>

          {todayMealLogs.length > 0 && (
            <div className="rounded-lg bg-[#252525] border border-white/[0.08] px-3 py-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400 font-medium">Logged today:</span>
              {todayMealLogs.map((l) => (
                <span
                  key={l.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/5 border border-white/10 px-2.5 py-0.5 text-slate-200"
                >
                  {l.name} ({l.calories} kcal)
                  <button
                    type="button"
                    onClick={() => onDeleteMealLog(l.id)}
                    className="text-slate-400 hover:text-rose-400"
                    title="Remove"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
