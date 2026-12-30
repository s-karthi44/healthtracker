"use client";

import { useState } from "react";
import { Trash2, X } from "lucide-react";
import { apiFetch } from "@/lib/apiClient";
import type {
  FitnessExpense,
  HabitColor,
  HabitWithStats,
  HealthGoal,
  MacroTargets,
  MealCategory,
  MealTemplate,
  Membership,
  PhysiqueCheckIn,
  PrBenchmark,
  Profile,
} from "@/lib/fitnessOsTypes";

function ModalFrame({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-[#202020] border border-white/15 p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="text-base font-bold text-white">{title}</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const inputCls =
  "w-full rounded-lg bg-[#161616] border border-white/10 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500";
const btnPrimary =
  "w-full rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2 text-sm transition-colors disabled:opacity-50";

export function ProfileModal({
  profiles,
  activeProfileId,
  onSelectProfile,
  onClose,
  onChanged,
}: {
  profiles: Profile[];
  activeProfileId: string;
  onSelectProfile: (id: string) => Promise<void>;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("💪");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setErr("");
    try {
      const res = await apiFetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), avatar_emoji: emoji.trim() || "💪" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error ?? "Failed to create profile");
        return;
      }
      setName("");
      await onSelectProfile(data.profile.id);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    setErr("");
    try {
      const res = await apiFetch(`/api/profiles?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error ?? "Failed to delete profile");
        return;
      }
      if (id === activeProfileId && profiles.length > 1) {
        const next = profiles.find((p) => p.id !== id);
        if (next) await onSelectProfile(next.id);
      } else {
        await onChanged();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title="Switch or Add Profile" onClose={onClose}>
      <div className="space-y-2">
        {profiles.map((p) => (
          <div
            key={p.id}
            className={`flex items-center justify-between rounded-xl border p-2.5 ${
              p.id === activeProfileId
                ? "bg-emerald-500/15 border-emerald-500/40"
                : "bg-[#181818] border-white/10"
            }`}
          >
            <button
              type="button"
              onClick={async () => {
                await onSelectProfile(p.id);
                onClose();
              }}
              className="flex items-center gap-2.5 text-left flex-1"
            >
              <span className="text-xl">{p.avatar_emoji}</span>
              <div>
                <div className="text-sm font-semibold text-white">{p.name}</div>
                <div className="text-[11px] text-slate-400">
                  {p.id === activeProfileId ? "Active profile" : "Click to switch"}
                </div>
              </div>
            </button>
            {profiles.length > 1 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDelete(p.id)}
                className="p-1.5 text-slate-400 hover:text-rose-400"
                title="Delete profile"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
      </div>

      <form onSubmit={handleCreate} className="pt-3 border-t border-white/10 space-y-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Add New Profile</div>
        <div className="grid grid-cols-4 gap-2">
          <input
            value={emoji}
            onChange={(e) => setEmoji(e.target.value)}
            placeholder="🏋️"
            className={`${inputCls} text-center`}
            maxLength={4}
          />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Profile name (e.g. Karthi)"
            className={`${inputCls} col-span-3`}
            required
          />
        </div>
        {err && <div className="text-xs text-rose-400">{err}</div>}
        <button type="submit" disabled={busy} className={btnPrimary}>
          {busy ? "Creating..." : "Create & Switch Profile"}
        </button>
      </form>
    </ModalFrame>
  );
}

export function HabitModal({
  editing,
  onClose,
  onSaved,
}: {
  editing: HabitWithStats | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState(editing?.name ?? "");
  const [icon, setIcon] = useState(editing?.icon ?? "✅");
  const [color, setColor] = useState<HabitColor>(editing?.color ?? "emerald");
  const [target, setTarget] = useState(String(editing?.target_per_week ?? 7));
  const [monthlyGoal, setMonthlyGoal] = useState(editing?.monthly_goal ? String(editing.monthly_goal) : "");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const url = editing ? `/api/habits/${editing.id}` : "/api/habits";
      const method = editing ? "PATCH" : "POST";
      const res = await apiFetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          icon,
          color,
          target_per_week: Number(target) || 7,
          monthly_goal: monthlyGoal.trim() ? Number(monthlyGoal) : null,
        }),
      });
      if (res.ok) {
        await onSaved();
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title={editing ? "Edit Habit" : "Add New Habit"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="text-xs text-slate-400 block mb-1">Habit Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Daily Coding, Workout, Read 20 Pages"
            className={inputCls}
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Icon / Emoji</label>
            <input value={icon} onChange={(e) => setIcon(e.target.value)} className={inputCls} maxLength={4} />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Target Days / Week</label>
            <input
              type="number"
              min={1}
              max={7}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>
        <div>
          <label className="text-xs text-slate-400 block mb-1">Monthly Goal (days, blank = full month)</label>
          <input
            type="number"
            min={1}
            max={31}
            value={monthlyGoal}
            onChange={(e) => setMonthlyGoal(e.target.value)}
            placeholder="Optional (e.g. 20 or 30)"
            className={inputCls}
          />
        </div>
        <div>
          <label className="text-xs text-slate-400 block mb-1">Color Theme</label>
          <select value={color} onChange={(e) => setColor(e.target.value as HabitColor)} className={inputCls}>
            <option value="amber">Amber</option>
            <option value="blue">Blue</option>
            <option value="orange">Orange</option>
            <option value="emerald">Emerald</option>
            <option value="pink">Pink</option>
            <option value="violet">Violet</option>
            <option value="cyan">Cyan</option>
          </select>
        </div>
        <button type="submit" disabled={busy} className={btnPrimary}>
          {busy ? "Saving..." : editing ? "Save Habit" : "Create Habit"}
        </button>
      </form>
    </ModalFrame>
  );
}

export function MealModal({
  editing,
  defaultCategory,
  logDirectly,
  onClose,
  onSaved,
}: {
  editing: MealTemplate | null;
  defaultCategory?: MealCategory;
  logDirectly?: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState(editing?.name ?? "");
  const [category, setCategory] = useState<MealCategory>(editing?.category ?? defaultCategory ?? "Lunch");
  const [calories, setCalories] = useState(String(editing?.calories ?? 500));
  const [protein, setProtein] = useState(String(editing?.protein_g ?? 35));
  const [carbs, setCarbs] = useState(String(editing?.carbs_g ?? 50));
  const [fat, setFat] = useState(String(editing?.fat_g ?? 15));
  const [emoji, setEmoji] = useState(editing?.image_emoji ?? "🥗");
  const [favorite, setFavorite] = useState(editing?.is_favorite ?? true);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (logDirectly && !editing) {
        await apiFetch("/api/meals/log", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            category,
            calories: Number(calories),
            protein_g: Number(protein),
            carbs_g: Number(carbs),
            fat_g: Number(fat),
          }),
        });
      } else {
        const url = editing ? `/api/meals/${editing.id}` : "/api/meals";
        await apiFetch(url, {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            category,
            calories: Number(calories),
            protein_g: Number(protein),
            carbs_g: Number(carbs),
            fat_g: Number(fat),
            image_emoji: emoji,
            is_favorite: favorite,
          }),
        });
      }
      await onSaved();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame
      title={editing ? "Edit Meal" : logDirectly ? `Log ${category}` : "Create Meal Template"}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-4 gap-2">
          <input value={emoji} onChange={(e) => setEmoji(e.target.value)} className={`${inputCls} text-center`} maxLength={4} />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Meal name"
            className={`${inputCls} col-span-3`}
            required
          />
        </div>
        <div>
          <label className="text-xs text-slate-400 block mb-1">Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value as MealCategory)} className={inputCls}>
            <option value="Breakfast">Breakfast</option>
            <option value="Lunch">Lunch</option>
            <option value="Snack">Snack</option>
            <option value="Dinner">Dinner</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Calories (kcal)</label>
            <input type="number" value={calories} onChange={(e) => setCalories(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Protein (g)</label>
            <input type="number" value={protein} onChange={(e) => setProtein(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Carbs (g)</label>
            <input type="number" value={carbs} onChange={(e) => setCarbs(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Fat (g)</label>
            <input type="number" value={fat} onChange={(e) => setFat(e.target.value)} className={inputCls} />
          </div>
        </div>
        {!logDirectly && (
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input type="checkbox" checked={favorite} onChange={(e) => setFavorite(e.target.checked)} />
            Show in Favorite Meals
          </label>
        )}
        <button type="submit" disabled={busy} className={btnPrimary}>
          {busy ? "Saving..." : logDirectly ? "Log Meal Today" : editing ? "Save Meal" : "Save Meal Template"}
        </button>
      </form>
    </ModalFrame>
  );
}

export function MacroTargetModal({
  targets,
  onClose,
  onSaved,
}: {
  targets: MacroTargets;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [calories, setCalories] = useState(String(targets.daily_calorie_goal));
  const [protein, setProtein] = useState(String(targets.daily_protein_goal));
  const [carbs, setCarbs] = useState(String(targets.daily_carbs_goal));
  const [fat, setFat] = useState(String(targets.daily_fat_goal));
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch("/api/fitness-os", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          macroTargets: {
            daily_calorie_goal: Number(calories),
            daily_protein_goal: Number(protein),
            daily_carbs_goal: Number(carbs),
            daily_fat_goal: Number(fat),
          },
        }),
      });
      await onSaved();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title="Daily Macro Targets" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Calories (kcal)</label>
            <input type="number" value={calories} onChange={(e) => setCalories(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Protein (g)</label>
            <input type="number" value={protein} onChange={(e) => setProtein(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Carbs (g)</label>
            <input type="number" value={carbs} onChange={(e) => setCarbs(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Fat (g)</label>
            <input type="number" value={fat} onChange={(e) => setFat(e.target.value)} className={inputCls} />
          </div>
        </div>
        <button type="submit" disabled={busy} className={btnPrimary}>
          {busy ? "Saving..." : "Update Targets"}
        </button>
      </form>
    </ModalFrame>
  );
}

export function GoalModal({
  editing,
  onClose,
  onSaved,
}: {
  editing: HealthGoal | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [title, setTitle] = useState(editing?.title ?? "");
  const [startVal, setStartVal] = useState(String(editing?.start_value ?? 0));
  const [currentVal, setCurrentVal] = useState(String(editing?.current_value ?? 0));
  const [targetVal, setTargetVal] = useState(String(editing?.target_value ?? 100));
  const [unit, setUnit] = useState(editing?.unit ?? "kg");
  const [deadline, setDeadline] = useState(editing?.deadline_date ?? "");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const url = editing ? `/api/goals/${editing.id}` : "/api/goals";
      await apiFetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          start_value: Number(startVal),
          current_value: Number(currentVal),
          target_value: Number(targetVal),
          unit,
          deadline_date: deadline || null,
        }),
      });
      await onSaved();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title={editing ? "Edit Health Goal" : "New Health Goal"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="text-xs text-slate-400 block mb-1">Goal Title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Bench Press 100kg" className={inputCls} required />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Start</label>
            <input type="number" step="any" value={startVal} onChange={(e) => setStartVal(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Current</label>
            <input type="number" step="any" value={currentVal} onChange={(e) => setCurrentVal(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Target</label>
            <input type="number" step="any" value={targetVal} onChange={(e) => setTargetVal(e.target.value)} className={inputCls} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Unit</label>
            <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="kg, km, %, days" className={inputCls} />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Deadline</label>
            <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={inputCls} />
          </div>
        </div>
        <button type="submit" disabled={busy} className={btnPrimary}>
          {busy ? "Saving..." : editing ? "Save Goal" : "Create Goal"}
        </button>
      </form>
    </ModalFrame>
  );
}

export function PrBenchmarksModal({
  benchmarks,
  onClose,
  onSaved,
}: {
  benchmarks: PrBenchmark[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [values, setValues] = useState(
    benchmarks.map((b) => ({ lift_key: b.lift_key, label: b.label, current_kg: String(b.current_kg), target_kg: String(b.target_kg) }))
  );
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      for (const v of values) {
        await apiFetch("/api/fitness-os", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prBenchmark: {
              lift_key: v.lift_key,
              current_kg: Number(v.current_kg),
              target_kg: Number(v.target_kg),
            },
          }),
        });
      }
      await onSaved();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title="Edit PR Benchmarks (kg)" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        {values.map((v, idx) => (
          <div key={v.lift_key} className="rounded-lg bg-[#181818] border border-white/10 p-3 space-y-2">
            <div className="text-xs font-semibold text-white">{v.label}</div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Current (kg)</label>
                <input
                  type="number"
                  value={v.current_kg}
                  onChange={(e) =>
                    setValues((prev) => prev.map((item, i) => (i === idx ? { ...item, current_kg: e.target.value } : item)))
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Target (kg)</label>
                <input
                  type="number"
                  value={v.target_kg}
                  onChange={(e) =>
                    setValues((prev) => prev.map((item, i) => (i === idx ? { ...item, target_kg: e.target.value } : item)))
                  }
                  className={inputCls}
                />
              </div>
            </div>
          </div>
        ))}
        <button type="submit" disabled={busy} className={btnPrimary}>
          {busy ? "Saving..." : "Save PR Stats"}
        </button>
      </form>
    </ModalFrame>
  );
}

export function MembershipModal({
  memberships,
  onClose,
  onSaved,
}: {
  memberships: Membership[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [cycle, setCycle] = useState<"Monthly" | "Quarterly" | "Yearly">("Monthly");
  const [fee, setFee] = useState("1500");
  const [nextDate, setNextDate] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch("/api/memberships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          billing_cycle: cycle,
          fee_amount: Number(fee),
          next_payment_date: nextDate,
        }),
      });
      setName("");
      await onSaved();
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    await apiFetch(`/api/memberships?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await onSaved();
  };

  return (
    <ModalFrame title="Gym Memberships" onClose={onClose}>
      <div className="space-y-2">
        {memberships.map((m) => (
          <div key={m.id} className="flex items-center justify-between rounded-lg bg-[#181818] border border-white/10 p-2.5 text-xs">
            <div>
              <div className="font-semibold text-white">{m.name}</div>
              <div className="text-slate-400">
                {m.status} · {m.billing_cycle} · Next: {m.next_payment_date}
              </div>
            </div>
            <button type="button" onClick={() => remove(m.id)} className="p-1 text-slate-400 hover:text-rose-400">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <form onSubmit={add} className="space-y-3 pt-3 border-t border-white/10">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Gym / Club Name" className={inputCls} required />
        <div className="grid grid-cols-3 gap-2">
          <select value={cycle} onChange={(e) => setCycle(e.target.value as "Monthly" | "Quarterly" | "Yearly")} className={inputCls}>
            <option value="Monthly">Monthly</option>
            <option value="Quarterly">Quarterly</option>
            <option value="Yearly">Yearly</option>
          </select>
          <input type="number" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="Fee" className={inputCls} />
          <input type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} className={inputCls} required />
        </div>
        <button type="submit" disabled={busy} className={btnPrimary}>
          {busy ? "Adding..." : "Add Membership"}
        </button>
      </form>
    </ModalFrame>
  );
}

export function ExpenseModal({
  expenses,
  onClose,
  onSaved,
}: {
  expenses: FitnessExpense[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<"Gym" | "Supplements" | "Gear" | "Food" | "Other">("Supplements");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);

  const total = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, category, amount: Number(amount) }),
      });
      setTitle("");
      setAmount("");
      await onSaved();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title={`Expense Tracker (Total ₹${total})`} onClose={onClose}>
      <form onSubmit={add} className="space-y-2.5">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Whey Protein, Lifting Straps" className={inputCls} required />
        <div className="grid grid-cols-2 gap-2">
          <select value={category} onChange={(e) => setCategory(e.target.value as FitnessExpense["category"])} className={inputCls}>
            <option value="Gym">Gym</option>
            <option value="Supplements">Supplements</option>
            <option value="Gear">Gear</option>
            <option value="Food">Food</option>
            <option value="Other">Other</option>
          </select>
          <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" className={inputCls} required />
        </div>
        <button type="submit" disabled={busy} className={btnPrimary}>Add Expense</button>
      </form>
      <div className="space-y-1.5 max-h-56 overflow-y-auto pt-2 border-t border-white/10">
        {expenses.length === 0 ? (
          <div className="text-xs text-slate-500 text-center py-4">No fitness expenses recorded yet.</div>
        ) : (
          expenses.map((ex) => (
            <div key={ex.id} className="flex items-center justify-between text-xs rounded-lg bg-[#181818] px-3 py-2">
              <div>
                <div className="text-white font-medium">{ex.title}</div>
                <div className="text-[11px] text-slate-400">{ex.category} · {ex.expense_date}</div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-amber-300">₹{ex.amount}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/expenses?id=${encodeURIComponent(ex.id)}`, { method: "DELETE" });
                    await onSaved();
                  }}
                  className="text-slate-500 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </ModalFrame>
  );
}

export function PhysiqueModal({
  checkIns,
  onClose,
  onSaved,
}: {
  checkIns: PhysiqueCheckIn[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [weight, setWeight] = useState("");
  const [bodyFat, setBodyFat] = useState("");
  const [waist, setWaist] = useState("");
  const [arms, setArms] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch("/api/physique", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weight_kg: weight ? Number(weight) : null,
          body_fat_pct: bodyFat ? Number(bodyFat) : null,
          waist_cm: waist ? Number(waist) : null,
          arms_cm: arms ? Number(arms) : null,
          notes,
        }),
      });
      setWeight("");
      setBodyFat("");
      setWaist("");
      setArms("");
      setNotes("");
      await onSaved();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title="Physique Check-In" onClose={onClose}>
      <form onSubmit={add} className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <input type="number" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="Weight (kg)" className={inputCls} />
          <input type="number" step="0.1" value={bodyFat} onChange={(e) => setBodyFat(e.target.value)} placeholder="Body Fat (%)" className={inputCls} />
          <input type="number" step="0.1" value={waist} onChange={(e) => setWaist(e.target.value)} placeholder="Waist (cm)" className={inputCls} />
          <input type="number" step="0.1" value={arms} onChange={(e) => setArms(e.target.value)} placeholder="Arms (cm)" className={inputCls} />
        </div>
        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (lighting, pump, energy)" className={inputCls} />
        <button type="submit" disabled={busy} className={btnPrimary}>Save Check-In</button>
      </form>
      <div className="space-y-1.5 max-h-56 overflow-y-auto pt-2 border-t border-white/10">
        {checkIns.length === 0 ? (
          <div className="text-xs text-slate-500 text-center py-4">No physique check-ins logged yet.</div>
        ) : (
          checkIns.map((c) => (
            <div key={c.id} className="flex items-center justify-between text-xs rounded-lg bg-[#181818] px-3 py-2">
              <div>
                <div className="text-white font-medium">{c.checkin_date}</div>
                <div className="text-[11px] text-slate-400">
                  {c.weight_kg ? `${c.weight_kg} kg` : "—"} · {c.body_fat_pct ? `${c.body_fat_pct}% BF` : "—"}
                  {c.waist_cm ? ` · Waist ${c.waist_cm}cm` : ""}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiFetch(`/api/physique?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
                  await onSaved();
                }}
                className="text-slate-500 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </ModalFrame>
  );
}

export function QuickExerciseModal({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [muscle, setMuscle] = useState("Chest");
  const [equipment, setEquipment] = useState("Dumbbell");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch("/api/exercises", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, muscle_group: muscle, equipment, exercise_type: "weight_reps" }),
      });
      await onSaved();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title="Add Custom Exercise" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Exercise name" className={inputCls} required />
        <div className="grid grid-cols-2 gap-2">
          <select value={muscle} onChange={(e) => setMuscle(e.target.value)} className={inputCls}>
            {["Chest", "Back", "Legs", "Shoulders", "Arms", "Core", "Full Body", "Cardio"].map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <select value={equipment} onChange={(e) => setEquipment(e.target.value)} className={inputCls}>
            {["Barbell", "Dumbbell", "Machine", "Cable", "Bodyweight", "Kettlebell", "Cardio", "Other"].map((eq) => (
              <option key={eq} value={eq}>{eq}</option>
            ))}
          </select>
        </div>
        <button type="submit" disabled={busy} className={btnPrimary}>Add Exercise</button>
      </form>
    </ModalFrame>
  );
}
