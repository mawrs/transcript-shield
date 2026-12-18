export type WorkspaceDictionaryEntry = {
  term: string;
  heard: string;
  enabled: boolean;
};

export type LegacyStudyDictionaryStorage = {
  version: 1;
  entries: WorkspaceDictionaryEntry[];
  removedWorkspaceEntries: string[];
};

export type StudyDictionaryStorage = {
  version: 2;
  revision: number;
  entries: WorkspaceDictionaryEntry[];
};

function isDictionaryEntry(value: unknown): value is WorkspaceDictionaryEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as WorkspaceDictionaryEntry;
  return (
    typeof entry.term === "string" &&
    entry.term.trim().length > 0 &&
    typeof entry.heard === "string" &&
    entry.heard.trim().length > 0 &&
    typeof entry.enabled === "boolean"
  );
}

export function dictionaryEntryKey(entry: WorkspaceDictionaryEntry): string {
  return `${entry.term.trim().toLocaleLowerCase("en-US")}\u0000${entry.heard.trim().toLocaleLowerCase("en-US")}`;
}

export function normalizeDictionaryEntries(
  entries: WorkspaceDictionaryEntry[],
): WorkspaceDictionaryEntry[] {
  const unique = new Map<string, WorkspaceDictionaryEntry>();
  for (const entry of entries) {
    if (!isDictionaryEntry(entry)) continue;
    const normalized = {
      term: entry.term.trim(),
      heard: entry.heard.trim(),
      enabled: entry.enabled,
    };
    unique.set(dictionaryEntryKey(normalized), normalized);
  }
  return [...unique.values()];
}

export function resolveStudyDictionary(
  workspaceEntries: WorkspaceDictionaryEntry[],
  storage?: LegacyStudyDictionaryStorage | StudyDictionaryStorage | null,
): WorkspaceDictionaryEntry[] {
  if (!storage) return [];
  if (storage.version === 2) {
    return normalizeDictionaryEntries(storage.entries);
  }
  const removed = new Set(storage.removedWorkspaceEntries);
  return normalizeDictionaryEntries([
    ...workspaceEntries.filter(
      (entry) => !removed.has(dictionaryEntryKey(entry)),
    ),
    ...storage.entries,
  ]);
}

export const WORKSPACE_DICTIONARY: WorkspaceDictionaryEntry[] = [
  { term: "Plaid", heard: "played", enabled: true },
  { term: "Stripe", heard: "strip", enabled: true },
  { term: "Clearwater", heard: "clear water", enabled: true },
  { term: "Transcript", heard: "trans script", enabled: true },
];
