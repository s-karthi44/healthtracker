export const DEFAULT_PROFILE_ID = "profile-karthi";
export const PROFILE_STORAGE_KEY = "pulselift_active_profile_id";

export function resolveProfileIdFromRequest(req?: Request): string {
  if (!req) return DEFAULT_PROFILE_ID;
  const headerId = req.headers.get("x-profile-id")?.trim();
  if (headerId) return headerId;
  try {
    const url = new URL(req.url);
    const paramId = url.searchParams.get("profileId")?.trim();
    if (paramId) return paramId;
  } catch {
    // ignore relative URL parse issues
  }
  return DEFAULT_PROFILE_ID;
}
