import {
  normalizeDictionaryEntries,
  resolveStudyDictionary,
  type LegacyStudyDictionaryStorage,
  type StudyDictionaryStorage,
  WORKSPACE_DICTIONARY,
  type WorkspaceDictionaryEntry,
} from "./workspace-dictionary.ts";
import { accountScopedStorageName } from "./browser-storage-scope.ts";
import { isHomeProject } from "./project-models.ts";

export const WORKSPACE_DICTIONARY_KEY = "shield:workspace-dictionary";
export const STUDY_DICTIONARY_KEY = "shield:study-dictionary";

function parseEntry(value: unknown): WorkspaceDictionaryEntry | null {
  if (!value || typeof value !== "object") return null;
  const entry = value as Partial<WorkspaceDictionaryEntry>;
  if (
    typeof entry.term !== "string" ||
    !entry.term.trim() ||
    typeof entry.heard !== "string" ||
    !entry.heard.trim()
  ) {
    return null;
  }
  return {
    term: entry.term.trim(),
    heard: entry.heard.trim(),
    enabled: typeof entry.enabled === "boolean" ? entry.enabled : true,
  };
}

function parseEntries(value: unknown): WorkspaceDictionaryEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const parsed = parseEntry(entry);
    return parsed ? [parsed] : [];
  });
}

export function loadWorkspaceDictionary(
  accountId?: string | null,
): WorkspaceDictionaryEntry[] {
  if (typeof window === "undefined" || !accountId) {
    return WORKSPACE_DICTIONARY.map((entry) => ({ ...entry }));
  }
  try {
    const raw = localStorage.getItem(
      accountScopedStorageName(WORKSPACE_DICTIONARY_KEY, accountId),
    );
    if (!raw) {
      return WORKSPACE_DICTIONARY.map((entry) => ({ ...entry }));
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return WORKSPACE_DICTIONARY.map((entry) => ({ ...entry }));
    }
    return parseEntries(parsed);
  } catch {
    return WORKSPACE_DICTIONARY.map((entry) => ({ ...entry }));
  }
}

export function saveWorkspaceDictionary(
  accountId: string | null | undefined,
  entries: WorkspaceDictionaryEntry[],
): boolean {
  if (typeof window === "undefined" || !accountId) return false;
  try {
    const normalized = entries.map((entry) => ({
      term: entry.term.trim(),
      heard: entry.heard.trim(),
      enabled: entry.enabled,
    }));
    localStorage.setItem(
      accountScopedStorageName(WORKSPACE_DICTIONARY_KEY, accountId),
      JSON.stringify(normalized),
    );
    return true;
  } catch {
    return false;
  }
}

function studyDictionaryStorageKey(
  accountId: string,
  projectId: string,
): string {
  return accountScopedStorageName(
    `${STUDY_DICTIONARY_KEY}:${projectId}`,
    accountId,
  );
}

export function loadStudyDictionary(
  accountId: string,
  projectId: string,
): WorkspaceDictionaryEntry[] {
  if (isHomeProject(projectId)) return loadWorkspaceDictionary(accountId);
  const workspaceEntries = loadWorkspaceDictionary(accountId);
  if (typeof window === "undefined") return [];
  const key = studyDictionaryStorageKey(accountId, projectId);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      const inherited = normalizeDictionaryEntries(workspaceEntries);
      localStorage.setItem(
        key,
        JSON.stringify({ version: 2, revision: 1, entries: inherited }),
      );
      return inherited;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      const entries = resolveStudyDictionary(workspaceEntries, {
        version: 1,
        entries: parseEntries(parsed),
        removedWorkspaceEntries: [],
      });
      localStorage.setItem(
        key,
        JSON.stringify({ version: 2, revision: 1, entries }),
      );
      return entries;
    }
    if (!parsed || typeof parsed !== "object") return [];
    const storage = parsed as
      Partial<StudyDictionaryStorage> | Partial<LegacyStudyDictionaryStorage>;
    if (storage.version === 2) {
      return normalizeDictionaryEntries(parseEntries(storage.entries));
    }
    const legacy = storage as Partial<LegacyStudyDictionaryStorage>;
    const entries = resolveStudyDictionary(workspaceEntries, {
      version: 1,
      entries: parseEntries(legacy.entries),
      removedWorkspaceEntries: Array.isArray(legacy.removedWorkspaceEntries)
        ? legacy.removedWorkspaceEntries.filter(
            (key): key is string => typeof key === "string",
          )
        : [],
    });
    localStorage.setItem(
      key,
      JSON.stringify({ version: 2, revision: 1, entries }),
    );
    return entries;
  } catch {
    return [];
  }
}

export function loadDictionaryForProject(
  accountId: string,
  projectId: string,
): WorkspaceDictionaryEntry[] {
  return isHomeProject(projectId)
    ? loadWorkspaceDictionary(accountId)
    : loadStudyDictionary(accountId, projectId);
}

export function studyDictionaryVersion(
  accountId: string,
  projectId: string,
): number {
  if (isHomeProject(projectId)) return 1;
  if (typeof window === "undefined") return 1;
  try {
    const raw = localStorage.getItem(
      studyDictionaryStorageKey(accountId, projectId),
    );
    if (!raw) return 1;
    const parsed = JSON.parse(raw) as Partial<StudyDictionaryStorage>;
    return parsed.version === 2 &&
      typeof parsed.revision === "number" &&
      Number.isFinite(parsed.revision)
      ? Math.max(1, Math.floor(parsed.revision))
      : 1;
  } catch {
    return 1;
  }
}

export function saveStudyDictionary(
  accountId: string,
  projectId: string,
  entries: WorkspaceDictionaryEntry[],
): boolean {
  if (isHomeProject(projectId)) {
    return saveWorkspaceDictionary(accountId, entries);
  }
  if (typeof window === "undefined") return false;
  const normalized = normalizeDictionaryEntries(entries);
  const storage: StudyDictionaryStorage = {
    version: 2,
    revision: studyDictionaryVersion(accountId, projectId) + 1,
    entries: normalized,
  };
  try {
    localStorage.setItem(
      studyDictionaryStorageKey(accountId, projectId),
      JSON.stringify(storage),
    );
    return true;
  } catch {
    return false;
  }
}

export function clearStudyDictionary(
  accountId: string,
  projectId: string,
): void {
  if (isHomeProject(projectId)) {
    throw new Error("Home uses the Global Dictionary.");
  }
  saveStudyDictionary(accountId, projectId, []);
}

export function deleteStudyDictionary(
  accountId: string,
  projectId: string,
): void {
  if (typeof window === "undefined" || isHomeProject(projectId)) return;
  try {
    localStorage.removeItem(studyDictionaryStorageKey(accountId, projectId));
  } catch {
    return;
  }
}

export function resetWorkspaceDictionary(
  accountId?: string | null,
): WorkspaceDictionaryEntry[] {
  const seeded = WORKSPACE_DICTIONARY.map((entry) => ({ ...entry }));
  saveWorkspaceDictionary(accountId, seeded);
  return seeded;
}

export const loadGlobalDictionary = loadWorkspaceDictionary;
export const saveGlobalDictionary = saveWorkspaceDictionary;
export const resetGlobalDictionary = resetWorkspaceDictionary;
