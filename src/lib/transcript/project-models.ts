import type { WorkspaceDictionaryEntry } from "./workspace-dictionary";
import type {
  CleaningSession,
  PiiCategoryId,
  ShieldSpeaker,
  ShieldTurn,
} from "./types";

export const SHIELD_PROJECT_SCHEMA_VERSION = 1;
export const UNSORTED_PROJECT_ID = "unsorted";

export type TranscriptLocation =
  { kind: "home" } | { kind: "study"; studyId: string; studyTitle: string };

export function isHomeProject(
  project: string | Pick<ShieldProject, "id"> | null | undefined,
): boolean {
  return (
    (typeof project === "string" ? project : project?.id) ===
    UNSORTED_PROJECT_ID
  );
}

export function transcriptLocationForProject(
  project: Pick<ShieldProject, "id" | "title">,
): TranscriptLocation {
  return isHomeProject(project)
    ? { kind: "home" }
    : { kind: "study", studyId: project.id, studyTitle: project.title };
}

export function projectIdForTranscriptLocation(
  location: TranscriptLocation,
): string {
  return location.kind === "home" ? UNSORTED_PROJECT_ID : location.studyId;
}

export function transcriptLocationLabel(location: TranscriptLocation): string {
  return location.kind === "home" ? "Home" : location.studyTitle;
}

export function transcriptMoveVersionLabel(
  source: TranscriptLocation,
  destination: TranscriptLocation,
): string {
  const quotedLabel = (location: TranscriptLocation) =>
    location.kind === "home" ? "Home" : `“${location.studyTitle}”`;
  return `Moved from ${quotedLabel(source)} to ${quotedLabel(destination)}`;
}

export type DefinitionScope = "workspace" | "project" | "transcript";
export type DefinitionKind =
  | "preserve_hedges"
  | "preserve_frequency"
  | "preserve_figures"
  | "preserve_terms"
  | "review_dictionary"
  | "redact_pii"
  | "speaker_attribution"
  | "freeform";
export type DefinitionVerificationMode = "text" | "human" | "media";
export type DefinitionSeverity = "advisory" | "critical";
export type DefinitionSource = "manual" | "context" | "system";

const LEGACY_PRESERVE_TERMS_TITLE = "Approved terms are unchanged";
const LEGACY_PRESERVE_TERMS_DESCRIPTION =
  "Domain terms from the project glossary keep their intended spelling and meaning; close substitutes do not replace them.";
export const PRESERVE_TERMS_TITLE = "Dictionary terms stay correct";
export const PRESERVE_TERMS_DESCRIPTION =
  "Explicit enabled canonical terms from the study dictionary keep their approved spelling when they appear in the transcript.";

export interface Definition {
  id: string;
  version: number;
  title: string;
  description: string;
  scope: DefinitionScope;
  scopeId: string | null;
  kind: DefinitionKind;
  verificationMode: DefinitionVerificationMode;
  severity: DefinitionSeverity;
  source: DefinitionSource;
  examples: string[];
  rationale?: string;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
}

export function verificationModeForDefinitionKind(
  kind: DefinitionKind,
): DefinitionVerificationMode {
  if (kind === "freeform" || kind === "review_dictionary") return "human";
  if (kind === "speaker_attribution") return "media";
  return "text";
}

export function verificationModeLabel(
  mode: DefinitionVerificationMode,
): string {
  if (mode === "text") return "Automatic text check";
  if (mode === "media") return "Media-assisted review";
  return "Manual review";
}

export function definitionDisplaySemantics(definition: Definition): Definition {
  const normalizedMode = verificationModeForDefinitionKind(definition.kind);
  const isLegacyTermsTemplate =
    definition.kind === "preserve_terms" &&
    definition.title === LEGACY_PRESERVE_TERMS_TITLE &&
    definition.description === LEGACY_PRESERVE_TERMS_DESCRIPTION;

  if (
    !isLegacyTermsTemplate &&
    definition.verificationMode === normalizedMode
  ) {
    return definition;
  }

  return {
    ...definition,
    title: isLegacyTermsTemplate ? PRESERVE_TERMS_TITLE : definition.title,
    description: isLegacyTermsTemplate
      ? PRESERVE_TERMS_DESCRIPTION
      : definition.description,
    verificationMode: normalizedMode,
  };
}

export function definitionApplicability(
  definition: Pick<Definition, "scope" | "rationale">,
): string {
  const rationale = definition.rationale?.trim();
  if (rationale) return rationale;
  if (definition.scope === "workspace") {
    return "Applies to transcripts on Home.";
  }
  if (definition.scope === "project") {
    return "Applies to transcripts in this study.";
  }
  return "Applies only to this transcript.";
}

