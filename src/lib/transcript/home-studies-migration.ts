import { accountScopedStorageName } from "./browser-storage-scope";
import {
  loadWorkspaceDictionary,
  saveStudyDictionary,
  STUDY_DICTIONARY_KEY,
} from "./dictionary-store";
import {
  redactionToggleMaps,
  redetectTurnsWithDictionary,
  redetectionToggleMaps,
} from "./build-segmented-turns";
import {
  appliedDefinitionVersions,
  cleaningSessionFromProjectTranscript,
  isHomeProject,
  transcriptLocationForProject,
  transcriptLocationLabel,
  UNSORTED_PROJECT_ID,
} from "./project-models";
import {
  createProject,
  ensureUnsortedProject,
  getProject,
  listAllProjectTranscripts,
  listContextDocuments,
  listDefinitions,
  listProjects,
  listTranscriptAuditEvents,
  moveTranscript,
  persistCleaningSession,
  resolveSetupForLocation,
  saveContextDocument,
  saveDefinition,
} from "./project-store";
import {
  normalizeDictionaryEntries,
  resolveStudyDictionary,
  type LegacyStudyDictionaryStorage,
  type StudyDictionaryStorage,
  type WorkspaceDictionaryEntry,
} from "./workspace-dictionary";

const MIGRATION_KEY = "shield:home-studies-migration";
const MIGRATION_VERSION = 1;
const migrationPromises = new Map<string, Promise<void>>();

type MigrationMarker = {
  version: number;
  status: "started" | "done";
  migratedStudyId?: string;
};

function markerKey(accountId: string): string {
  return accountScopedStorageName(MIGRATION_KEY, accountId);
}

function loadMarker(accountId: string): MigrationMarker | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(
      localStorage.getItem(markerKey(accountId)) ?? "null",
    ) as Partial<MigrationMarker> | null;
    if (!parsed || parsed.version !== MIGRATION_VERSION) return null;
    if (parsed.status !== "started" && parsed.status !== "done") return null;
    return parsed as MigrationMarker;
  } catch {
    return null;
  }
}

function saveMarker(accountId: string, marker: MigrationMarker): void {
  localStorage.setItem(markerKey(accountId), JSON.stringify(marker));
}

function legacyHomeDictionaryKey(accountId: string): string {
  return accountScopedStorageName(
    `${STUDY_DICTIONARY_KEY}:${UNSORTED_PROJECT_ID}`,
    accountId,
  );
}

function parseEntries(value: unknown): WorkspaceDictionaryEntry[] {
  if (!Array.isArray(value)) return [];
  return normalizeDictionaryEntries(
    value.flatMap((candidate) => {
      if (!candidate || typeof candidate !== "object") return [];
      const entry = candidate as Partial<WorkspaceDictionaryEntry>;
      return typeof entry.term === "string" &&
        typeof entry.heard === "string" &&
        entry.term.trim() &&
        entry.heard.trim()
        ? [
            {
              term: entry.term,
              heard: entry.heard,
              enabled: entry.enabled !== false,
            },
          ]
        : [];
    }),
  );
}

