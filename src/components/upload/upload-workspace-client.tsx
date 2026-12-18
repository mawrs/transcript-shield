"use client";

import { LOCAL_USER } from "@/lib/local-user";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TSInAppNav } from "@/components/app/ts-in-app-nav";
import { DefinitionsBody } from "@/components/definitions/definitions-body";
import { DictionaryBody } from "@/components/dictionary/dictionary-body";
import { MoveTranscriptDialog } from "@/components/library/move-transcript-dialog";
import { moveLibraryTranscript } from "@/components/library/library-workspace-lifecycle";
import { SourcesBody } from "@/components/sources/sources-body";
import { AuditTrailSidebar } from "@/components/transcript/audit-trail-sidebar";
import { RestoreVersionToast } from "@/components/transcript/restore-version-toast";
import TranscriptEditor from "@/components/transcript/transcript-editor";
import { TranscriptProcessingProgress } from "@/components/transcript/transcript-processing-progress";
import { StudyScopeBar } from "@/components/upload/study-scope-bar";
import {
  formatVersionStamp,
  type VersionHistoryEntry,
  VersionHistorySidebar,
} from "@/components/transcript/version-history-sidebar";
import { useTranscriptUpload } from "@/hooks/use-transcript-upload";
import {
  auditReceiptFileName,
  buildAuditReceipt,
  serializeAuditReceipt,
} from "@/lib/transcript/audit-receipt";
import {
  appliedDefinitionVersions,
  type AuditEvent,
  type ContextDocument,
  contextDocumentsFromStudySnapshot,
  type Definition,
  definitionsFromStudySnapshot,
  resolveActiveStudyId,
  resolveDefinitionInheritance,
  resolveLegacyStudySetupContext,
  restoreSessionFromVersionSnapshot,
  type ShieldProject,
  type TranscriptVersion,
  type TranscriptVersionRestoreSnapshot,
  UNSORTED_PROJECT_ID,
  withStudyDictionarySnapshot,
} from "@/lib/transcript/project-models";
import {
  appendAuditEvent,
  ensureUnsortedProject,
  getContextDocumentsByIds,
  listContextDocuments,
  listDefinitions,
  listProjects,
  listTranscriptAuditEvents,
  listTranscriptVersions,
  saveTranscriptVersion,
} from "@/lib/transcript/project-store";
import { loadStudyDictionary } from "@/lib/transcript/dictionary-store";
import {
  redactionToggleMaps,
  redetectTurnsWithDictionary,
  redetectionToggleMaps,
} from "@/lib/transcript/build-segmented-turns";
import {
  evaluateDefinitions,
  type StaticCheckResult,
} from "@/lib/transcript/static-checks";
import {
  loadCleaningSession,
  loadCleaningSessionById,
  saveCleaningSession,
  loadDeviceTranscriptList,
  restoreCleaningSessionContent,
  syncCleaningSessionStudySetup,
} from "@/lib/transcript/session-store";
import {
  loadActiveStudyId,
  saveActiveStudyId,
} from "@/lib/transcript/study-store";
import type { CleaningSession } from "@/lib/transcript/types";
import { sha256Hex } from "@/lib/transcript/transcript-clipboard";
import { summarizeStoredTranscriptReadiness } from "@/lib/transcript/readiness";
import { migrateHomeAndStudies } from "@/lib/transcript/home-studies-migration";
import {
  buildStudySetupSnapshot,
  dictionaryProvenance,
  studySetupHasChanges,
} from "@/lib/transcript/study-provenance";
import type {
  TranscriptWorkspaceHandle,
  TranscriptWorkspaceSnapshot,
} from "@/lib/transcript/workspace-api";
import {
  buildTranscriptVersionDiff,
  type TranscriptVersionSnapshot,
} from "@/lib/transcript/version-diff";
import { UploadNuxBody } from "./upload-nux-body";
import { type DeviceTranscript } from "./upload-placeholder-sidebar";

type WorkspaceSnap = TranscriptWorkspaceSnapshot;

type LiveVersionSnapshot = TranscriptVersionRestoreSnapshot;

const CURRENT_VERSION_ID = "current";
const VERSION_IDLE_DELAY_MS = 60_000;
const VERSION_CONTINUOUS_DELAY_MS = 5 * 60_000;

function snapshotFingerprint(snapshot: TranscriptVersionSnapshot): string {
  return JSON.stringify({
    title: snapshot.title,
    turns: snapshot.turns,
    speakers: snapshot.speakers,
    cleaningState: snapshot.cleaningState,
    appliedDefinitions: snapshot.appliedDefinitions,
    contextDocumentIds: snapshot.contextDocumentIds,
    studySetupSnapshotVersion: snapshot.studySetupSnapshotVersion,
    studySetupSnapshot: snapshot.studySetupSnapshot,
  });
}

function workspaceSnapshot(
  workspace: WorkspaceSnap,
  session: CleaningSession,
): LiveVersionSnapshot {
  return {
    turns: structuredClone(workspace.turns),
    speakers: structuredClone(workspace.speakers),
    title: workspace.docTitle,
    cleaningState: {
      fillers: workspace.fillers,
      meanings: workspace.meanings,
      pii: workspace.pii,
      piiCategoryProtection: workspace.piiCategoryProtection,
      terms: workspace.terms,
      dictionary: workspace.dictionary,
    },
    appliedDefinitions: session.appliedDefinitions,
    contextDocumentIds: session.contextDocumentIds,
    studySetupSnapshotVersion: session.studySetupSnapshotVersion,
    studySetupSnapshot: session.studySetupSnapshot,
  };
}

