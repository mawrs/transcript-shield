import {
  SHIELD_PROJECT_SCHEMA_VERSION,
  UNSORTED_PROJECT_ID,
  cleaningSessionFromProjectTranscript,
  createUnsortedProject,
  isHomeProject,
  projectIdForTranscriptLocation,
  projectTranscriptFromSession,
  reconcileSessionWithStoredLocation,
  resolveDefinitionInheritance,
  transcriptLocationForProject,
  transcriptLocationLabel,
  transcriptMoveVersionLabel,
  type AuditActor,
  type AuditEvent,
  type ContextDocument,
  type Definition,
  type ProjectTranscript,
  type ShieldProject,
  type TranscriptLocation,
  type TranscriptVersion,
} from "./project-models";
import type { CleaningSession } from "./types";
import { accountScopedStorageName } from "./browser-storage-scope";
import { buildStudySetupSnapshot, contentSha256 } from "./study-provenance";
import {
  clearStudyDictionary,
  deleteStudyDictionary,
  loadDictionaryForProject,
} from "./dictionary-store";
import {
  redactionToggleMaps,
  redetectTurnsWithDictionary,
  redetectionToggleMaps,
} from "./build-segmented-turns";
import { deleteMediaFiles, mediaStorageKey } from "./media-store";

const DB_NAME_PREFIX = "shield-projects";
const DB_VERSION = 5;
const STUDY_CLEANUP_KEY = "shield:pending-study-cleanup";

const STORES = {
  projects: "projects",
  transcripts: "transcripts",
  definitions: "definitions",
  contexts: "contexts",
  versions: "versions",
  audits: "audits",
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];
const unsortedProjectPromises = new Map<string, Promise<ShieldProject>>();

export type StudyCleanupPlan = {
  studyId: string;
  mediaKeys: string[];
};

function studyCleanupStorageKey(accountId: string, studyId: string): string {
  return accountScopedStorageName(`${STUDY_CLEANUP_KEY}:${studyId}`, accountId);
}

function saveStudyCleanupPlan(accountId: string, plan: StudyCleanupPlan): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      studyCleanupStorageKey(accountId, plan.studyId),
      JSON.stringify(plan),
    );
  } catch {}
}

function loadStudyCleanupPlan(
  accountId: string,
  studyId: string,
): StudyCleanupPlan | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(
      studyCleanupStorageKey(accountId, studyId),
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StudyCleanupPlan>;
    return parsed.studyId === studyId && Array.isArray(parsed.mediaKeys)
      ? {
          studyId,
          mediaKeys: parsed.mediaKeys.filter(
            (key): key is string => typeof key === "string",
          ),
        }
      : null;
  } catch {
    return null;
  }
}

function clearStudyCleanupPlan(accountId: string, studyId: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(studyCleanupStorageKey(accountId, studyId));
  } catch {}
}

export function projectDatabaseName(accountId: string): string {
  return accountScopedStorageName(DB_NAME_PREFIX, accountId);
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
  });
}

function createStore(
  db: IDBDatabase,
  name: StoreName,
  indexes: Array<{ name: string; keyPath: string }> = [],
  keyPath = "id",
) {
  if (db.objectStoreNames.contains(name)) return;
  const store = db.createObjectStore(name, { keyPath });
  for (const index of indexes) {
    store.createIndex(index.name, index.keyPath, { unique: false });
  }
}

export function openProjectDb(accountId: string): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is not available"));
  }
  const databaseName = projectDatabaseName(accountId);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = () => {
      const db = request.result;
      const activeStoreNames = new Set<string>(Object.values(STORES));
      for (const storeName of Array.from(db.objectStoreNames)) {
        if (!activeStoreNames.has(storeName)) db.deleteObjectStore(storeName);
      }
      createStore(db, STORES.projects);
      createStore(db, STORES.transcripts, [
        { name: "projectId", keyPath: "projectId" },
        { name: "updatedAt", keyPath: "updatedAt" },
      ]);
      createStore(
        db,
        STORES.definitions,
        [
          { name: "scope", keyPath: "scope" },
          { name: "scopeId", keyPath: "scopeId" },
        ],
        "key",
      );
      createStore(db, STORES.contexts, [
        { name: "projectId", keyPath: "projectId" },
      ]);
      createStore(db, STORES.versions, [
        { name: "transcriptId", keyPath: "transcriptId" },
      ]);
      createStore(db, STORES.audits, [
        { name: "projectId", keyPath: "projectId" },
        { name: "transcriptId", keyPath: "transcriptId" },
        { name: "createdAt", keyPath: "createdAt" },
      ]);
    };
  });
}