function loadLegacyHomeDictionary(
  accountId: string,
): WorkspaceDictionaryEntry[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(legacyHomeDictionaryKey(accountId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as
      | WorkspaceDictionaryEntry[]
      | Partial<StudyDictionaryStorage>
      | Partial<LegacyStudyDictionaryStorage>;
    if (Array.isArray(parsed)) return parseEntries(parsed);
    if (parsed.version === 2) return parseEntries(parsed.entries);
    const legacy = parsed as Partial<LegacyStudyDictionaryStorage>;
    return resolveStudyDictionary(loadWorkspaceDictionary(accountId), {
      version: 1,
      entries: parseEntries(legacy.entries),
      removedWorkspaceEntries: Array.isArray(legacy.removedWorkspaceEntries)
        ? legacy.removedWorkspaceEntries.filter(
            (key): key is string => typeof key === "string",
          )
        : [],
    });
  } catch {
    return null;
  }
}

function dictionariesDiffer(
  left: WorkspaceDictionaryEntry[] | null,
  right: WorkspaceDictionaryEntry[],
): boolean {
  if (!left) return false;
  return (
    JSON.stringify(normalizeDictionaryEntries(left)) !==
    JSON.stringify(normalizeDictionaryEntries(right))
  );
}

async function migrateTranscriptSetup(
  accountId: string,
  transcriptId: string,
  force = false,
): Promise<void> {
  const transcripts = await listAllProjectTranscripts(accountId);
  const transcript = transcripts.find((item) => item.id === transcriptId);
  if (!transcript || (!force && transcript.studySetupSnapshot?.version === 3)) {
    return;
  }
  const project = await getProject(accountId, transcript.projectId);
  if (!project) return;
  const events = await listTranscriptAuditEvents(accountId, transcript.id);
  if (
    !force &&
    events.some(
      (event) =>
        event.action === "setup.migrated" &&
        event.metadata?.migrationVersion === MIGRATION_VERSION,
    )
  ) {
    return;
  }

  const location = transcriptLocationForProject(project);
  const setup = await resolveSetupForLocation(
    accountId,
    location,
    transcript.id,
  );
  const previousState = transcript.cleaningState ?? {
    ...redactionToggleMaps(transcript.turns),
    dictionary: [],
  };
  const turns = redetectTurnsWithDictionary(transcript.turns, setup.dictionary);
  const toggles = redetectionToggleMaps(transcript.turns, previousState, turns);
  const now = new Date().toISOString();
  const label = `Applied ${transcriptLocationLabel(location)} setup`;
  const session = cleaningSessionFromProjectTranscript({
    ...transcript,
    turns,
    cleaningState: {
      ...toggles,
      dictionary: structuredClone(setup.dictionary),
    },
    appliedDefinitions: appliedDefinitionVersions(setup.definitions),
    contextDocumentIds: setup.sources.map((source) => source.id),
    studySetupSnapshotVersion: 3,
    studySetupSnapshot: structuredClone(setup.snapshot),
  });
  await persistCleaningSession(
    accountId,
    session,
    [
      {
        id: crypto.randomUUID(),
        projectId: project.id,
        transcriptId: transcript.id,
        action: "setup.migrated",
        actor: { type: "system", name: "Transcript Shield" },
        before: transcript.studySetupSnapshot,
        after: setup.snapshot,
        metadata: {
          migrationVersion: MIGRATION_VERSION,
          location,
        },
        createdAt: now,
      },
    ],
    { versionLabel: label },
  );
}

async function runHomeAndStudiesMigration(accountId: string): Promise<void> {
  if (typeof window === "undefined") return;
  const current = loadMarker(accountId);
  if (current?.status === "done") {
    return;
  }

  const projectsBefore = await listProjects(accountId);
  const homeBefore = projectsBefore.find(isHomeProject);
  const [homeSources, definitions, transcripts] = await Promise.all([
    homeBefore
      ? listContextDocuments(accountId, UNSORTED_PROJECT_ID, {
          includeLegacyHome: true,
        })
      : Promise.resolve([]),
    listDefinitions(accountId),
    listAllProjectTranscripts(accountId),
  ]);
  const homeRules = definitions.filter(
    (definition) =>
      definition.scope === "project" &&
      definition.scopeId === UNSORTED_PROJECT_ID,
  );
  const legacyDictionary = loadLegacyHomeDictionary(accountId);
  const hasDistinctDictionary = dictionariesDiffer(
    legacyDictionary,
    loadWorkspaceDictionary(accountId),
  );
  const needsMigratedStudy =
    Boolean(current?.migratedStudyId) ||
    homeSources.length > 0 ||
    homeRules.length > 0 ||
    hasDistinctDictionary;

  let migratedStudyId = current?.migratedStudyId;
  let legacyDictionarySaved = !hasDistinctDictionary;
  if (needsMigratedStudy) {
    let migratedStudy = migratedStudyId
      ? await getProject(accountId, migratedStudyId)
      : null;
    if (!migratedStudy) {
      migratedStudy =
        projectsBefore.find(
          (project) =>
            !isHomeProject(project) && project.title === "General (migrated)",
        ) ?? (await createProject(accountId, "General (migrated)"));
      migratedStudyId = migratedStudy.id;
      saveMarker(accountId, {
        version: MIGRATION_VERSION,
        status: "started",
        migratedStudyId,
      });
    }

    for (const source of homeSources) {
      await saveContextDocument(accountId, {
        ...source,
        projectId: migratedStudy.id,
        updatedAt: new Date().toISOString(),
      });
    }
    for (const definition of homeRules) {
      await saveDefinition(accountId, {
        ...definition,
        scopeId: migratedStudy.id,
        updatedAt: new Date().toISOString(),
      });
    }
    if (legacyDictionary) {
      const saved = saveStudyDictionary(
        accountId,
        migratedStudy.id,
        legacyDictionary,
      );
      if (hasDistinctDictionary) legacyDictionarySaved = saved;
    }
    for (const transcript of transcripts.filter((item) =>
      isHomeProject(item.projectId),
    )) {
      await moveTranscript(
        accountId,
        transcript.id,
        transcriptLocationForProject(migratedStudy),
        { type: "system", name: "Transcript Shield migration" },
      );
    }
  } else {
    saveMarker(accountId, {
      version: MIGRATION_VERSION,
      status: "started",
    });
  }

  if (legacyDictionarySaved) {
    try {
      localStorage.removeItem(legacyHomeDictionaryKey(accountId));
    } catch {}
  }
  await ensureUnsortedProject(accountId);
  const after = await listAllProjectTranscripts(accountId);
  for (const transcript of after) {
    await migrateTranscriptSetup(accountId, transcript.id);
  }
  saveMarker(accountId, {
    version: MIGRATION_VERSION,
    status: "done",
    migratedStudyId,
  });
}

export function migrateHomeAndStudies(accountId: string): Promise<void> {
  const existing = migrationPromises.get(accountId);
  if (existing) return existing;
  const migration = runHomeAndStudiesMigration(accountId).finally(() => {
    if (migrationPromises.get(accountId) === migration) {
      migrationPromises.delete(accountId);
    }
  });
  migrationPromises.set(accountId, migration);
  return migration;
}
