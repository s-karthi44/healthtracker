import { offlineRequest } from "./offlineStore";

export const IS_OFFLINE_APK = process.env.NEXT_PUBLIC_OFFLINE_APK === "1";

export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  if (IS_OFFLINE_APK) {
    return offlineRequest(input, init);
  }
  return fetch(input, init);
}

export async function triggerExportDownload(format: "json" | "workouts-csv" | "health-csv"): Promise<void> {
  const filename =
    format === "json"
      ? "pulselift-backup.json"
      : format === "workouts-csv"
        ? "pulselift-workouts.csv"
        : "pulselift-health.csv";

  const res = await apiFetch(`/api/export?format=${format}`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