async function putValue<T>(
  accountId: string,
  storeName: StoreName,
  value: T,
): Promise<void> {
  const db = await openProjectDb(accountId);
  try {
    const transaction = db.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).put(value);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

async function getValue<T>(
  accountId: string,
  storeName: StoreName,
  id: string,
): Promise<T | null> {
  const db = await openProjectDb(accountId);
  try {
    const transaction = db.transaction(storeName, "readonly");
    const result = await requestResult(
      transaction.objectStore(storeName).get(id),
    );
    await transactionDone(transaction);
    return (result as T | undefined) ?? null;
  } finally {
    db.close();
  }
}

async function getAllValues<T>(
  accountId: string,
  storeName: StoreName,
): Promise<T[]> {
  const db = await openProjectDb(accountId);
  try {
    const transaction = db.transaction(storeName, "readonly");
    const result = await requestResult(
      transaction.objectStore(storeName).getAll(),
    );
    await transactionDone(transaction);
    return result as T[];
  } finally {
    db.close();
  }
}

async function getAllByIndex<T>(
  accountId: string,
  storeName: StoreName,
  indexName: string,
  key: IDBValidKey,
): Promise<T[]> {
  const db = await openProjectDb(accountId);
  try {
    const transaction = db.transaction(storeName, "readonly");
    const result = await requestResult(
      transaction.objectStore(storeName).index(indexName).getAll(key),
    );
    await transactionDone(transaction);
    return result as T[];
  } finally {
    db.close();
  }
}

function deleteIndexMatches(index: IDBIndex, key: IDBValidKey): void {
  const request = index.openCursor(key);
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    cursor.delete();
    cursor.continue();
  };
}

export function ensureUnsortedProject(
  accountId: string,
): Promise<ShieldProject> {
  const existingPromise = unsortedProjectPromises.get(accountId);
  if (existingPromise) return existingPromise;
  const promise = createUnsortedProjectIfNeeded(accountId).finally(() => {
    unsortedProjectPromises.delete(accountId);
  });
  unsortedProjectPromises.set(accountId, promise);
  return promise;
}

async function createUnsortedProjectIfNeeded(
  accountId: string,
): Promise<ShieldProject> {
  const existing = await getProject(accountId, UNSORTED_PROJECT_ID);
  if (existing) {
    if (existing.title === "Home") return existing;
    const home = {
      ...existing,
      title: "Home",
      updatedAt: new Date().toISOString(),
    };
    await saveProject(accountId, home);
    return home;
  }
  const project = createUnsortedProject();
  await saveProject(accountId, project);
  await appendAuditEvent(accountId, {
    id: crypto.randomUUID(),
    projectId: project.id,
    action: "project.created",
    actor: { type: "system", name: "Transcript Shield" },
    after: { title: project.title },
    createdAt: project.createdAt,
  });
  return project;
}

export async function saveProject(
  accountId: string,
  project: ShieldProject,
): Promise<void> {
  await putValue(accountId, STORES.projects, {
    ...project,
    schemaVersion: SHIELD_PROJECT_SCHEMA_VERSION,
  });
}

export function getProject(
  accountId: string,
  id: string,
): Promise<ShieldProject | null> {
  return getValue(accountId, STORES.projects, id);
}