export function isLegacyPrivacyDefinition(
  definition: Pick<Definition, "kind">,
): boolean {
  return definition.kind === "redact_pii";
}

export interface AppliedDefinitionVersion {
  definitionId: string;
  version: number;
}

export type ContextDocumentKind =
  "research_brief" | "discussion_guide" | "glossary" | "other";

export type ContextExtractionStatus = "complete" | "failed";

export interface ContextDocument {
  id: string;
  projectId: string;
  fileName: string;
  title: string;
  kind: ContextDocumentKind;
  mimeType: string;
  extractedText: string;
  contentHash: string;
  extractionStatus: ContextExtractionStatus;
  included: boolean;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
}

export interface StudySourceSnapshot {
  id: string;
  title: string;
  kind: ContextDocumentKind;
  contentHash: string;
  extractedText?: string;
}

export interface StudyDictionarySnapshot {
  version: number;
  contentHash: string;
  entries?: WorkspaceDictionaryEntry[];
}

export interface LegacyStudySetupSnapshot {
  version: 2;
  sources: StudySourceSnapshot[];
  dictionary: StudyDictionarySnapshot;
  appliedRuleVersions: AppliedDefinitionVersion[];
  rules?: Definition[];
}

export interface TranscriptSetupSnapshot {
  version: 3;
  location: TranscriptLocation;
  sources: StudySourceSnapshot[];
  dictionary: StudyDictionarySnapshot;
  appliedRuleVersions: AppliedDefinitionVersion[];
  rules?: Definition[];
}

export type StudySetupSnapshot =
  LegacyStudySetupSnapshot | TranscriptSetupSnapshot;

export function definitionsFromStudySnapshot(
  snapshot?: StudySetupSnapshot,
): Definition[] {
  return snapshot?.rules ? structuredClone(snapshot.rules) : [];
}

export function contextDocumentsFromStudySnapshot(
  snapshot: StudySetupSnapshot | undefined,
  projectId: string,
): ContextDocument[] {
  if (!snapshot) return [];
  return snapshot.sources.map((source) => ({
    id: source.id,
    projectId,
    fileName: source.title,
    title: source.title,
    kind: source.kind,
    mimeType: "text/plain",
    extractedText: source.extractedText ?? "",
    contentHash: source.contentHash,
    extractionStatus:
      source.extractedText === undefined ? "failed" : "complete",
    included: true,
    createdAt: "",
    updatedAt: "",
  }));
}

export function resolveLegacyStudySetupContext(
  definitions: Definition[],
  documents: ContextDocument[],
  reference: {
    appliedDefinitions?: AppliedDefinitionVersion[];
    contextDocumentIds?: string[];
  },
): {
  appliedDefinitions: Definition[];
  appliedContextDocuments: ContextDocument[];
} {
  const documentsById = new Map(
    documents.map((document) => [document.id, document]),
  );
  return {
    appliedDefinitions: resolveAppliedDefinitionSnapshot(
      definitions,
      reference.appliedDefinitions ?? [],
    ),
    appliedContextDocuments: (reference.contextDocumentIds ?? []).flatMap(
      (id) => {
        const document = documentsById.get(id);
        return document ? [document] : [];
      },
    ),
  };
}

export function withStudyDictionarySnapshot(
  snapshot: StudySetupSnapshot,
  dictionary: StudyDictionarySnapshot,
): StudySetupSnapshot {
  return {
    ...structuredClone(snapshot),
    dictionary: structuredClone(dictionary),
  };
}

export interface CleaningState {
  fillers: Record<string, boolean>;
  meanings: Record<string, boolean>;
  pii: Record<string, boolean>;
  piiCategoryProtection?: Partial<Record<PiiCategoryId, boolean>>;
  terms: Record<string, boolean>;
  dictionary: WorkspaceDictionaryEntry[];
}

export interface ShieldProject {
  schemaVersion: typeof SHIELD_PROJECT_SCHEMA_VERSION;
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  activeTranscriptId?: string;
}

export type ProjectTranscriptStatus =
  "draft" | "reviewed" | "reconciled" | "finalized";

export interface ProjectTranscript {
  schemaVersion: typeof SHIELD_PROJECT_SCHEMA_VERSION;
  id: string;
  projectId: string;
  title: string;
  fileName: string;
  fileKind: CleaningSession["fileKind"];
  originalTurns: ShieldTurn[];
  turns: ShieldTurn[];
  speakers: Record<string, ShieldSpeaker>;
  duration: number;
  mediaKey?: string;
  mediaMimeType?: string;
  origin?: TranscriptOrigin;
  cleaningState?: CleaningState;
  appliedDefinitions: AppliedDefinitionVersion[];
  contextDocumentIds: string[];
  studySetupSnapshotVersion?: 1 | 2 | 3;
  studySetupSnapshot?: StudySetupSnapshot;
  currentVersion: number;
  status: ProjectTranscriptStatus;
  createdAt: string;
  updatedAt: string;
}

