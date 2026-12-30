"use client";

import { useState } from "react";
import Link from "next/link";
import { Calendar, Check, Edit3, Play, Plus, X } from "lucide-react";
import type { WeeklySplitDay } from "@/lib/fitnessOsTypes";

export function WeeklySplitSection({
  splits,
  onSaveSplitDay,
}: {
  splits: WeeklySplitDay[];
  onSaveSplitDay: (dayIndex: number, splitTitle: string, exercises: string[]) => Promise<void>;
}) {
  const [tab, setTab] = useState<"week" | "customize">("week");
  const [editingDay, setEditingDay] = useState<number | null>(null);
  const [titleInput, setTitleInput] = useState("");
  const [newExInput, setNewExInput] = useState("");
  const [saving, setSaving] = useState(false);

  const startEdit = (day: WeeklySplitDay) => {
    setEditingDay(day.day_index);
    setTitleInput(day.split_title);
    setNewExInput("");
  };

  const handleSaveTitle = async (day: WeeklySplitDay) => {
    setSaving(true);
    try {
      await onSaveSplitDay(day.day_index, titleInput, day.exercises);
      setEditingDay(null);
    } finally {
      setSaving(false);
    }
  };

  const handleAddExercise = async (day: WeeklySplitDay) => {
    const val = newExInput.trim();
    if (!val) return;
    setSaving(true);
    try {
      await onSaveSplitDay(day.day_index, day.split_title, [...day.exercises, val]);
      setNewExInput("");
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveExercise = async (day: WeeklySplitDay, idx: number) => {
    const next = day.exercises.filter((_, i) => i !== idx);
    await onSaveSplitDay(day.day_index, day.split_title, next);
  };

  return (
    <section id="section-split" className="rounded-xl bg-[#202020] border border-white/[0.08] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Calendar className="h-4 w-4 text-violet-400" />
          <h2 className="text-xs sm:text-sm font-semibold tracking-[0.18em] uppercase text-slate-200">
            WEEKLY-SPLIT
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab("week")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              tab === "week" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            Week
          </button>
          <button
            type="button"
            onClick={() => setTab("customize")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              tab === "customize" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            Customization
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        {splits.map((day) => (
          <div
            key={day.id}
            className="rounded-xl bg-[#252525] border border-white/[0.08] p-3 flex flex-col justify-between gap-3"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-400 border-b border-white/10 pb-1.5">
                <span className="font-medium text-slate-200">{day.day_name}</span>
                <span>{day.exercises.length}</span>
              </div>

              {editingDay === day.day_index ? (
                <div className="flex items-center gap-1">
                  <input
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    className="w-full rounded bg-[#181818] border border-white/15 px-2 py-1 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveTitle(day)}
                    className="p-1 rounded bg-emerald-500 text-slate-950"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold tracking-wide text-white">{day.split_title}</span>
                  <button
                    type="button"
                    onClick={() => startEdit(day)}
                    className="p-1 rounded text-slate-400 hover:text-white"
                    title="Edit split"
                  >
                    <Edit3 className="h-3 w-3" />
                  </button>
                </div>
              )}

              <ul className="space-y-1 text-[11px] text-slate-300">
                {day.exercises.map((ex, idx) => (
                  <li key={`${day.id}-${idx}`} className="flex items-center justify-between gap-1 group">
                    <span className="truncate">• {ex}</span>
                    {tab === "customize" && (
                      <button
                        type="button"
                        onClick={() => handleRemoveExercise(day, idx)}
                        className="text-slate-500 hover:text-rose-400 shrink-0"
                        title="Remove"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5 pt-1">
              {tab === "customize" || editingDay === day.day_index ? (
                <div className="flex items-center gap-1">
                  <input
                    value={editingDay === day.day_index ? newExInput : ""}
                    onFocus={() => setEditingDay(day.day_index)}
                    onChange={(e) => {
                      if (editingDay !== day.day_index) startEdit(day);
                      setNewExInput(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddExercise(day);
                      }
                    }}
                    placeholder="+ Add exercise"
                    className="w-full rounded bg-[#181818] border border-white/10 px-2 py-1 text-[11px] text-white placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddExercise(day)}
                    className="p-1 rounded bg-white/10 hover:bg-white/20 text-white shrink-0"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <Link
                  href="/workout/active"
                  className="w-full py-1 px-2 rounded-md bg-[#1b1b1b] hover:bg-white/10 border border-white/10 text-[11px] text-slate-300 flex items-center justify-center gap-1"
                >
                  <Play className="h-3 w-3 text-emerald-400" /> Start
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
