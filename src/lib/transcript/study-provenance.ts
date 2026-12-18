import { studyDictionaryVersion } from "./dictionary-store.ts";
import type {
  ContextDocument,
  Definition,
  StudyDictionarySnapshot,
  StudySetupSnapshot,
} from "./project-models.ts";
import {
  appliedDefinitionVersions,
  isHomeProject,
  type TranscriptLocation,
} from "./project-models.ts";
import { sha256Hex } from "./transcript-clipboard.ts";
import {
  dictionaryEntryKey,
  normalizeDictionaryEntries,
  type WorkspaceDictionaryEntry,
} from "./workspace-dictionary.ts";

export async function contentSha256(value: string): Promise<string> {
  const hash = await sha256Hex(value);
  if (!hash) throw new Error("SHA-256 is not available in this browser.");
  return hash;
}

export function canonicalDictionaryJson(
  entries: WorkspaceDictionaryEntry[],
): string {
  return JSON.stringify(
    normalizeDictionaryEntries(entries).sort((a, b) =>
      dictionaryEntryKey(a).localeCompare(dictionaryEntryKey(b)),
    ),
  );
}

export async function dictionaryProvenance(
  accountId: string,
  projectId: string,
  entries: WorkspaceDictionaryEntry[],
): Promise<StudyDictionarySnapshot> {
  return {
    version: studyDictionaryVersion(accountId, projectId),
    contentHash: await contentSha256(canonicalDictionaryJson(entries)),
    entries: structuredClone(normalizeDictionaryEntries(entries)),
  };
}

export async function buildStudySetupSnapshot(
  accountId: string,
  projectId: string,
  sources: ContextDocument[],
  dictionary: WorkspaceDictionaryEntry[],
  rules: Definition[],
  projectTitle?: string,
): Promise<StudySetupSnapshot> {
  const appliedRuleVersions = appliedDefinitionVersions(rules);
  const location: TranscriptLocation = isHomeProject(projectId)
    ? { kind: "home" }
    : {
        kind: "study",
        studyId: projectId,
        studyTitle: projectTitle?.trim() || "Untitled Study",
      };
  return {
    version: 3,
    location,
    sources: (isHomeProject(projectId) ? [] : sources)
      .filter((source) => source.included)
      .map(({ id, title, kind, contentHash, extractedText }) => ({
        id,
        title,
        kind,
        contentHash,
        extractedText,
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    dictionary: await dictionaryProvenance(accountId, projectId, dictionary),
    appliedRuleVersions: [...appliedRuleVersions].sort(
      (a, b) =>
        a.definitionId.localeCompare(b.definitionId) || a.version - b.version,
    ),
    rules: structuredClone(rules).sort(
      (a, b) => a.id.localeCompare(b.id) || a.version - b.version,
    ),
  };
}

export function studySetupHasChanges(
  snapshot: StudySetupSnapshot | undefined,
  sources: ContextDocument[],
  dictionary: WorkspaceDictionaryEntry[],
  rules: Definition[],
): boolean {
  if (!snapshot?.dictionary.entries) return true;

  const currentSources =
    snapshot.version === 3 && snapshot.location.kind === "home"
      ? []
      : sources
          .filter((source) => source.included)
          .map(({ id, title, kind, contentHash }) => ({
            id,
            title,
            kind,
            contentHash,
          }))
          .sort((a, b) => a.id.localeCompare(b.id));
  const pinnedSources = snapshot.sources
    .map(({ id, title, kind, contentHash }) => ({
      id,
      title,
      kind,
      contentHash,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const currentRules = appliedDefinitionVersions(rules).sort(
    (a, b) =>
      a.definitionId.localeCompare(b.definitionId) || a.version - b.version,
  );
  const pinnedRules = [...snapshot.appliedRuleVersions].sort(
    (a, b) =>
      a.definitionId.localeCompare(b.definitionId) || a.version - b.version,
  );

  return (
    JSON.stringify(currentSources) !== JSON.stringify(pinnedSources) ||
    canonicalDictionaryJson(dictionary) !==
      canonicalDictionaryJson(snapshot.dictionary.entries) ||
    JSON.stringify(currentRules) !== JSON.stringify(pinnedRules)
  );
}
