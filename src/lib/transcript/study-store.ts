import { accountScopedStorageName } from "./browser-storage-scope";

export const ACTIVE_STUDY_KEY = "shield:active-study";

export function loadActiveStudyId(accountId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(
      accountScopedStorageName(ACTIVE_STUDY_KEY, accountId),
    );
  } catch {
    return null;
  }
}

export function saveActiveStudyId(accountId: string, studyId: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      accountScopedStorageName(ACTIVE_STUDY_KEY, accountId),
      studyId,
    );
  } catch {
    return;
  }
}