function downloadTextFile(
  contents: string,
  fileName: string,
  mimeType: string,
) {
  const blob = new Blob([contents], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

function summarizeRuleChecks(checkResults: StaticCheckResult[]) {
  const summary = {
    passed: 0,
    failed: 0,
    needsReview: 0,
    requiresMedia: 0,
    notApplicable: 0,
  };
  for (const result of checkResults) {
    if (result.status === "passed") summary.passed += 1;
    else if (result.status === "failed") summary.failed += 1;
    else if (result.status === "needs_review") summary.needsReview += 1;
    else if (result.status === "requires_media") summary.requiresMedia += 1;
    else summary.notApplicable += 1;
  }
  return summary;
}

type TranscriptPipelineContext = {
  studyDefinitions: Definition[];
  studyContextDocuments: ContextDocument[];
  appliedDefinitions: Definition[];
  appliedContextDocuments: ContextDocument[];
  setupLoaded: boolean;
};

type LoadedTranscriptPipelineContext = TranscriptPipelineContext & {
  accountId: string | null;
  session: CleaningSession | null;
};

const EMPTY_PIPELINE_CONTEXT: TranscriptPipelineContext = {
  studyDefinitions: [],
  studyContextDocuments: [],
  appliedDefinitions: [],
  appliedContextDocuments: [],
  setupLoaded: false,
};

function useTranscriptPipelineContext(
  accountId: string | null,
  session: CleaningSession | null,
  activeStudyId: string,
  refreshKey: string,
): TranscriptPipelineContext {
  const [context, setContext] = useState<LoadedTranscriptPipelineContext>({
    ...EMPTY_PIPELINE_CONTEXT,
    accountId: null,
    session: null,
  });

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    const transcriptId = session?.id ?? "";
    const projectId = session?.projectId ?? activeStudyId;
    const hasPinnedSetup =
      Boolean(session?.studySetupSnapshotVersion) ||
      Boolean(session?.studySetupSnapshot) ||
      Boolean(session?.appliedDefinitions?.length) ||
      Boolean(session?.contextDocumentIds?.length);
    void Promise.all([
      listDefinitions(accountId),
      listContextDocuments(accountId, projectId),
      hasPinnedSetup && !session?.studySetupSnapshot
        ? getContextDocumentsByIds(accountId, session?.contextDocumentIds ?? [])
        : Promise.resolve([]),
    ])
      .then(([storedDefinitions, storedContexts, legacyContexts]) => {
        if (cancelled) return;
        const studyDefinitions = resolveDefinitionInheritance(
          storedDefinitions,
          projectId,
          transcriptId,
        );
        const studyContextDocuments = storedContexts.filter(
          (document) => document.included,
        );
        const legacyContext = resolveLegacyStudySetupContext(
          storedDefinitions,
          legacyContexts,
          session ?? {},
        );
        setContext({
          accountId,
          session,
          studyDefinitions,
          studyContextDocuments,
          setupLoaded: true,
          appliedDefinitions: session?.studySetupSnapshot
            ? definitionsFromStudySnapshot(session.studySetupSnapshot)
            : hasPinnedSetup
              ? legacyContext.appliedDefinitions
              : studyDefinitions,
          appliedContextDocuments: session?.studySetupSnapshot
            ? contextDocumentsFromStudySnapshot(
                session.studySetupSnapshot,
                projectId,
              )
            : hasPinnedSetup
              ? legacyContext.appliedContextDocuments
              : studyContextDocuments,
        });
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Could not load transcript rules and sources", error);
        setContext({ ...EMPTY_PIPELINE_CONTEXT, accountId, session });
      });
    return () => {
      cancelled = true;
    };
  }, [accountId, activeStudyId, refreshKey, session]);

  return context.accountId === accountId && context.session === session
    ? context
    : EMPTY_PIPELINE_CONTEXT;
}

