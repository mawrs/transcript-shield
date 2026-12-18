import type { CleaningSession } from "./types";
import { SESSION_STORAGE_KEY } from "./types";
import { DEVICE_TRANSCRIPTS_KEY } from "./workspace-api";
import {
  accountScopedStorageName,
  markActiveStorageScope,
} from "./browser-storage-scope";
import {
  cleaningSessionFromProjectTranscript,
  contextDocumentsFromStudySnapshot,
  definitionsFromStudySnapshot,
  isHomeProject,
  projectTranscriptFromSession,
  UNSORTED_PROJECT_ID,
  type ProjectTranscript,
} from "./project-models";
import { summarizeStoredTranscriptReadiness } from "./readiness";
import {
  clearActiveCleaningSession,
  deleteProjectTranscript,
  getProjectTranscript,
  listAllProjectTranscripts,
  listProjectTranscripts,
  loadActiveCleaningSession,
  persistCleaningSession,
  saveActiveCleaningSession,
  saveProjectTranscript,
} from "./project-store";
import { evaluateDefinitions } from "./static-checks";

const SESSIONS_MAP_KEY = "shield:cleaning-sessions";
const migrationPromises = new Map<string, Promise<void>>();
const saveQueues = new Map<string, Promise<void>>();

function parseSession(raw: string | null): CleaningSession | null {
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as CleaningSession;
    return session && typeof session.id === "string" ? session : null;
  } catch {
    return null;
  }
}

function parseSessionsMap(raw: string | null): CleaningSession[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as Record<string, CleaningSession>;
    if (!parsed || typeof parsed !== "object") return [];
    return Object.values(parsed).filter((session): session is CleaningSession =>
      Boolean(session && typeof session.id === "string"),
    );
  } catch {
    return [];
  }
}

async function migrateLegacyCleaningSessions(accountId: string): Promise<void> {
  if (typeof window === "undefined") return;
  const existing = migrationPromises.get(accountId);
  if (existing) return existing;

  const migration = (async () => {
    const activeKey = accountScopedStorageName(SESSION_STORAGE_KEY, accountId);
    const sessionsKey = accountScopedStorageName(SESSIONS_MAP_KEY, accountId);
    const deviceListKey = accountScopedStorageName(
      DEVICE_TRANSCRIPTS_KEY,
      accountId,
    );
    const active = parseSession(sessionStorage.getItem(activeKey));
    const sessions = parseSessionsMap(sessionStorage.getItem(sessionsKey));
    const byId = new Map(sessions.map((session) => [session.id, session]));
    if (active) byId.set(active.id, active);

    const inactiveWrites: Promise<void>[] = [];
    for (const session of byId.values()) {
      if (session.id !== active?.id) {
        inactiveWrites.push(
          saveProjectTranscript(
            accountId,
            projectTranscriptFromSession(session),
          ),
        );
      }
    }
    await Promise.all(inactiveWrites);
    if (active) await saveActiveCleaningSession(accountId, active);
    else if (byId.size > 0) await clearActiveCleaningSession(accountId);

    sessionStorage.removeItem(activeKey);
    sessionStorage.removeItem(sessionsKey);
    sessionStorage.removeItem(deviceListKey);
  })().catch((error) => {
    migrationPromises.delete(accountId);
    throw error;
  });

  migrationPromises.set(accountId, migration);
  return migration;
}

function queueSave(accountId: string, session: CleaningSession): Promise<void> {
  const previous = saveQueues.get(accountId) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(async () => {
      await migrateLegacyCleaningSessions(accountId);
      const existing = await getProjectTranscript(accountId, session.id);
      if (existing) {
        await saveActiveCleaningSession(accountId, session);
      } else {
        await persistCleaningSession(accountId, session);
      }
    });
  saveQueues.set(accountId, next);
  const clearQueue = () => {
    if (saveQueues.get(accountId) === next) saveQueues.delete(accountId);
  };
  void next.then(clearQueue, clearQueue);
  return next;
}

export function saveCleaningSession(
  accountId: string,
  session: CleaningSession,
): Promise<void> {
  markActiveStorageScope(accountId);
  return queueSave(accountId, session);
}

