import { offlineRequest } from "./offlineStore";
import { DEFAULT_PROFILE_ID, PROFILE_STORAGE_KEY } from "./profileContext";

export const IS_OFFLINE_APK = process.env.NEXT_PUBLIC_OFFLINE_APK === "1";

export function getActiveProfileId(): string {
  if (typeof window === "undefined") return DEFAULT_PROFILE_ID;
  return window.localStorage.getItem(PROFILE_STORAGE_KEY) || DEFAULT_PROFILE_ID;
}

export function setActiveProfileId(profileId: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(PROFILE_STORAGE_KEY, profileId);
}

export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers ?? {});
  if (!headers.has("x-profile-id")) {
    headers.set("x-profile-id", getActiveProfileId());
  }
  const mergedInit: RequestInit = { ...init, headers };
  if (IS_OFFLINE_APK) {
    return offlineRequest(input, mergedInit);
  }
  return fetch(input, mergedInit);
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