export function UploadWorkspaceClient({
  initialTranscriptId,
}: {
  initialTranscriptId?: string;
}) {
  const user = LOCAL_USER;
  const accountId: string | null = user.id;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requestedTranscriptId =
    initialTranscriptId ?? searchParams.get("transcript");
  const isDefinitions = pathname === "/rules" || pathname === "/definitions";
  const isSources = pathname === "/sources";
  const isDictionary = pathname === "/dictionary";
  const isSettingsPage =
    isDefinitions ||
    isSources ||
    isDictionary;
  const appRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<TranscriptWorkspaceHandle>(null);
  const [nuxStep, setNuxStep] = useState<"intro" | "import">("intro");
  const [transcripts, setTranscripts] = useState<DeviceTranscript[]>([]);
  const [studies, setStudies] = useState<ShieldProject[]>([]);
  const [activeStudyId, setActiveStudyId] = useState(UNSORTED_PROJECT_ID);
  const activeStudy =
    studies.find((study) => study.id === activeStudyId) ?? studies[0];
  const activeStudyTitle =
    activeStudyId === UNSORTED_PROJECT_ID
      ? "Home"
      : (activeStudy?.title ?? "Study");
  const [session, setSession] = useState<CleaningSession | null>(null);
  const [activeFileName, setActiveFileName] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceSnap | null>(null);
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [auditTrailOpen, setAuditTrailOpen] = useState(false);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [auditTrailLoading, setAuditTrailLoading] = useState(false);
  const [auditTrailError, setAuditTrailError] = useState<string | null>(null);
  const [versionEntries, setVersionEntries] = useState<VersionHistoryEntry[]>(
    [],
  );
  const [savedVersions, setSavedVersions] = useState<TranscriptVersion[]>([]);
  const [selectedVersionId, setSelectedVersionId] =
    useState<string>(CURRENT_VERSION_ID);
  const [liveSnapshot, setLiveSnapshot] = useState<LiveVersionSnapshot | null>(
    null,
  );
  const [versionBusy, setVersionBusy] = useState(false);
  const [versionSaveError, setVersionSaveError] = useState<string | null>(null);
  const [studySetupBusy, setStudySetupBusy] = useState(false);
  const [restoreNotice, setRestoreNotice] = useState<string | null>(null);
  const dismissRestoreNotice = useCallback(() => {
    setRestoreNotice(null);
  }, []);
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [moveBusy, setMoveBusy] = useState(false);
  const [studySetupRevision, setStudySetupRevision] = useState(0);
  const versionSaveQueueRef = useRef<Promise<number | null> | null>(null);
  const lastWorkspaceFingerprintRef = useRef<string | null>(null);
  const previousWorkspaceRef = useRef<WorkspaceSnap | null>(null);
  const latestVersionSnapshotRef = useRef<LiveVersionSnapshot | null>(null);
  const workspaceSaveGenerationRef = useRef(0);
  const workspaceSavePromiseRef = useRef<Promise<void>>(Promise.resolve());
  const pipelineSession = useMemo(() => {
    if (
      !session ||
      !versionHistoryOpen ||
      selectedVersionId === CURRENT_VERSION_ID
    ) {
      return session;
    }
    const selected = savedVersions.find(
      (version) => version.id === selectedVersionId,
    );
    if (!selected) return session;
    return {
      ...session,
      appliedDefinitions: selected.appliedDefinitions,
      contextDocumentIds: selected.contextDocumentIds,
      studySetupSnapshotVersion: selected.studySetupSnapshotVersion,
      studySetupSnapshot: selected.studySetupSnapshot,
    };
  }, [savedVersions, selectedVersionId, session, versionHistoryOpen]);
  const pipelineContext = useTranscriptPipelineContext(
    accountId,
    pipelineSession,
    activeStudyId,
    pathname,
  );
  const {
    studyDefinitions,
    studyContextDocuments,
    appliedDefinitions,
    appliedContextDocuments,
    setupLoaded,
  } = pipelineContext;
  const [loadedAccountId, setLoadedAccountId] = useState<string | null>(null);
  const upload = useTranscriptUpload(accountId, activeStudyId);

  // Restore the account-scoped IndexedDB library after mount so server and
  // client render the same initial HTML (avoids hydration mismatch).
  useEffect(() => {
    if (!accountId) {
      queueMicrotask(() => {
        setTranscripts([]);
        setStudies([]);
        setActiveStudyId(UNSORTED_PROJECT_ID);
        setSession(null);
        setActiveFileName(null);
        setWorkspace(null);
        setLoadedAccountId(null);
      });
      return;
    }
    let cancelled = false;
    void (async () => {
      await migrateHomeAndStudies(accountId);
      await ensureUnsortedProject(accountId);
      const storedProjects = await listProjects(accountId);
      const storedStudyId = resolveActiveStudyId(
        storedProjects,
        loadActiveStudyId(accountId),
      );
      const stored = requestedTranscriptId
        ? await loadCleaningSessionById(accountId, requestedTranscriptId)
        : await loadCleaningSession(accountId, storedStudyId);
      const studyId =
        stored?.projectId &&
        storedProjects.some((study) => study.id === stored.projectId)
          ? stored.projectId
          : storedStudyId;
      const list = await loadDeviceTranscriptList(accountId, studyId);
      return { stored, list, storedProjects, studyId };
    })()
      .then(({ stored, list, storedProjects, studyId }) => {
        if (cancelled) return;
        setStudies(storedProjects);
        setActiveStudyId(studyId);
        saveActiveStudyId(accountId, studyId);
        setTranscripts(list);
        setSession(stored);
        setActiveFileName(stored?.fileName ?? null);
        setWorkspace(null);
        setLoadedAccountId(accountId);
        if (stored) setNuxStep("intro");
        if (requestedTranscriptId && !stored) {
          router.replace("/home?notice=transcript-not-found");
        }
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Could not load the transcript library", error);
        setTranscripts([]);
        setSession(null);
        setActiveFileName(null);
        setWorkspace(null);
        setLoadedAccountId(accountId);
      });
    return () => {
      cancelled = true;
    };
  }, [accountId, requestedTranscriptId, router]);

  if (
    accountId &&
    session?.projectId &&
    pathname.startsWith("/transcripts/") &&
    session.projectId !== activeStudyId
  ) {
    setActiveStudyId(session.projectId);
  }

  useEffect(() => {
    if (!accountId || !session?.projectId) return;
    if (!pathname.startsWith("/transcripts/")) return;
    saveActiveStudyId(accountId, session.projectId);
    let cancelled = false;
    void loadDeviceTranscriptList(accountId, session.projectId).then((list) => {
      if (!cancelled) setTranscripts(list);
    });
    return () => {
      cancelled = true;
    };
  }, [accountId, pathname, session?.projectId]);

  const handleLocationFolderSelect = useCallback(
    async (studyId: string) => {
      if (!accountId || studyId === activeStudyId) return;
      const list = await loadDeviceTranscriptList(accountId, studyId);
      const first = list[0];
      if (first) {
        router.push(`/transcripts/${encodeURIComponent(first.id)}`);
        return;
      }
      setActiveStudyId(studyId);
      saveActiveStudyId(accountId, studyId);
      setTranscripts([]);
      setSession(null);
      setActiveFileName(null);
      setWorkspace(null);
      router.push(
        studyId === UNSORTED_PROJECT_ID
          ? "/home"
          : `/studies/${encodeURIComponent(studyId)}`,
      );
    },
    [accountId, activeStudyId, router],
  );

  const handleLocationTranscriptSelect = useCallback(
    (transcriptId: string) => {
      if (transcriptId === session?.id) return;
      router.push(`/transcripts/${encodeURIComponent(transcriptId)}`);
    },
    [router, session?.id],
  );

  const queueTranscript = (fileName: string) => {
    if (!accountId) return;
    setTranscripts((current) => {
      if (current.some((entry) => entry.fileName === fileName)) return current;
      const next = [
        ...current,
        {
          id: crypto.randomUUID(),
          fileName,
          wordsRedacted: 0,
        },
      ];
      return next;
    });
  };

  const handleUploadComplete = async (sessionId: string, fileName: string) => {
    if (!accountId) return;
    const stored = await loadCleaningSessionById(accountId, sessionId);
    if (!stored || stored.id !== sessionId) return;
    setTranscripts((current) => [
      ...current.filter((entry) => entry.fileName !== fileName),
      {
        id: stored.id,
        fileName: stored.fileName,
        wordsRedacted: 0,
        readiness: summarizeStoredTranscriptReadiness(
          stored.turns,
          stored.cleaningState,
          evaluateDefinitions(
            definitionsFromStudySnapshot(stored.studySetupSnapshot),
            stored,
            contextDocumentsFromStudySnapshot(
              stored.studySetupSnapshot,
              stored.projectId ?? UNSORTED_PROJECT_ID,
            ),
          ),
        ),
      },
    ]);
    setActiveFileName(fileName);
    setSession(stored);
    setWorkspace(null);
  };

  const handleWorkspaceChange = useCallback(
    (snapshot: WorkspaceSnap) => {
      if (!accountId) return;
      const saveGeneration = ++workspaceSaveGenerationRef.current;
      setWorkspace(snapshot);
      if (versionHistoryOpen && selectedVersionId === CURRENT_VERSION_ID) {
        setLiveSnapshot({
          turns: structuredClone(snapshot.turns),
          speakers: structuredClone(snapshot.speakers),
          title: snapshot.docTitle,
          cleaningState: {
            fillers: snapshot.fillers,
            meanings: snapshot.meanings,
            pii: snapshot.pii,
            piiCategoryProtection: snapshot.piiCategoryProtection,
            terms: snapshot.terms,
            dictionary: snapshot.dictionary,
          },
          appliedDefinitions: session?.appliedDefinitions,
          contextDocumentIds: session?.contextDocumentIds,
          studySetupSnapshotVersion: session?.studySetupSnapshotVersion,
          studySetupSnapshot: session?.studySetupSnapshot,
        });
      }
      const snapshotCleaningState = {
        fillers: snapshot.fillers,
        meanings: snapshot.meanings,
        pii: snapshot.pii,
        piiCategoryProtection: snapshot.piiCategoryProtection,
        terms: snapshot.terms,
        dictionary: snapshot.dictionary,
      };
      const snapshotRuleChecks = session
        ? evaluateDefinitions(
            appliedDefinitions,
            {
              ...session,
              turns: snapshot.turns,
              cleaningState: snapshotCleaningState,
            },
            appliedContextDocuments,
          )
        : [];
      setTranscripts((current) => {
        if (!activeFileName) return current;
        const wordsRedacted = snapshot.counts.pii + snapshot.counts.fill;
        const readiness = summarizeStoredTranscriptReadiness(
          snapshot.turns,
          snapshotCleaningState,
          snapshotRuleChecks,
        );
        const entry = current.find((e) => e.fileName === activeFileName);
        if (
          !entry ||
          (entry.wordsRedacted === wordsRedacted &&
            entry.readiness?.visibleHardPii === readiness.visibleHardPii &&
            entry.readiness?.remainingCleanup === readiness.remainingCleanup &&
            entry.readiness?.unresolvedCriticalRules ===
              readiness.unresolvedCriticalRules)
        ) {
          return current;
        }
        const next = current.map((e) =>
          e.fileName === activeFileName
            ? { ...e, wordsRedacted, readiness }
            : e,
        );
        return next;
      });
      if (session) {
        const dictionaryChanged =
          JSON.stringify(session.cleaningState?.dictionary ?? []) !==
          JSON.stringify(snapshot.dictionary);
        const savePromise = (async () => {
          const next: CleaningSession = {
            ...session,
            turns: snapshot.turns,
            speakers: snapshot.speakers,
            title: snapshot.docTitle,
            cleaningState: {
              fillers: snapshot.fillers,
              meanings: snapshot.meanings,
              pii: snapshot.pii,
              piiCategoryProtection: snapshot.piiCategoryProtection,
              terms: snapshot.terms,
              dictionary: snapshot.dictionary,
            },
          };
          if (dictionaryChanged) {
            next.studySetupSnapshotVersion = 3;
            const dictionary = await dictionaryProvenance(
              accountId,
              session.projectId ?? activeStudyId,
              snapshot.dictionary,
            );
            next.studySetupSnapshot = session.studySetupSnapshot
              ? withStudyDictionarySnapshot(
                  session.studySetupSnapshot,
                  dictionary,
                )
              : await buildStudySetupSnapshot(
                  accountId,
                  session.projectId ?? activeStudyId,
                  studyContextDocuments,
                  snapshot.dictionary,
                  appliedDefinitions,
                  activeStudyTitle,
                );
          }
          if (saveGeneration !== workspaceSaveGenerationRef.current) return;
          await saveCleaningSession(accountId, next);
          if (dictionaryChanged) {
            setSession((current) => (current?.id === next.id ? next : current));
          }
        })();
        workspaceSavePromiseRef.current = savePromise;
        void savePromise.catch((error) => {
          console.error("Could not save transcript changes", error);
        });
      }
    },
    [
      accountId,
      activeFileName,
      activeStudyId,
      activeStudyTitle,
      appliedContextDocuments,
      appliedDefinitions,
      selectedVersionId,
      session,
      studyContextDocuments,
      versionHistoryOpen,
    ],
  );

  const editorSession = useMemo(() => {
    if (!session) return null;

    const base = {
      id: session.id,
      projectId: session.projectId,
      duration: session.duration,
      fileName: session.fileName,
      currentVersion: session.currentVersion,
      studySetupSnapshot: session.studySetupSnapshot,
      appliedDefinitions: session.appliedDefinitions,
      contextDocumentIds: session.contextDocumentIds,
    };

    if (versionHistoryOpen) {
      if (selectedVersionId === CURRENT_VERSION_ID && liveSnapshot) {
        return {
          ...base,
          title: liveSnapshot.title,
          turns: liveSnapshot.turns,
          speakers: liveSnapshot.speakers,
          cleaningState: liveSnapshot.cleaningState,
          studySetupSnapshot: liveSnapshot.studySetupSnapshot,
          appliedDefinitions: liveSnapshot.appliedDefinitions,
          contextDocumentIds: liveSnapshot.contextDocumentIds,
        };
      }

      const preview = savedVersions.find(
        (version) => version.id === selectedVersionId,
      );
      if (preview) {
        return {
          ...base,
          title: preview.title ?? session.title,
          turns: preview.turns,
          speakers: preview.speakers,
          cleaningState: preview.cleaningState,
          currentVersion: preview.version,
          studySetupSnapshot: preview.studySetupSnapshot,
          appliedDefinitions: preview.appliedDefinitions,
          contextDocumentIds: preview.contextDocumentIds,
        };
      }
    }

    return {
      ...base,
      title: session.title,
      turns: session.turns,
      speakers: session.speakers,
      cleaningState: session.cleaningState,
      studySetupSnapshot: session.studySetupSnapshot,
      appliedDefinitions: session.appliedDefinitions,
      contextDocumentIds: session.contextDocumentIds,
    };
  }, [
    liveSnapshot,
    savedVersions,
    selectedVersionId,
    session,
    versionHistoryOpen,
  ]);

  const checkResults = useMemo((): StaticCheckResult[] => {
    if (!session || appliedDefinitions.length === 0) return [];
    const evaluationSession: CleaningSession = {
      ...session,
      turns: versionHistoryOpen
        ? (editorSession?.turns ?? session.turns)
        : (workspace?.turns ?? session.turns),
      speakers: versionHistoryOpen
        ? (editorSession?.speakers ?? session.speakers)
        : (workspace?.speakers ?? session.speakers),
      cleaningState:
        !versionHistoryOpen && workspace
          ? {
              fillers: workspace.fillers,
              meanings: workspace.meanings,
              pii: workspace.pii,
              piiCategoryProtection: workspace.piiCategoryProtection,
              terms: workspace.terms,
              dictionary: workspace.dictionary,
            }
          : (editorSession?.cleaningState ?? session.cleaningState),
    };
    return evaluateDefinitions(
      appliedDefinitions,
      evaluationSession,
      appliedContextDocuments,
    );
  }, [
    appliedContextDocuments,
    appliedDefinitions,
    editorSession,
    session,
    versionHistoryOpen,
    workspace,
  ]);

  const versionDiff = useMemo(() => {
    if (!versionHistoryOpen) return null;

    let current: TranscriptVersionSnapshot | null = null;
    let previous: TranscriptVersionSnapshot | null = null;
    if (selectedVersionId === CURRENT_VERSION_ID) {
      current = liveSnapshot;
      previous = savedVersions[0] ?? null;
    } else {
      const index = savedVersions.findIndex(
        (version) => version.id === selectedVersionId,
      );
      if (index >= 0) {
        current = savedVersions[index];
        previous = savedVersions[index + 1] ?? null;
      }
    }

    return current ? buildTranscriptVersionDiff(current, previous) : null;
  }, [liveSnapshot, savedVersions, selectedVersionId, versionHistoryOpen]);
  const versionHistoryLabel = useMemo(() => {
    const selected = versionEntries.find(
      (entry) => entry.id === selectedVersionId,
    );
    return selected ? formatVersionStamp(selected.createdAt) : "";
  }, [selectedVersionId, versionEntries]);

  const hasActiveTranscript = Boolean(editorSession);
  const isHomeTranscript =
    (pipelineSession?.projectId ?? activeStudyId) === UNSORTED_PROJECT_ID;
  const setupUpdateAvailable = useMemo(() => {
    if (!setupLoaded || !accountId || !session || versionHistoryOpen) {
      return false;
    }
    return studySetupHasChanges(
      session.studySetupSnapshot,
      studyContextDocuments,
      loadStudyDictionary(accountId, session.projectId ?? activeStudyId),
      studyDefinitions,
    );
  }, [
    accountId,
    activeStudyId,
    session,
    setupLoaded,
    studyContextDocuments,
    studyDefinitions,
    versionHistoryOpen,
  ]);
  const refreshVersionEntries = useCallback(
    async (nextSaved?: TranscriptVersion[]) => {
      if (!accountId || !session) return;
      const saved =
        nextSaved ?? (await listTranscriptVersions(accountId, session.id));
      const newestFirst = [...saved].sort(
        (a, b) =>
          b.version - a.version || b.createdAt.localeCompare(a.createdAt),
      );
      setSavedVersions(newestFirst);
      setVersionEntries([
        {
          id: CURRENT_VERSION_ID,
          createdAt: new Date().toISOString(),
          isCurrent: true,
          studySnapshot: session.studySetupSnapshot,
        },
        ...newestFirst.map((version) => ({
          id: version.id,
          createdAt: version.createdAt,
          label: version.label,
          studySnapshot: version.studySetupSnapshot,
        })),
      ]);
    },
    [accountId, session],
  );

  const captureLiveSnapshot = useCallback((): LiveVersionSnapshot | null => {
    if (!session) return null;
    return {
      turns: structuredClone(workspace?.turns ?? session.turns),
      speakers: structuredClone(workspace?.speakers ?? session.speakers),
      title: workspace?.docTitle ?? session.title,
      cleaningState: structuredClone(
        workspace
          ? {
              fillers: workspace.fillers,
              meanings: workspace.meanings,
              pii: workspace.pii,
              piiCategoryProtection: workspace.piiCategoryProtection,
              terms: workspace.terms,
              dictionary: workspace.dictionary,
            }
          : session.cleaningState,
      ),
      appliedDefinitions: session.appliedDefinitions
        ? [...session.appliedDefinitions]
        : undefined,
      contextDocumentIds: session.contextDocumentIds
        ? [...session.contextDocumentIds]
        : undefined,
      studySetupSnapshotVersion: session.studySetupSnapshotVersion,
      studySetupSnapshot: session.studySetupSnapshot
        ? structuredClone(session.studySetupSnapshot)
        : undefined,
    };
  }, [session, workspace]);

  const handleSyncStudySetup = useCallback(async () => {
    if (!accountId || !session || studySetupBusy) return;
    const snapshot = captureLiveSnapshot();
    if (!snapshot) return;
    setStudySetupBusy(true);
    setVersionSaveError(null);
    try {
      const next: CleaningSession = {
        ...session,
        turns: snapshot.turns,
        speakers: snapshot.speakers,
        title: snapshot.title,
        cleaningState: {
          ...(snapshot.cleaningState ?? {
            fillers: {},
            meanings: {},
            pii: {},
            terms: {},
            dictionary: [],
          }),
          dictionary: loadStudyDictionary(
            accountId,
            session.projectId ?? activeStudyId,
          ),
        },
        appliedDefinitions: appliedDefinitionVersions(studyDefinitions),
        contextDocumentIds: studyContextDocuments.map(
          (document) => document.id,
        ),
        studySetupSnapshotVersion: 3,
      };
      next.studySetupSnapshot = await buildStudySetupSnapshot(
        accountId,
        session.projectId ?? activeStudyId,
        studyContextDocuments,
        next.cleaningState?.dictionary ?? [],
        studyDefinitions,
        activeStudyTitle,
      );
      const persisted = await syncCleaningSessionStudySetup(accountId, next);
      setSession(persisted);
      setWorkspace(null);
      setStudySetupRevision((current) => current + 1);
      await refreshVersionEntries();
    } catch (error) {
      console.error("Could not sync study setup", error);
      setVersionSaveError("The setup could not be synced.");
    } finally {
      setStudySetupBusy(false);
    }
  }, [
    accountId,
    activeStudyId,
    activeStudyTitle,
    captureLiveSnapshot,
    refreshVersionEntries,
    session,
    studyContextDocuments,
    studyDefinitions,
    studySetupBusy,
  ]);

  const handleStudyDictionaryChange = useCallback(
    async (
      dictionary: NonNullable<CleaningSession["cleaningState"]>["dictionary"],
    ) => {
      if (
        !accountId ||
        !session ||
        (session.projectId ?? activeStudyId) !== activeStudyId
      ) {
        return;
      }
      const previousTurns = workspace?.turns ?? session.turns;
      const previousState = workspace
        ? {
            fillers: workspace.fillers,
            meanings: workspace.meanings,
            pii: workspace.pii,
            piiCategoryProtection: workspace.piiCategoryProtection,
            terms: workspace.terms,
          }
        : (session.cleaningState ?? redactionToggleMaps(previousTurns));
      const turns = redetectTurnsWithDictionary(previousTurns, dictionary);
      const toggles = redetectionToggleMaps(
        previousTurns,
        previousState,
        turns,
      );
      const dictionarySnapshot = await dictionaryProvenance(
        accountId,
        activeStudyId,
        dictionary,
      );
      const studySetupSnapshot = session.studySetupSnapshot
        ? withStudyDictionarySnapshot(
            session.studySetupSnapshot,
            dictionarySnapshot,
          )
        : await buildStudySetupSnapshot(
            accountId,
            activeStudyId,
            studyContextDocuments,
            dictionary,
            studyDefinitions,
            activeStudyTitle,
          );
      const next: CleaningSession = {
        ...session,
        turns,
        cleaningState: { ...toggles, dictionary },
        appliedDefinitions: session.appliedDefinitions,
        contextDocumentIds: session.contextDocumentIds,
        studySetupSnapshotVersion: 3,
        studySetupSnapshot,
      };
      const persisted = await syncCleaningSessionStudySetup(accountId, next);
      setSession(persisted);
      setWorkspace(null);
      setStudySetupRevision((current) => current + 1);
      await refreshVersionEntries();
    },
    [
      accountId,
      activeStudyId,
      activeStudyTitle,
      refreshVersionEntries,
      session,
      studyContextDocuments,
      studyDefinitions,
      workspace,
    ],
  );

  const applySnapshotToSession = useCallback(
    (snapshot: LiveVersionSnapshot) => {
      if (!accountId || !session) return;
      const next = restoreSessionFromVersionSnapshot(session, snapshot);
      void restoreCleaningSessionContent(accountId, next)
        .then((persisted) => {
          setSession(persisted);
          setWorkspace(null);
          setStudySetupRevision((revision) => revision + 1);
          setRestoreNotice(activeStudyTitle);
          void refreshVersionEntries();
        })
        .catch((error) => {
          console.error("Could not restore transcript version", error);
          setVersionSaveError("That version could not be restored.");
        });
    },
    [accountId, activeStudyTitle, refreshVersionEntries, session],
  );

  const openVersionHistory = useCallback(() => {
    const snapshot = captureLiveSnapshot();
    if (!snapshot || !session) return;
    setAuditTrailOpen(false);
    setLiveSnapshot(snapshot);
    setSelectedVersionId(CURRENT_VERSION_ID);
    setVersionHistoryOpen(true);
    void refreshVersionEntries();
  }, [captureLiveSnapshot, refreshVersionEntries, session]);

  const closeVersionHistory = useCallback(() => {
    setVersionHistoryOpen(false);
    setSelectedVersionId(CURRENT_VERSION_ID);
    setLiveSnapshot(null);
  }, []);

  const refreshAuditTrail = useCallback(async () => {
    if (!accountId || !session) return [];
    const events = await listTranscriptAuditEvents(accountId, session.id);
    setAuditEvents(events);
    return events;
  }, [accountId, session]);

  const openAuditTrail = useCallback(() => {
    if (!accountId || !session) return;
    closeVersionHistory();
    setAuditTrailOpen(true);
    setAuditTrailLoading(true);
    setAuditTrailError(null);
    void refreshAuditTrail()
      .catch((error) => {
        console.error("Could not load transcript audit events", error);
        setAuditTrailError("The audit trail could not be loaded.");
      })
      .finally(() => setAuditTrailLoading(false));
  }, [accountId, closeVersionHistory, refreshAuditTrail, session]);

  const closeAuditTrail = useCallback(() => {
    setAuditTrailOpen(false);
    setAuditTrailError(null);
  }, []);

  const downloadAuditReceipt = useCallback(async () => {
    if (!accountId || !session) {
      throw new Error("An active transcript is required");
    }
    const events = await listTranscriptAuditEvents(accountId, session.id);
    const generatedAt = new Date().toISOString();
    const receiptId = crypto.randomUUID();
    const receipt = buildAuditReceipt(
      {
        id: session.id,
        projectId: session.projectId ?? UNSORTED_PROJECT_ID,
        title: workspace?.docTitle ?? session.title,
        fileName: session.fileName,
        version: session.currentVersion,
        provenance: session.studySetupSnapshot,
      },
      events,
      { receiptId, generatedAt },
    );
    const contents = serializeAuditReceipt(receipt);
    const payloadSha256 = await sha256Hex(contents);
    if (!payloadSha256) {
      throw new Error("A secure audit fingerprint could not be created");
    }
    const fileName = auditReceiptFileName(receipt.transcript.title);
    const event: AuditEvent = {
      id: crypto.randomUUID(),
      projectId: receipt.transcript.projectId,
      transcriptId: session.id,
      action: "audit.receipt.downloaded",
      actor: {
        type: "user",
        id: user?.id,
        name: user?.email ?? undefined,
      },
      after: {
        receiptId,
        fileName,
        payloadSha256,
      },
      metadata: {
        receiptId,
        fileName,
        format: "json",
        payloadSha256,
        eventCount: events.length,
        provenance: session.studySetupSnapshot,
      },
      createdAt: generatedAt,
    };
    await appendAuditEvent(accountId, event);
    setAuditEvents([...events, event]);
    downloadTextFile(contents, fileName, "application/json;charset=utf-8");
  }, [accountId, session, user?.email, user?.id, workspace?.docTitle]);

  const handleSelectVersion = useCallback((id: string) => {
    setSelectedVersionId(id);
  }, []);

  const saveVersionCheckpoint = useCallback(
    (snapshot: LiveVersionSnapshot, label: string): Promise<number | null> => {
      if (!accountId || !session) return Promise.resolve(null);
      const account = accountId;
      const transcript = session;

      const save = (versionSaveQueueRef.current ?? Promise.resolve()).then(
        async () => {
          setVersionSaveError(null);
          const stored = await listTranscriptVersions(account, transcript.id);
          const latest = stored.reduce<TranscriptVersion | null>(
            (current, version) =>
              !current || version.version > current.version ? version : current,
            null,
          );
          if (
            latest &&
            snapshotFingerprint(latest) === snapshotFingerprint(snapshot)
          ) {
            return latest.version;
          }

          const nextVersion =
            Math.max(0, ...stored.map((entry) => entry.version)) + 1;
          const version: TranscriptVersion = {
            id: `${transcript.id}:${nextVersion}`,
            transcriptId: transcript.id,
            version: nextVersion,
            label,
            title: snapshot.title,
            turns: structuredClone(snapshot.turns),
            speakers: structuredClone(snapshot.speakers),
            cleaningState: snapshot.cleaningState
              ? structuredClone(snapshot.cleaningState)
              : undefined,
            appliedDefinitions: [
              ...(snapshot.appliedDefinitions ??
                transcript.appliedDefinitions ??
                []),
            ],
            contextDocumentIds: [
              ...(snapshot.contextDocumentIds ??
                transcript.contextDocumentIds ??
                []),
            ],
            studySetupSnapshotVersion:
              snapshot.studySetupSnapshotVersion ??
              transcript.studySetupSnapshotVersion,
            studySetupSnapshot: snapshot.studySetupSnapshot
              ? structuredClone(snapshot.studySetupSnapshot)
              : transcript.studySetupSnapshot,
            createdAt: new Date().toISOString(),
          };
          await saveTranscriptVersion(account, version);
          await appendAuditEvent(account, {
            id: crypto.randomUUID(),
            projectId: transcript.projectId ?? UNSORTED_PROJECT_ID,
            transcriptId: transcript.id,
            action: "version.created",
            actor: {
              type: "user",
              id: user?.id,
              name: user?.email ?? undefined,
            },
            after: { version: nextVersion, label },
            metadata: {
              version: nextVersion,
              label,
              provenance: version.studySetupSnapshot,
            },
            createdAt: version.createdAt,
          });
          setSession((current) =>
            current?.id === transcript.id
              ? { ...current, currentVersion: nextVersion }
              : current,
          );
          await refreshVersionEntries([...stored, version]);
          return nextVersion;
        },
      );

      const handledSave = save.catch((error: unknown) => {
        console.error("Failed to save transcript version checkpoint", error);
        setVersionSaveError(
          "This version could not be saved. Your transcript changes are still available.",
        );
        return null;
      });
      versionSaveQueueRef.current = handledSave;
      return handledSave;
    },
    [accountId, refreshVersionEntries, session, user?.email, user?.id],
  );

  const handleCreateVersion = useCallback(async () => {
    if (versionBusy) return;
    const snapshot = captureLiveSnapshot();
    if (!snapshot) return;
    setVersionBusy(true);
    try {
      await saveVersionCheckpoint(snapshot, "Manual save");
      setSelectedVersionId(CURRENT_VERSION_ID);
    } finally {
      setVersionBusy(false);
    }
  }, [captureLiveSnapshot, saveVersionCheckpoint, versionBusy]);
  const saveVersionCheckpointRef = useRef<typeof saveVersionCheckpoint | null>(
    null,
  );
  useEffect(() => {
    saveVersionCheckpointRef.current = saveVersionCheckpoint;
  }, [saveVersionCheckpoint]);

  const handleRestoreVersion = useCallback(() => {
    if (selectedVersionId === CURRENT_VERSION_ID) {
      closeVersionHistory();
      return;
    }
    const selected = savedVersions.find(
      (version) => version.id === selectedVersionId,
    );
    if (!selected) return;
    const restored: LiveVersionSnapshot = {
      turns: selected.turns,
      speakers: selected.speakers,
      title: selected.title ?? session?.title ?? "Transcript",
      cleaningState: selected.cleaningState,
      appliedDefinitions: selected.appliedDefinitions,
      contextDocumentIds: selected.contextDocumentIds,
      studySetupSnapshotVersion: selected.studySetupSnapshotVersion,
      studySetupSnapshot: selected.studySetupSnapshot,
    };
    applySnapshotToSession(restored);
    setLiveSnapshot(null);
    setVersionHistoryOpen(false);
    setSelectedVersionId(CURRENT_VERSION_ID);
    void saveVersionCheckpoint(restored, "Restored version");
  }, [
    applySnapshotToSession,
    closeVersionHistory,
    savedVersions,
    saveVersionCheckpoint,
    selectedVersionId,
    session?.title,
  ]);

  useEffect(() => {
    lastWorkspaceFingerprintRef.current = null;
    previousWorkspaceRef.current = null;
    latestVersionSnapshotRef.current = null;
  }, [session?.id, versionHistoryOpen]);

  useEffect(() => {
    if (!workspace || !session || versionHistoryOpen) return;
    const snapshot = workspaceSnapshot(workspace, session);
    const fingerprint = snapshotFingerprint(snapshot);
    latestVersionSnapshotRef.current = snapshot;

    if (lastWorkspaceFingerprintRef.current === null) {
      lastWorkspaceFingerprintRef.current = fingerprint;
      previousWorkspaceRef.current = workspace;
      void saveVersionCheckpointRef.current?.(snapshot, "Initial version");
      return;
    }
    if (lastWorkspaceFingerprintRef.current === fingerprint) return;

    const previous = previousWorkspaceRef.current;
    lastWorkspaceFingerprintRef.current = fingerprint;
    previousWorkspaceRef.current = workspace;

    const totalSuggestions = Object.values(workspace.totals).reduce(
      (sum, total) => sum + total,
      0,
    );
    const appliedSuggestions = Object.values(workspace.counts).reduce(
      (sum, count) => sum + count,
      0,
    );
    const previousApplied = previous
      ? Object.values(previous.counts).reduce((sum, count) => sum + count, 0)
      : null;
    const milestone =
      totalSuggestions > 0 &&
      appliedSuggestions === totalSuggestions &&
      previousApplied !== appliedSuggestions
        ? "Accepted all fixes"
        : previousApplied === totalSuggestions && appliedSuggestions === 0
          ? "Undid all fixes"
          : null;

    if (milestone) {
      void saveVersionCheckpointRef.current?.(snapshot, milestone);
      return;
    }

    const timer = setTimeout(() => {
      const latest = latestVersionSnapshotRef.current;
      if (latest) {
        void saveVersionCheckpointRef.current?.(latest, "Autosaved changes");
      }
    }, VERSION_IDLE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [session, versionHistoryOpen, workspace]);

  useEffect(() => {
    if (versionHistoryOpen || !session) return;
    const interval = setInterval(() => {
      const latest = latestVersionSnapshotRef.current;
      if (latest) {
        void saveVersionCheckpointRef.current?.(latest, "Autosaved changes");
      }
    }, VERSION_CONTINUOUS_DELAY_MS);
    return () => clearInterval(interval);
  }, [session, versionHistoryOpen]);

  useEffect(() => {
    if (!versionHistoryOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeVersionHistory();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closeVersionHistory, versionHistoryOpen]);

  useEffect(() => {
    if (!auditTrailOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeAuditTrail();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [auditTrailOpen, closeAuditTrail]);

  if (!accountId || loadedAccountId !== accountId) {
    return (
      <div className="bg-background-soft flex h-dvh items-center justify-center">
        <p className="text-body-sm text-text-secondary">Loading workspace…</p>
      </div>
    );
  }

  return (
    <div className="bg-background-soft flex h-dvh flex-col overflow-hidden">
      <TSInAppNav
        variant={isSettingsPage || !hasActiveTranscript ? "upload" : "clean"}
        fileName={
          isSettingsPage ? undefined : (activeFileName ?? session?.fileName)
        }
        location={
          isSettingsPage
            ? undefined
            : {
                folders: studies.map((study) => ({
                  id: study.id,
                  label: study.title,
                })),
                folderId: activeStudyId,
                folderLabel: activeStudyTitle,
                onFolderSelect: (studyId) => {
                  void handleLocationFolderSelect(studyId);
                },
                transcripts: transcripts.map((transcript) => ({
                  id: transcript.id,
                  label: transcript.fileName,
                  readiness: transcript.readiness,
                })),
                transcriptId: session?.id,
                transcriptLabel:
                  activeFileName ?? session?.fileName ?? "Transcript",
                onTranscriptSelect: handleLocationTranscriptSelect,
              }
        }
        onExport={async () => {
          if (versionHistoryOpen && selectedVersionId !== CURRENT_VERSION_ID) {
            editorRef.current?.openExport({
              version: editorSession?.currentVersion,
            });
            return;
          }
          const snapshot = captureLiveSnapshot();
          const version = snapshot
            ? await saveVersionCheckpoint(snapshot, "Before export")
            : session?.currentVersion;
          if (snapshot && version === null) return;
          editorRef.current?.openExport({ version: version ?? undefined });
        }}
        onMoveTranscript={
          hasActiveTranscript ? () => setMoveDialogOpen(true) : undefined
        }
        versionHistoryOpen={versionHistoryOpen}
        onVersionHistoryOpenChange={(open) => {
          if (open) openVersionHistory();
          else closeVersionHistory();
        }}
        auditTrailOpen={auditTrailOpen}
        onAuditTrailOpenChange={(open) => {
          if (open) openAuditTrail();
          else closeAuditTrail();
        }}
        showRestoreVersion={
          versionHistoryOpen && selectedVersionId !== CURRENT_VERSION_ID
        }
        onRestoreVersion={handleRestoreVersion}
        versionHistoryLabel={versionHistoryLabel}
      />
      {restoreNotice ? (
        <RestoreVersionToast
          locationLabel={restoreNotice}
          onViewHistory={() => {
            dismissRestoreNotice();
            openVersionHistory();
          }}
          onDismiss={dismissRestoreNotice}
        />
      ) : null}

      <div
        ref={appRef}
        className="relative flex min-h-0 flex-1 overflow-hidden"
      >
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {isDefinitions ? (
            <>
              <StudyScopeBar
                studyTitle={activeStudyTitle}
                transcriptId={session?.id}
                studyId={
                  activeStudyId === UNSORTED_PROJECT_ID
                    ? undefined
                    : activeStudyId
                }
              />
              <DefinitionsBody
                key={activeStudyId}
                accountId={accountId}
                projectId={activeStudyId}
                studyTitle={activeStudyTitle}
              />
            </>
          ) : isSources ? (
            <>
              <StudyScopeBar
                studyTitle={activeStudyTitle}
                transcriptId={session?.id}
                studyId={
                  activeStudyId === UNSORTED_PROJECT_ID
                    ? undefined
                    : activeStudyId
                }
              />
              <SourcesBody
                key={activeStudyId}
                accountId={accountId}
                projectId={activeStudyId}
                studyTitle={activeStudyTitle}
              />
            </>
          ) : isDictionary ? (
            <>
              <StudyScopeBar
                studyTitle={activeStudyTitle}
                transcriptId={session?.id}
                studyId={
                  activeStudyId === UNSORTED_PROJECT_ID
                    ? undefined
                    : activeStudyId
                }
              />
              <DictionaryBody
                key={activeStudyId}
                accountId={accountId}
                projectId={activeStudyId}
                studyTitle={activeStudyTitle}
                onDictionaryChange={handleStudyDictionaryChange}
              />
            </>
          ) : upload.busy ? (
            <div className="bg-background-white p-s flex min-h-0 flex-1 flex-col">
              <TranscriptProcessingProgress
                message={upload.progressMessage}
              />
            </div>
          ) : editorSession ? (
            <TranscriptEditor
              key={`${session?.id}:${selectedVersionId}:${studySetupRevision}`}
              ref={editorRef}
              chrome={false}
              session={editorSession}
              authUser={user}
              user={{ email: user.email }}
              mediaKind={session?.fileKind ?? "text"}
              ruleChecks={checkResults}
              contextSourceNames={appliedContextDocuments.map(
                (document) => document.fileName,
              )}
              setupUpdateAvailable={setupUpdateAvailable}
              setupUpdateBusy={studySetupBusy}
              setupUpdateLabel={
                isHomeTranscript
                  ? "Global setup updated"
                  : "Study setup updated"
              }
              onApplySetupUpdate={() => void handleSyncStudySetup()}
              studyId={
                isHomeTranscript
                  ? undefined
                  : (session?.projectId ?? activeStudyId)
              }
              storageAccountId={accountId}
              readOnly={versionHistoryOpen}
              versionDiff={versionDiff}
              onWorkspaceChange={
                versionHistoryOpen ? undefined : handleWorkspaceChange
              }
              onClipboardExport={async (details) => {
                if (!accountId || !session) return;
                const ruleSummary = summarizeRuleChecks(checkResults);
                await appendAuditEvent(accountId, {
                  id: crypto.randomUUID(),
                  projectId: session.projectId ?? UNSORTED_PROJECT_ID,
                  transcriptId: session.id,
                  action: "export.copied",
                  actor: {
                    type: "user",
                    id: user?.id,
                    name: user?.email ?? undefined,
                  },
                  after: {
                    destination: details.destination,
                    exportId: details.exportId,
                    format: details.format,
                    payloadSha256: details.payloadSha256,
                  },
                  metadata: {
                    destination: details.destination,
                    exportId: details.exportId,
                    format: details.format,
                    payloadSha256: details.payloadSha256,
                    proceedAnyway: details.proceedAnyway,
                    unresolvedCriticalRules: details.unresolvedCriticalRules,
                    unresolvedPersonalInfo: details.unresolvedPersonalInfo,
                    personalInfo: details.personalInfo,
                    version: details.version,
                    ruleSummary,
                    contextSourceCount: appliedContextDocuments.length,
                    provenance:
                      details.studySnapshot ?? session.studySetupSnapshot,
                  },
                  createdAt: new Date().toISOString(),
                });
              }}
              onDownloadExport={async (details) => {
                if (!accountId || !session) return;
                const ruleSummary = summarizeRuleChecks(checkResults);
                await appendAuditEvent(accountId, {
                  id: crypto.randomUUID(),
                  projectId: session.projectId ?? UNSORTED_PROJECT_ID,
                  transcriptId: session.id,
                  action: "export.downloaded",
                  actor: {
                    type: "user",
                    id: user?.id,
                    name: user?.email ?? undefined,
                  },
                  after: {
                    destination: details.destination,
                    exportId: details.exportId,
                    fileName: details.fileName,
                    format: details.format,
                    payloadSha256: details.payloadSha256,
                  },
                  metadata: {
                    destination: details.destination,
                    exportId: details.exportId,
                    fileName: details.fileName,
                    format: details.format,
                    payloadSha256: details.payloadSha256,
                    version: details.version,
                    ruleSummary,
                    contextSourceCount: appliedContextDocuments.length,
                    provenance:
                      details.studySnapshot ?? session.studySetupSnapshot,
                  },
                  createdAt: new Date().toISOString(),
                });
              }}
            />
          ) : (
            <UploadNuxBody
              upload={upload}
              step={nuxStep}
              onStepChange={setNuxStep}
              onTranscriptQueued={queueTranscript}
              onUploadComplete={handleUploadComplete}
            />
          )}
        </main>

        {versionHistoryOpen && hasActiveTranscript ? (
          <VersionHistorySidebar
            versions={versionEntries}
            selectedId={selectedVersionId}
            onSelect={handleSelectVersion}
            onCreate={() => void handleCreateVersion()}
            createDisabled={versionBusy}
            error={versionSaveError}
          />
        ) : null}

        {auditTrailOpen && hasActiveTranscript ? (
          <AuditTrailSidebar
            events={auditEvents}
            loading={auditTrailLoading}
            error={auditTrailError}
            onDownloadReceipt={downloadAuditReceipt}
          />
        ) : null}
      </div>
      <MoveTranscriptDialog
        key={`${session?.id ?? "none"}:${moveDialogOpen ? "open" : "closed"}`}
        open={moveDialogOpen && Boolean(session)}
        transcriptTitle={session?.fileName ?? ""}
        currentProjectId={session?.projectId ?? UNSORTED_PROJECT_ID}
        currentLocation={
          session?.projectId === UNSORTED_PROJECT_ID
            ? "Home"
            : (studies.find((study) => study.id === session?.projectId)
                ?.title ?? activeStudyTitle)
        }
        studies={studies}
        moving={moveBusy}
        error={versionSaveError}
        onCancel={() => setMoveDialogOpen(false)}
        onMove={(destinationProjectId) => {
          if (!accountId || !user || !session) return;
          setMoveBusy(true);
          setVersionSaveError(null);
          void workspaceSavePromiseRef.current
            .then(() =>
              moveLibraryTranscript({
                accountId,
                transcriptId: session.id,
                destinationProjectId,
                user,
              }),
            )
            .then(async () => {
              const stored = await loadCleaningSessionById(
                accountId,
                session.id,
              );
              if (!stored) return;
              setSession(stored);
              setActiveStudyId(destinationProjectId);
              saveActiveStudyId(accountId, destinationProjectId);
              setTranscripts(
                await loadDeviceTranscriptList(accountId, destinationProjectId),
              );
              setWorkspace(null);
              setStudySetupRevision((revision) => revision + 1);
              setMoveDialogOpen(false);
            })
            .catch(() => setVersionSaveError("Could not move that transcript."))
            .finally(() => setMoveBusy(false));
        }}
      />
    </div>
  );
}