export async function loadCleaningSession(
  accountId: string,
  projectId?: string,
): Promise<CleaningSession | null> {
  if (typeof window === "undefined") return null;
  await migrateLegacyCleaningSessions(accountId);
  await saveQueues.get(accountId);
  return loadActiveCleaningSession(accountId, projectId);
}

export async function loadCleaningSessionById(
  accountId: string,
  transcriptId: string,
): Promise<CleaningSession | null> {
  await migrateLegacyCleaningSessions(accountId);
  await saveQueues.get(accountId);
  const transcripts = await listAllProjectTranscripts(accountId);
  const transcript = transcripts.find(({ id }) => id === transcriptId);
  return transcript ? cleaningSessionFromProjectTranscript(transcript) : null;
}

export async function clearCleaningSession(
  accountId: string,
  transcriptId?: string,
): Promise<void> {
  await migrateLegacyCleaningSessions(accountId);
  await saveQueues.get(accountId);
  if (!transcriptId) {
    await clearActiveCleaningSession(accountId);
    return;
  }
  await deleteProjectTranscript(accountId, transcriptId);
  await clearActiveCleaningSession(accountId, transcriptId);
}

export async function loadDeviceTranscriptList(
  accountId: string,
  projectId?: string,
): Promise<
  {
    id: string;
    fileName: string;
    wordsRedacted: number;
    readiness: {
      visibleHardPii: number;
      remainingCleanup: number;
      unresolvedCriticalRules: number;
    };
  }[]
> {
  if (typeof window === "undefined") return [];
  await migrateLegacyCleaningSessions(accountId);
  const transcripts = projectId
    ? await listProjectTranscripts(accountId, projectId)
    : await listAllProjectTranscripts(accountId);
  return transcripts.map(deviceTranscriptFromProjectTranscript);
}

export function syncCleaningSessionStudySetup(
  accountId: string,
  session: CleaningSession,
): Promise<CleaningSession> {
  const previous = saveQueues.get(accountId) ?? Promise.resolve();
  const result = previous
    .catch(() => undefined)
    .then(async () => {
      await migrateLegacyCleaningSessions(accountId);
      const transcript = await persistCleaningSession(accountId, session, [], {
        versionLabel: isHomeProject(session.projectId ?? UNSORTED_PROJECT_ID)
          ? "Synced global setup"
          : "Synced study setup",
      });
      return cleaningSessionFromProjectTranscript(transcript);
    });
  const queued = result.then(() => undefined);
  saveQueues.set(accountId, queued);
  const clearQueue = () => {
    if (saveQueues.get(accountId) === queued) saveQueues.delete(accountId);
  };
  void queued.then(clearQueue, clearQueue);
  return result;
}

export function restoreCleaningSessionContent(
  accountId: string,
  session: CleaningSession,
): Promise<CleaningSession> {
  const previous = saveQueues.get(accountId) ?? Promise.resolve();
  const result = previous
    .catch(() => undefined)
    .then(async () => {
      await migrateLegacyCleaningSessions(accountId);
      const transcript = await persistCleaningSession(accountId, session, [], {
        versionLabel: "Restored previous content",
      });
      return cleaningSessionFromProjectTranscript(transcript);
    });
  const queued = result.then(() => undefined);
  saveQueues.set(accountId, queued);
  const clearQueue = () => {
    if (saveQueues.get(accountId) === queued) saveQueues.delete(accountId);
  };
  void queued.then(clearQueue, clearQueue);
  return result;
}

function deviceTranscriptFromProjectTranscript(transcript: ProjectTranscript) {
  const state = transcript.cleaningState;
  const session = cleaningSessionFromProjectTranscript(transcript);
  const ruleChecks = evaluateDefinitions(
    definitionsFromStudySnapshot(transcript.studySetupSnapshot),
    session,
    contextDocumentsFromStudySnapshot(
      transcript.studySetupSnapshot,
      transcript.projectId,
    ),
  );
  const wordsRedacted = state
    ? [...Object.values(state.pii), ...Object.values(state.fillers)].filter(
        Boolean,
      ).length
    : 0;
  return {
    id: transcript.id,
    fileName: transcript.fileName,
    wordsRedacted,
    readiness: summarizeStoredTranscriptReadiness(
      transcript.turns,
      transcript.cleaningState,
      ruleChecks,
    ),
  };
}
