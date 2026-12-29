"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Edit3, FolderPlus, Play, Plus, Trash2 } from "lucide-react";
import type { Routine, RoutineFolder } from "@/lib/types";
import { apiFetch } from "@/lib/apiClient";

export function RoutinesManager({
  initialFolders,
  initialRoutines,
}: {
  initialFolders: RoutineFolder[];
  initialRoutines: Routine[];
}) {
  const router = useRouter();
  const [folders, setFolders] = useState<RoutineFolder[]>(initialFolders);
  const [routines, setRoutines] = useState<Routine[]>(initialRoutines);
  const [folderName, setFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);

  const reload = async () => {
    const res = await apiFetch("/api/routines", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setFolders(data.folders);
      setRoutines(data.routines);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderName.trim()) return;
    setCreatingFolder(true);
    try {
      const res = await apiFetch("/api/routines/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: folderName.trim() }),
      });
      if (res.ok) {
        setFolderName("");
        await reload();
      }
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleDeleteFolder = async (id: string, name: string) => {
    if (!window.confirm(`Remove folder "${name}"? Routines inside will be moved to Other Routines.`)) return;
    await apiFetch(`/api/routines/folders?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await reload();
  };

  const handleDuplicate = async (id: string) => {
    const res = await apiFetch(`/api/routines/${id}`, { method: "POST" });
    if (res.ok) await reload();
  };

  const handleDeleteRoutine = async (id: string, name: string) => {
    if (!window.confirm(`Delete routine "${name}"?`)) return;
    const res = await apiFetch(`/api/routines/${id}`, { method: "DELETE" });
    if (res.ok) {
      await reload();
      router.refresh();
    }
  };

  const grouped: Array<{ folder: RoutineFolder | null; items: Routine[] }> = [
    ...folders.map((folder) => ({
      folder,
      items: routines.filter((r) => r.folder_id === folder.id),
    })),
    {
      folder: null,
      items: routines.filter((r) => !r.folder_id || !folders.some((f) => f.id === r.folder_id)),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Routines</h1>
          <p className="text-sm text-slate-400">Organize your splits in folders and launch workouts in one click</p>
        </div>
        <Link
          href="/routines/new"
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2.5 text-sm"
        >
          <Plus className="h-4 w-4" /> New Routine
        </Link>
      </div>

      {/* Add Folder */}
      <form onSubmit={handleCreateFolder} className="flex gap-2 max-w-md">
        <input
          value={folderName}
          onChange={(e) => setFolderName(e.target.value)}
          placeholder="New folder name (e.g. Hypertrophy)..."
          className="flex-1 rounded-xl bg-[#111827] border border-slate-800 px-3.5 py-2 text-sm text-white"
        />
        <button
          type="submit"
          disabled={creatingFolder}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-sm font-medium text-slate-200"
        >
          <FolderPlus className="h-4 w-4" /> Add Folder
        </button>
      </form>

      {/* Folder Groups */}
      <div className="space-y-6">
        {grouped.map((group) => {
          if (!group.folder && group.items.length === 0) return null;
          return (
            <section key={group.folder?.id ?? "uncategorized"} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
                  {group.folder ? group.folder.name : "Other Routines"} ({group.items.length})
                </h2>
                {group.folder && (
                  <button
                    type="button"
                    onClick={() => handleDeleteFolder(group.folder!.id, group.folder!.name)}
                    className="text-xs text-slate-500 hover:text-rose-400"
                  >
                    Remove folder
                  </button>
                )}
              </div>

              {group.items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-800 p-5 text-xs text-slate-500">
                  No routines in this folder yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {group.items.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-col justify-between rounded-2xl bg-[#111827] border border-slate-800/90 p-5 space-y-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-bold text-base text-white">{r.name}</h3>
                          <span className="rounded-lg bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300 shrink-0">
                            {r.exercises?.length ?? 0} ex
                          </span>
                        </div>
                        {r.notes && <p className="text-xs text-slate-400 line-clamp-2">{r.notes}</p>}
                        <ul className="space-y-1 text-xs text-slate-300 pt-1">
                          {(r.exercises ?? []).slice(0, 4).map((ex) => (
                            <li key={ex.id} className="truncate">
                              • {ex.target_sets}× {ex.exercise_name}
                            </li>
                          ))}
                          {(r.exercises?.length ?? 0) > 4 && (
                            <li className="text-slate-500">+ {(r.exercises?.length ?? 0) - 4} more</li>
                          )}
                        </ul>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-800/80">
                        <Link
                          href={`/workout/active?routineId=${r.id}`}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2 text-xs"
                        >
                          <Play className="h-3.5 w-3.5" /> Start
                        </Link>
                        <Link
                          href={`/routines/edit?id=${r.id}`}
                          className="rounded-xl bg-slate-800 hover:bg-slate-700 p-2 text-slate-300"
                          title="Edit routine"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(r.id)}
                          className="rounded-xl bg-slate-800 hover:bg-slate-700 p-2 text-slate-300"
                          title="Duplicate routine"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRoutine(r.id, r.name)}
                          className="rounded-xl bg-slate-800 hover:bg-rose-500/20 p-2 text-slate-400 hover:text-rose-300"
                          title="Delete routine"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