export interface TranscriptVersion {
  id: string;
  transcriptId: string;
  version: number;
  label: string;
  title?: string;
  turns: ShieldTurn[];
  speakers: Record<string, ShieldSpeaker>;
  cleaningState?: CleaningState;
  appliedDefinitions: AppliedDefinitionVersion[];
  contextDocumentIds: string[];
  studySetupSnapshotVersion?: 1 | 2 | 3;
  studySetupSnapshot?: StudySetupSnapshot;
  createdAt: string;
}

export type TranscriptVersionRestoreSnapshot = Pick<
  CleaningSession,
  | "turns"
  | "speakers"
  | "title"
  | "cleaningState"
  | "appliedDefinitions"
  | "contextDocumentIds"
  | "studySetupSnapshotVersion"
  | "studySetupSnapshot"
>;

export function restoreSessionFromVersionSnapshot(
  session: CleaningSession,
  snapshot: TranscriptVersionRestoreSnapshot,
): CleaningSession {
  return {
    ...session,
    turns: structuredClone(snapshot.turns),
    speakers: structuredClone(snapshot.speakers),
    title: snapshot.title,
    cleaningState: snapshot.cleaningState
      ? structuredClone(snapshot.cleaningState)
      : undefined,
    appliedDefinitions: [...(snapshot.appliedDefinitions ?? [])],
    contextDocumentIds: [...(snapshot.contextDocumentIds ?? [])],
    studySetupSnapshotVersion: snapshot.studySetupSnapshotVersion,
    studySetupSnapshot: snapshot.studySetupSnapshot
      ? structuredClone(snapshot.studySetupSnapshot)
      : undefined,
  };
}

export type TranscriptOrigin = {
  source: "device" | "zoom";
  importedAt: string;
  zoomMeetingUuid?: string;
  zoomTranscriptFileId?: string;
};

export type AuditActorType = "user" | "rule" | "system";

export interface AuditActor {
  type: AuditActorType;
  id?: string;
  name?: string;
}

export type KnownAuditAction =
  | "project.created"
  | "project.updated"
  | "study.deleted"
  | "transcript.imported"
  | "transcript.updated"
  | "transcript.moved"
  | "transcript.finalized"
  | "segment.toggled"
  | "speaker.updated"
  | "dictionary.added"
  | "dictionary.updated"
  | "dictionary.removed"
  | "dictionary.toggled"
  | "source.added"
  | "source.updated"
  | "source.removed"
  | "source.toggled"
  | "definition.created"
  | "definition.updated"
  | "definition.deleted"
  | "static.suggested"
  | "export.downloaded"
  | "export.copied"
  | "audit.receipt.downloaded"
  | "setup.migrated"
  | "version.created";

export type AuditAction = string;