export async function listProjects(
  accountId: string,
): Promise<ShieldProject[]> {
  const projects = await getAllValues<ShieldProject>(
    accountId,
    STORES.projects,
  );
  return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function listStudies(accountId: string): Promise<ShieldProject[]> {
  return (await listProjects(accountId)).filter(
    (project) => !isHomeProject(project),
  );
}

export async function createProject(
  accountId: string,
  title: string,
): Promise<ShieldProject> {
  const now = new Date().toISOString();
  const project: ShieldProject = {
    schemaVersion: SHIELD_PROJECT_SCHEMA_VERSION,
    id: crypto.randomUUID(),
    title: title.trim(),
    createdAt: now,
    updatedAt: now,
  };
  await saveProject(accountId, project);
  clearStudyDictionary(accountId, project.id);
  await appendAuditEvent(accountId, {
    id: crypto.randomUUID(),
    projectId: project.id,
    action: "project.created",
    actor: { type: "user" },
    after: { title: project.title },
    createdAt: now,
  });
  return project;
}

export async function renameProject(
  accountId: string,
  projectId: string,
  title: string,
): Promise<ShieldProject> {
  if (isHomeProject(projectId)) {
    throw new Error("Home cannot be renamed.");
  }
  const project = await getProject(accountId, projectId);
  if (!project) throw new Error(`Unknown Shield project: ${projectId}`);
  const updated = {
    ...project,
    title: title.trim(),
    updatedAt: new Date().toISOString(),
  };
  await saveProject(accountId, updated);
  await appendAuditEvent(accountId, {
    id: crypto.randomUUID(),
    projectId,
    action: "project.updated",
    actor: { type: "user" },
    before: { title: project.title },
    after: { title: updated.title },
    createdAt: updated.updatedAt,
  });
  return updated;
}

export type ResolvedTranscriptSetup = {
  location: TranscriptLocation;
  projectId: string;
  projectTitle: string;
  definitions: Definition[];
  sources: ContextDocument[];
  dictionary: ReturnType<typeof loadDictionaryForProject>;
  snapshot: Awaited<ReturnType<typeof buildStudySetupSnapshot>>;
};

export async function resolveSetupForLocation(
  accountId: string,
  location: TranscriptLocation,
  transcriptId: string,
): Promise<ResolvedTranscriptSetup> {
  const projectId = projectIdForTranscriptLocation(location);
  if (isHomeProject(projectId)) await ensureUnsortedProject(accountId);
  const project = await getProject(accountId, projectId);
  if (!project) throw new Error(`Unknown Shield project: ${projectId}`);
  const resolvedLocation = transcriptLocationForProject(project);
  const [storedDefinitions, storedSources] = await Promise.all([
    listDefinitions(accountId),
    isHomeProject(project)
      ? Promise.resolve([])
      : listContextDocuments(accountId, projectId),
  ]);
  const definitions = resolveDefinitionInheritance(
    storedDefinitions,
    projectId,
    transcriptId,
  );
  const sources = isHomeProject(project)
    ? []
    : storedSources.filter((source) => source.included);
  const dictionary = loadDictionaryForProject(accountId, projectId);
  const snapshot = await buildStudySetupSnapshot(
    accountId,
    projectId,
    sources,
    dictionary,
    definitions,
    project.title,
  );
  return {
    location: resolvedLocation,
    projectId,
    projectTitle: project.title,
    definitions,
    sources,
    dictionary,
    snapshot,
  };
}

export async function saveProjectTranscript(
  accountId: string,
  transcript: ProjectTranscript,
): Promise<void> {
  await ensureUnsortedProject(accountId);
  await putValue(accountId, STORES.transcripts, {
    ...transcript,
    schemaVersion: SHIELD_PROJECT_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Save the editor's working state and make it the device's active transcript.
 * This intentionally does not create a version or audit event: those are
 * explicit editor actions handled by the versioning workflow.
 */
export async function saveActiveCleaningSession(
  accountId: string,
  session: CleaningSession,
): Promise<ProjectTranscript> {
  const db = await openProjectDb(accountId);
  try {
    const transaction = db.transaction(
      [STORES.projects, STORES.transcripts],
      "readwrite",
    );
    const projectStore = transaction.objectStore(STORES.projects);
    const transcriptStore = transaction.objectStore(STORES.transcripts);
    const now = new Date().toISOString();
    const previous = (await requestResult(transcriptStore.get(session.id))) as
      ProjectTranscript | undefined;
    const nextSession = reconcileSessionWithStoredLocation(session, previous);
    const projectId = nextSession.projectId ?? UNSORTED_PROJECT_ID;
    const project = (await requestResult(projectStore.get(projectId))) as
      ShieldProject | undefined;
    let activeProject = project;

    if (!activeProject) {
      if (projectId !== UNSORTED_PROJECT_ID) {
        throw new Error(`Unknown Shield project: ${projectId}`);
      }
      activeProject = createUnsortedProject(now);
    }
    if (previous && previous.projectId !== projectId) {
      const previousProject = (await requestResult(
        projectStore.get(previous.projectId),
      )) as ShieldProject | undefined;
      if (previousProject?.activeTranscriptId === session.id) {
        const inactiveProject = { ...previousProject };
        delete inactiveProject.activeTranscriptId;
        projectStore.put({ ...inactiveProject, updatedAt: now });
      }
    }
    projectStore.put({
      ...activeProject,
      activeTranscriptId: session.id,
      updatedAt: now,
    });

    const transcript = projectTranscriptFromSession(nextSession, now);
    if (previous) transcript.createdAt = previous.createdAt;
    transcriptStore.put(transcript);
    await transactionDone(transaction);
    return transcript;
  } finally {
    db.close();
  }
}

export async function loadActiveCleaningSession(
  accountId: string,
  projectId?: string,
): Promise<CleaningSession | null> {
  if (projectId) {
    const project = await getProject(accountId, projectId);
    if (!project?.activeTranscriptId) return null;
    const transcript = await getProjectTranscript(
      accountId,
      project.activeTranscriptId,
    );
    return transcript ? cleaningSessionFromProjectTranscript(transcript) : null;
  }
  const projects = await listProjects(accountId);
  for (const project of projects) {
    if (!project.activeTranscriptId) continue;
    const transcript = await getProjectTranscript(
      accountId,
      project.activeTranscriptId,
    );
    if (transcript) return cleaningSessionFromProjectTranscript(transcript);
  }
  return null;
}

export async function clearActiveCleaningSession(
  accountId: string,
  transcriptId?: string,
): Promise<void> {
  const db = await openProjectDb(accountId);
  try {
    const transaction = db.transaction(STORES.projects, "readwrite");
    const store = transaction.objectStore(STORES.projects);
    const projects = (await requestResult(store.getAll())) as ShieldProject[];
    for (const project of projects) {
      if (
        project.activeTranscriptId &&
        (!transcriptId || project.activeTranscriptId === transcriptId)
      ) {
        store.put({ ...project, activeTranscriptId: undefined });
      }
    }
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

export function getProjectTranscript(
  accountId: string,
  id: string,
): Promise<ProjectTranscript | null> {
  return getValue(accountId, STORES.transcripts, id);
}

export async function listProjectTranscripts(
  accountId: string,
  projectId: string,
): Promise<ProjectTranscript[]> {
  const transcripts = await getAllByIndex<ProjectTranscript>(
    accountId,
    STORES.transcripts,
    "projectId",
    projectId,
  );
  return transcripts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function listAllProjectTranscripts(
  accountId: string,
): Promise<ProjectTranscript[]> {
  const transcripts = await getAllValues<ProjectTranscript>(
    accountId,
    STORES.transcripts,
  );
  return transcripts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function moveTranscript(
  accountId: string,
  transcriptId: string,
  destination: TranscriptLocation,
  actor: AuditActor = { type: "user" },
): Promise<ProjectTranscript> {
  const destinationProjectId = projectIdForTranscriptLocation(destination);
  const existing = await getProjectTranscript(accountId, transcriptId);
  if (!existing) throw new Error(`Unknown transcript: ${transcriptId}`);
  if (existing.projectId === destinationProjectId) {
    throw new Error("Transcript is already in that location.");
  }

  const setup = await resolveSetupForLocation(
    accountId,
    destination,
    transcriptId,
  );
  const db = await openProjectDb(accountId);
  const transaction = db.transaction(
    [STORES.projects, STORES.transcripts, STORES.versions, STORES.audits],
    "readwrite",
  );

  try {
    const projectStore = transaction.objectStore(STORES.projects);
    const transcriptStore = transaction.objectStore(STORES.transcripts);
    const versionStore = transaction.objectStore(STORES.versions);
    const auditStore = transaction.objectStore(STORES.audits);
    const transcript = (await requestResult(
      transcriptStore.get(transcriptId),
    )) as ProjectTranscript | undefined;
    if (!transcript) throw new Error(`Unknown transcript: ${transcriptId}`);
    if (transcript.projectId === setup.projectId) {
      throw new Error("Transcript is already in that location.");
    }

    const [sourceProject, destinationProject, versions] = await Promise.all([
      requestResult(projectStore.get(transcript.projectId)) as Promise<
        ShieldProject | undefined
      >,
      requestResult(projectStore.get(setup.projectId)) as Promise<
        ShieldProject | undefined
      >,
      requestResult(
        versionStore.index("transcriptId").getAll(transcriptId),
      ) as Promise<TranscriptVersion[]>,
    ]);
    if (!sourceProject) {
      throw new Error(`Unknown Shield project: ${transcript.projectId}`);
    }
    if (!destinationProject) {
      throw new Error(`Unknown Shield project: ${setup.projectId}`);
    }

    const source = transcriptLocationForProject(sourceProject);
    const resolvedDestination =
      transcriptLocationForProject(destinationProject);
    const now = new Date().toISOString();
    const previousState = transcript.cleaningState ?? {
      ...redactionToggleMaps(transcript.turns),
      dictionary: [],
    };
    const turns = redetectTurnsWithDictionary(
      transcript.turns,
      setup.dictionary,
    );
    const toggles = redetectionToggleMaps(
      transcript.turns,
      previousState,
      turns,
    );
    const currentVersion =
      Math.max(
        transcript.currentVersion,
        ...versions.map((version) => version.version),
      ) + 1;
    const updated: ProjectTranscript = {
      ...transcript,
      projectId: setup.projectId,
      turns,
      cleaningState: {
        ...toggles,
        dictionary: structuredClone(setup.dictionary),
      },
      appliedDefinitions: [...setup.snapshot.appliedRuleVersions],
      contextDocumentIds: setup.sources.map(
        (sourceDocument) => sourceDocument.id,
      ),
      studySetupSnapshotVersion: 3,
      studySetupSnapshot: structuredClone(setup.snapshot),
      currentVersion,
      updatedAt: now,
    };
    const label = transcriptMoveVersionLabel(source, resolvedDestination);
    transcriptStore.put(updated);
    versionStore.put({
      id: `${transcriptId}:${currentVersion}`,
      transcriptId,
      version: currentVersion,
      label,
      title: updated.title,
      turns: structuredClone(updated.turns),
      speakers: structuredClone(updated.speakers),
      cleaningState: structuredClone(updated.cleaningState),
      appliedDefinitions: [...updated.appliedDefinitions],
      contextDocumentIds: [...updated.contextDocumentIds],
      studySetupSnapshotVersion: updated.studySetupSnapshotVersion,
      studySetupSnapshot: structuredClone(updated.studySetupSnapshot),
      createdAt: now,
    } satisfies TranscriptVersion);

    projectStore.put({
      ...sourceProject,
      activeTranscriptId:
        sourceProject.activeTranscriptId === transcriptId
          ? undefined
          : sourceProject.activeTranscriptId,
      updatedAt: now,
    });
    projectStore.put({
      ...destinationProject,
      activeTranscriptId: transcriptId,
      updatedAt: now,
    });

    const move = {
      source,
      destination: resolvedDestination,
      sourceLabel: transcriptLocationLabel(source),
      destinationLabel: transcriptLocationLabel(resolvedDestination),
    };
    auditStore.put({
      id: crypto.randomUUID(),
      projectId: setup.projectId,
      transcriptId,
      action: "transcript.moved",
      actor,
      before: { location: source },
      after: { location: resolvedDestination },
      metadata: move,
      createdAt: now,
    } satisfies AuditEvent);
    auditStore.put({
      id: crypto.randomUUID(),
      projectId: setup.projectId,
      transcriptId,
      action: "setup.migrated",
      actor: { type: "system", name: "Transcript Shield" },
      before: transcript.studySetupSnapshot,
      after: setup.snapshot,
      metadata: move,
      createdAt: now,
    } satisfies AuditEvent);
    auditStore.put({
      id: crypto.randomUUID(),
      projectId: setup.projectId,
      transcriptId,
      action: "version.created",
      actor: { type: "system", name: "Transcript Shield" },
      after: { version: currentVersion, label, provenance: setup.snapshot },
      metadata: move,
      createdAt: now,
    } satisfies AuditEvent);

    await transactionDone(transaction);
    return updated;
  } catch (error) {
    try {
      transaction.abort();
    } catch {}
    throw error;
  } finally {
    db.close();
  }
}

export type DeleteStudyResult = {
  studyId: string;
  movedTranscriptIds: string[];
  deletedTranscriptIds: string[];
};

export async function cleanupDeletedStudyStorage(
  accountId: string,
  plan: StudyCleanupPlan,
): Promise<void> {
  deleteStudyDictionary(accountId, plan.studyId);
  await deleteMediaFiles(accountId, plan.mediaKeys);
  clearStudyCleanupPlan(accountId, plan.studyId);
}

export async function deleteStudy(
  accountId: string,
  studyId: string,
  options: {
    moveTranscriptIds?: string[];
    actor?: AuditActor;
  } = {},
): Promise<DeleteStudyResult> {
  if (isHomeProject(studyId)) throw new Error("Home cannot be deleted.");
  const actor = options.actor ?? { type: "user" };
  const project = await getProject(accountId, studyId);
  if (!project) {
    const pendingCleanup = loadStudyCleanupPlan(accountId, studyId);
    if (pendingCleanup) {
      await cleanupDeletedStudyStorage(accountId, pendingCleanup);
    } else {
      deleteStudyDictionary(accountId, studyId);
    }
    return {
      studyId,
      movedTranscriptIds: [],
      deletedTranscriptIds: [],
    };
  }

  const moveTranscriptIds = [...new Set(options.moveTranscriptIds ?? [])];
  const transcriptsToMove: ProjectTranscript[] = [];
  for (const transcriptId of moveTranscriptIds) {
    const transcript = await getProjectTranscript(accountId, transcriptId);
    if (!transcript) throw new Error(`Unknown transcript: ${transcriptId}`);
    if (isHomeProject(transcript.projectId)) continue;
    if (transcript.projectId !== studyId) {
      throw new Error(
        `Transcript ${transcriptId} does not belong to this Study.`,
      );
    }
    transcriptsToMove.push(transcript);
  }
  for (const transcript of transcriptsToMove) {
    await moveTranscript(accountId, transcript.id, { kind: "home" }, actor);
  }

  const remaining = await listProjectTranscripts(accountId, studyId);
  const deletedTranscriptIds = remaining.map((transcript) => transcript.id);
  const cleanupPlan: StudyCleanupPlan = {
    studyId,
    mediaKeys: remaining
      .filter(
        (transcript) =>
          Boolean(transcript.mediaKey) || transcript.fileKind !== "text",
      )
      .map(
        (transcript) => transcript.mediaKey ?? mediaStorageKey(transcript.id),
      ),
  };
  saveStudyCleanupPlan(accountId, cleanupPlan);

  const db = await openProjectDb(accountId);
  const transaction = db.transaction(
    [
      STORES.projects,
      STORES.transcripts,
      STORES.definitions,
      STORES.contexts,
      STORES.versions,
      STORES.audits,
    ],
    "readwrite",
  );
  try {
    const definitionStore = transaction.objectStore(STORES.definitions);
    const contextStore = transaction.objectStore(STORES.contexts);
    const [definitions, contexts] = await Promise.all([
      requestResult(
        definitionStore.index("scopeId").getAll(studyId),
      ) as Promise<Array<Definition & { key: string }>>,
      requestResult(contextStore.index("projectId").getAll(studyId)) as Promise<
        ContextDocument[]
      >,
    ]);
    const transcriptStore = transaction.objectStore(STORES.transcripts);
    const versionStore = transaction.objectStore(STORES.versions);
    const auditStore = transaction.objectStore(STORES.audits);
    for (const transcript of remaining) {
      transcriptStore.delete(transcript.id);
      deleteIndexMatches(versionStore.index("transcriptId"), transcript.id);
      deleteIndexMatches(auditStore.index("transcriptId"), transcript.id);
    }
    for (const definition of definitions)
      definitionStore.delete(definition.key);
    for (const context of contexts) contextStore.delete(context.id);
    const deletedAt = new Date().toISOString();
    auditStore.put({
      id: crypto.randomUUID(),
      projectId: studyId,
      action: "study.deleted",
      actor,
      metadata: {
        studyTitle: project.title,
        movedTranscriptIds: moveTranscriptIds,
        deletedTranscriptIds,
      },
      createdAt: deletedAt,
    } satisfies AuditEvent);
    transaction.objectStore(STORES.projects).delete(studyId);
    await transactionDone(transaction);
  } catch (error) {
    try {
      transaction.abort();
    } catch {}
    throw error;
  } finally {
    db.close();
  }

  await cleanupDeletedStudyStorage(accountId, cleanupPlan);
  return {
    studyId,
    movedTranscriptIds: moveTranscriptIds,
    deletedTranscriptIds,
  };
}

export async function deleteProjectTranscript(
  accountId: string,
  id: string,
): Promise<void> {
  const transcript = await getProjectTranscript(accountId, id);
  const db = await openProjectDb(accountId);
  try {
    const transaction = db.transaction(
      [STORES.transcripts, STORES.versions, STORES.audits],
      "readwrite",
    );
    transaction.objectStore(STORES.transcripts).delete(id);
    deleteIndexMatches(
      transaction.objectStore(STORES.versions).index("transcriptId"),
      id,
    );
    deleteIndexMatches(
      transaction.objectStore(STORES.audits).index("transcriptId"),
      id,
    );
    await transactionDone(transaction);
  } finally {
    db.close();
  }
  if (transcript && (transcript.mediaKey || transcript.fileKind !== "text")) {
    await deleteMediaFiles(accountId, [
      transcript.mediaKey ?? mediaStorageKey(id),
    ]);
  }
}

export async function persistCleaningSession(
  accountId: string,
  session: CleaningSession,
  auditEvents: AuditEvent[] = [],
  options: { versionLabel?: string } = {},
): Promise<ProjectTranscript> {
  const db = await openProjectDb(accountId);
  const transaction = db.transaction(
    [STORES.projects, STORES.transcripts, STORES.versions, STORES.audits],
    "readwrite",
  );
  const projectStore = transaction.objectStore(STORES.projects);
  const transcriptStore = transaction.objectStore(STORES.transcripts);
  const versionStore = transaction.objectStore(STORES.versions);
  const auditStore = transaction.objectStore(STORES.audits);

  try {
    const previous = (await requestResult(transcriptStore.get(session.id))) as
      ProjectTranscript | undefined;
    const nextSession = reconcileSessionWithStoredLocation(session, previous);
    const projectId = nextSession.projectId ?? UNSORTED_PROJECT_ID;
    const project = (await requestResult(projectStore.get(projectId))) as
      ShieldProject | undefined;
    const now = new Date().toISOString();
    if (!project) {
      if (projectId !== UNSORTED_PROJECT_ID) {
        throw new Error(`Unknown Shield project: ${projectId}`);
      }
      const unsorted = createUnsortedProject(now);
      projectStore.put({ ...unsorted, activeTranscriptId: session.id });
      auditStore.put({
        id: crypto.randomUUID(),
        projectId: unsorted.id,
        action: "project.created",
        actor: { type: "system", name: "Transcript Shield" },
        after: { title: unsorted.title },
        createdAt: unsorted.createdAt,
      } satisfies AuditEvent);
    } else {
      projectStore.put({
        ...project,
        activeTranscriptId: session.id,
        updatedAt: now,
      });
    }

    const storedVersions = (await requestResult(
      versionStore.index("transcriptId").getAll(session.id),
    )) as TranscriptVersion[];
    const transcript = projectTranscriptFromSession(nextSession, now);
    if (previous) transcript.createdAt = previous.createdAt;
    transcript.updatedAt = now;
    transcript.currentVersion = Math.max(
      previous?.currentVersion ?? 1,
      nextSession.currentVersion ?? 1,
      ...storedVersions.map((version) => version.version),
    );
    transcript.appliedDefinitions =
      nextSession.appliedDefinitions ?? previous?.appliedDefinitions ?? [];
    transcript.contextDocumentIds =
      nextSession.contextDocumentIds ?? previous?.contextDocumentIds ?? [];
    transcript.studySetupSnapshotVersion =
      nextSession.studySetupSnapshotVersion ??
      previous?.studySetupSnapshotVersion;
    transcript.studySetupSnapshot =
      nextSession.studySetupSnapshot ?? previous?.studySetupSnapshot;
    const changed = previous
      ? workingStateSignature(previous) !== workingStateSignature(transcript)
      : false;
    if (changed) transcript.currentVersion += 1;
    transcriptStore.put(transcript);

    if (!previous) {
      versionStore.put({
        id: `${transcript.id}:1`,
        transcriptId: transcript.id,
        version: 1,
        label: options.versionLabel ?? "Imported",
        title: transcript.title,
        turns: structuredClone(transcript.turns),
        speakers: structuredClone(transcript.speakers),
        cleaningState: transcript.cleaningState
          ? structuredClone(transcript.cleaningState)
          : undefined,
        appliedDefinitions: [...transcript.appliedDefinitions],
        contextDocumentIds: [...transcript.contextDocumentIds],
        studySetupSnapshotVersion: transcript.studySetupSnapshotVersion,
        studySetupSnapshot: transcript.studySetupSnapshot
          ? structuredClone(transcript.studySetupSnapshot)
          : undefined,
        createdAt: transcript.createdAt,
      } satisfies TranscriptVersion);
      auditStore.put({
        id: crypto.randomUUID(),
        projectId: transcript.projectId,
        transcriptId: transcript.id,
        action: "transcript.imported",
        actor: { type: "system", name: "Transcript Shield" },
        after: {
          fileName: transcript.fileName,
          title: transcript.title,
          provenance: transcript.studySetupSnapshot,
        },
        createdAt: transcript.createdAt,
      } satisfies AuditEvent);
    } else if (changed) {
      versionStore.put({
        id: `${transcript.id}:${transcript.currentVersion}`,
        transcriptId: transcript.id,
        version: transcript.currentVersion,
        label: options.versionLabel ?? "Updated",
        title: transcript.title,
        turns: structuredClone(transcript.turns),
        speakers: structuredClone(transcript.speakers),
        cleaningState: transcript.cleaningState
          ? structuredClone(transcript.cleaningState)
          : undefined,
        appliedDefinitions: [...transcript.appliedDefinitions],
        contextDocumentIds: [...transcript.contextDocumentIds],
        studySetupSnapshotVersion: transcript.studySetupSnapshotVersion,
        studySetupSnapshot: transcript.studySetupSnapshot
          ? structuredClone(transcript.studySetupSnapshot)
          : undefined,
        createdAt: transcript.updatedAt,
      } satisfies TranscriptVersion);
      auditStore.put({
        id: crypto.randomUUID(),
        projectId: transcript.projectId,
        transcriptId: transcript.id,
        action: "version.created",
        actor: { type: "system", name: "Transcript Shield" },
        after: {
          version: transcript.currentVersion,
          label: options.versionLabel ?? "Updated",
          provenance: transcript.studySetupSnapshot,
        },
        createdAt: transcript.updatedAt,
      } satisfies AuditEvent);
    }
    for (const event of auditEvents) auditStore.put(event);

    await transactionDone(transaction);
    return transcript;
  } catch (error) {
    try {
      transaction.abort();
    } catch {
      /* ignore abort errors */
    }
    throw error;
  } finally {
    db.close();
  }
}

function workingStateSignature(transcript: ProjectTranscript): string {
  return JSON.stringify({
    title: transcript.title,
    turns: transcript.turns,
    speakers: transcript.speakers,
    cleaningState: transcript.cleaningState,
    appliedDefinitions: transcript.appliedDefinitions,
    contextDocumentIds: transcript.contextDocumentIds,
    studySetupSnapshotVersion: transcript.studySetupSnapshotVersion,
    studySetupSnapshot: transcript.studySetupSnapshot,
    status: transcript.status,
  });
}

export async function loadPersistedCleaningSession(
  accountId: string,
  transcriptId: string,
): Promise<CleaningSession | null> {
  const transcript = await getProjectTranscript(accountId, transcriptId);
  return transcript ? cleaningSessionFromProjectTranscript(transcript) : null;
}

export async function saveDefinition(
  accountId: string,
  definition: Definition,
): Promise<void> {
  await putValue(accountId, STORES.definitions, {
    ...definition,
    key: `${definition.id}:${definition.version}`,
  });
}

/** Persist a definition and its audit event in one transaction. */
export async function saveDefinitionWithAudit(
  accountId: string,
  definition: Definition,
  event: AuditEvent,
): Promise<void> {
  const db = await openProjectDb(accountId);
  try {
    const transaction = db.transaction(
      [STORES.definitions, STORES.audits],
      "readwrite",
    );
    transaction.objectStore(STORES.definitions).put({
      ...definition,
      key: `${definition.id}:${definition.version}`,
    });
    transaction.objectStore(STORES.audits).put(event);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

export async function listDefinitions(
  accountId: string,
): Promise<Definition[]> {
  const definitions = await getAllValues<Definition & { key: string }>(
    accountId,
    STORES.definitions,
  );
  return definitions.map(({ key, ...definition }) => {
    if (!key) throw new Error("Stored definition is missing its version key");
    return definition;
  });
}

export async function deleteDefinition(
  accountId: string,
  definitionId: string,
): Promise<void> {
  const definitions = await getAllValues<Definition & { key: string }>(
    accountId,
    STORES.definitions,
  );
  const keys = definitions.flatMap((definition) =>
    definition.id === definitionId ? [definition.key] : [],
  );
  if (keys.length === 0) return;

  const db = await openProjectDb(accountId);
  try {
    const transaction = db.transaction(STORES.definitions, "readwrite");
    const store = transaction.objectStore(STORES.definitions);
    for (const key of keys) {
      store.delete(key);
    }
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

/** Delete all versions of a definition and write its audit event atomically. */
export async function deleteDefinitionWithAudit(
  accountId: string,
  definitionId: string,
  event: AuditEvent,
): Promise<void> {
  const definitions = await getAllValues<Definition & { key: string }>(
    accountId,
    STORES.definitions,
  );
  const latest = definitions
    .filter((definition) => definition.id === definitionId)
    .sort((a, b) => b.version - a.version)[0];
  if (!latest) return;

  const db = await openProjectDb(accountId);
  try {
    const transaction = db.transaction(
      [STORES.definitions, STORES.audits],
      "readwrite",
    );
    const store = transaction.objectStore(STORES.definitions);
    store.put({ ...latest, archivedAt: event.createdAt });
    transaction.objectStore(STORES.audits).put(event);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

export async function saveContextDocument(
  accountId: string,
  document: ContextDocument,
): Promise<void> {
  if (isHomeProject(document.projectId)) {
    throw new Error("Sources can only belong to a Study.");
  }
  await putValue(accountId, STORES.contexts, document);
}

function sourceTitleFromFileName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "").trim() || fileName;
}

export async function normalizeContextDocument(
  document: ContextDocument,
): Promise<ContextDocument> {
  return {
    ...document,
    title: document.title?.trim() || sourceTitleFromFileName(document.fileName),
    kind: document.kind ?? "other",
    contentHash:
      document.contentHash ||
      (await contentSha256(document.extractedText ?? "")),
    extractionStatus:
      document.extractionStatus ??
      (document.extractedText?.trim() ? "complete" : "failed"),
  };
}

export async function listContextDocuments(
  accountId: string,
  projectId: string,
  options: { includeLegacyHome?: boolean } = {},
): Promise<ContextDocument[]> {
  if (isHomeProject(projectId) && !options.includeLegacyHome) return [];
  const stored = await getAllByIndex<ContextDocument>(
    accountId,
    STORES.contexts,
    "projectId",
    projectId,
  );
  const documents = await Promise.all(stored.map(normalizeContextDocument));
  await Promise.all(
    documents.map((document, index) =>
      JSON.stringify(document) === JSON.stringify(stored[index])
        ? Promise.resolve()
        : putValue(accountId, STORES.contexts, document),
    ),
  );
  return documents.filter((document) => !document.archivedAt);
}

export async function getContextDocumentsByIds(
  accountId: string,
  ids: string[],
): Promise<ContextDocument[]> {
  const documents = await Promise.all(
    ids.map((id) => getValue<ContextDocument>(accountId, STORES.contexts, id)),
  );
  return Promise.all(
    documents.flatMap((document) =>
      document
        ? [normalizeContextDocument({ ...document, included: true })]
        : [],
    ),
  );
}

export async function archiveContextDocument(
  accountId: string,
  id: string,
): Promise<void> {
  const document = await getValue<ContextDocument>(
    accountId,
    STORES.contexts,
    id,
  );
  if (!document) return;
  await putValue(accountId, STORES.contexts, {
    ...document,
    included: false,
    archivedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteContextDocument(
  accountId: string,
  id: string,
): Promise<void> {
  const db = await openProjectDb(accountId);
  try {
    const transaction = db.transaction(STORES.contexts, "readwrite");
    transaction.objectStore(STORES.contexts).delete(id);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

export async function saveTranscriptVersion(
  accountId: string,
  version: TranscriptVersion,
): Promise<void> {
  const db = await openProjectDb(accountId);
  try {
    const transaction = db.transaction(
      [STORES.versions, STORES.transcripts],
      "readwrite",
    );
    transaction.objectStore(STORES.versions).put(version);
    const transcriptStore = transaction.objectStore(STORES.transcripts);
    const transcript = (await requestResult(
      transcriptStore.get(version.transcriptId),
    )) as ProjectTranscript | undefined;
    if (transcript && transcript.currentVersion < version.version) {
      transcriptStore.put({
        ...transcript,
        currentVersion: version.version,
        updatedAt: version.createdAt,
      });
    }
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

export async function listTranscriptVersions(
  accountId: string,
  transcriptId: string,
): Promise<TranscriptVersion[]> {
  const versions = await getAllByIndex<TranscriptVersion>(
    accountId,
    STORES.versions,
    "transcriptId",
    transcriptId,
  );
  return versions.sort((a, b) => a.version - b.version);
}

export function appendAuditEvent(
  accountId: string,
  event: AuditEvent,
): Promise<void> {
  return putValue(accountId, STORES.audits, event);
}

export async function appendAuditEvents(
  accountId: string,
  events: AuditEvent[],
): Promise<void> {
  if (events.length === 0) return;
  const db = await openProjectDb(accountId);
  try {
    const transaction = db.transaction(STORES.audits, "readwrite");
    const store = transaction.objectStore(STORES.audits);
    for (const event of events) store.put(event);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

export async function listTranscriptAuditEvents(
  accountId: string,
  transcriptId: string,
): Promise<AuditEvent[]> {
  const events = await getAllByIndex<AuditEvent>(
    accountId,
    STORES.audits,
    "transcriptId",
    transcriptId,
  );
  return events.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function deleteProjectDatabase(accountId: string): Promise<void> {
  if (typeof indexedDB === "undefined") return Promise.resolve();
  const databaseName = projectDatabaseName(accountId);
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(databaseName);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error("Shield project database deletion was blocked"));
  });
}