export interface AuditEvent {
  id: string;
  projectId: string;
  transcriptId?: string;
  action: AuditAction;
  actor: AuditActor;
  target?: {
    turnId?: string;
    segmentId?: string;
    segmentType?: string;
    speakerId?: string;
    definitionId?: string;
    dictionaryEntryKey?: string;
    sourceId?: string;
  };
  before?: unknown;
  after?: unknown;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export function createUnsortedProject(
  now = new Date().toISOString(),
): ShieldProject {
  return {
    schemaVersion: SHIELD_PROJECT_SCHEMA_VERSION,
    id: UNSORTED_PROJECT_ID,
    title: "Home",
    createdAt: now,
    updatedAt: now,
  };
}

export function resolveActiveStudyId(
  projects: Pick<ShieldProject, "id">[],
  storedStudyId?: string | null,
): string {
  if (
    storedStudyId &&
    projects.some((project) => project.id === storedStudyId)
  ) {
    return storedStudyId;
  }
  if (projects.some((project) => project.id === UNSORTED_PROJECT_ID)) {
    return UNSORTED_PROJECT_ID;
  }
  return projects[0]?.id ?? UNSORTED_PROJECT_ID;
}

export function resolveDefinitionInheritance(
  definitions: Definition[],
  projectId: string,
  transcriptId: string,
): Definition[] {
  const latestById = new Map<string, Definition>();
  for (const definition of definitions) {
    const current = latestById.get(definition.id);
    if (!current || definition.version > current.version) {
      latestById.set(definition.id, definition);
    }
  }

  const applicable: Definition[] = [];
  for (const definition of latestById.values()) {
    if (definition.archivedAt || isLegacyPrivacyDefinition(definition))
      continue;
    const applies =
      (definition.scope === "workspace" && isHomeProject(projectId)) ||
      (definition.scope === "project" &&
        !isHomeProject(projectId) &&
        definition.scopeId === projectId) ||
      (definition.scope === "transcript" &&
        definition.scopeId === transcriptId);
    if (!applies) continue;
    applicable.push(definition);
  }
  return applicable.sort((a, b) => a.title.localeCompare(b.title));
}

export function resolveAppliedDefinitionSnapshot(
  definitions: Definition[],
  appliedDefinitions: AppliedDefinitionVersion[],
): Definition[] {
  const byVersion = new Map(
    definitions.map((definition) => [
      `${definition.id}:${definition.version}`,
      definition,
    ]),
  );
  return appliedDefinitions.flatMap((applied) => {
    const definition = byVersion.get(
      `${applied.definitionId}:${applied.version}`,
    );
    return definition && !isLegacyPrivacyDefinition(definition)
      ? [definition]
      : [];
  });
}

export function appliedDefinitionVersions(
  definitions: Definition[],
): AppliedDefinitionVersion[] {
  return definitions
    .filter((definition) => !isLegacyPrivacyDefinition(definition))
    .map((definition) => ({
      definitionId: definition.id,
      version: definition.version,
    }));
}

export function reconcileSessionWithStoredLocation(
  session: CleaningSession,
  stored?: Pick<
    ProjectTranscript,
    | "projectId"
    | "appliedDefinitions"
    | "contextDocumentIds"
    | "studySetupSnapshotVersion"
    | "studySetupSnapshot"
  > | null,
): CleaningSession {
  const sessionProjectId = session.projectId ?? UNSORTED_PROJECT_ID;
  if (!stored || stored.projectId === sessionProjectId) return session;
  return {
    ...session,
    projectId: stored.projectId,
    appliedDefinitions: [...(stored.appliedDefinitions ?? [])],
    contextDocumentIds: [...(stored.contextDocumentIds ?? [])],
    studySetupSnapshotVersion: stored.studySetupSnapshotVersion,
    studySetupSnapshot: stored.studySetupSnapshot
      ? structuredClone(stored.studySetupSnapshot)
      : undefined,
  };
}

export function projectTranscriptFromSession(
  session: CleaningSession,
  now = new Date().toISOString(),
): ProjectTranscript {
  return {
    schemaVersion: SHIELD_PROJECT_SCHEMA_VERSION,
    id: session.id,
    projectId: session.projectId ?? UNSORTED_PROJECT_ID,
    title: session.title,
    fileName: session.fileName,
    fileKind: session.fileKind,
    originalTurns: session.originalTurns ?? structuredClone(session.turns),
    turns: structuredClone(session.turns),
    speakers: structuredClone(session.speakers),
    duration: session.duration,
    mediaKey: session.mediaKey,
    mediaMimeType: session.mediaMimeType,
    origin: session.origin ? structuredClone(session.origin) : undefined,
    cleaningState: session.cleaningState
      ? structuredClone(session.cleaningState)
      : undefined,
    appliedDefinitions: session.appliedDefinitions ?? [],
    contextDocumentIds: session.contextDocumentIds ?? [],
    studySetupSnapshotVersion: session.studySetupSnapshotVersion,
    studySetupSnapshot: session.studySetupSnapshot
      ? structuredClone(session.studySetupSnapshot)
      : undefined,
    currentVersion: session.currentVersion ?? 1,
    status: session.status ?? "draft",
    createdAt: session.createdAt ?? now,
    updatedAt: now,
  };
}

export function cleaningSessionFromProjectTranscript(
  transcript: ProjectTranscript,
): CleaningSession {
  return {
    id: transcript.id,
    projectId: transcript.projectId,
    title: transcript.title,
    fileName: transcript.fileName,
    fileKind: transcript.fileKind,
    originalTurns: structuredClone(transcript.originalTurns),
    turns: structuredClone(transcript.turns),
    speakers: structuredClone(transcript.speakers),
    duration: transcript.duration,
    mediaKey: transcript.mediaKey,
    mediaMimeType: transcript.mediaMimeType,
    origin: transcript.origin ? structuredClone(transcript.origin) : undefined,
    cleaningState: transcript.cleaningState
      ? structuredClone(transcript.cleaningState)
      : undefined,
    appliedDefinitions: [...(transcript.appliedDefinitions ?? [])],
    contextDocumentIds: [...(transcript.contextDocumentIds ?? [])],
    studySetupSnapshotVersion: transcript.studySetupSnapshotVersion,
    studySetupSnapshot: transcript.studySetupSnapshot
      ? structuredClone(transcript.studySetupSnapshot)
      : undefined,
    currentVersion: transcript.currentVersion,
    status: transcript.status,
    createdAt: transcript.createdAt,
  };
}

declare module "./types" {
  interface CleaningSession {
    origin?: TranscriptOrigin;
  }
}
