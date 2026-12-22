import {
  applyDetectionToTurns,
  redactionToggleMaps,
} from "./build-segmented-turns";
import { loadDictionaryForProject } from "./dictionary-store";
import { fileKindFromName } from "./file-types";
import { parseTranscriptFile } from "./parse-transcript";
import {
  appliedDefinitionVersions,
  isHomeProject,
  resolveDefinitionInheritance,
  type ContextDocument,
  type Definition,
} from "./project-models";
import {
  getProject,
  listContextDocuments,
  listDefinitions,
} from "./project-store";
import { readTranscriptText } from "./read-transcript-text";
import { saveCleaningSession } from "./session-store";
import { buildStudySetupSnapshot } from "./study-provenance";
import type { CleaningSession } from "./types";

function makeSessionId() {
  return crypto.randomUUID();
}

type TranscriptPipelineContext = {
  definitions: Definition[];
  sources: ContextDocument[];
  projectTitle: string;
};

async function loadTranscriptPipelineContext(
  accountId: string,
  projectId: string,
  transcriptId: string,
): Promise<TranscriptPipelineContext> {
  const [storedDefinitions, storedSources, project] = await Promise.all([
    listDefinitions(accountId),
    isHomeProject(projectId)
      ? Promise.resolve([])
      : listContextDocuments(accountId, projectId),
    getProject(accountId, projectId),
  ]);
  return {
    definitions: resolveDefinitionInheritance(
      storedDefinitions,
      projectId,
      transcriptId,
    ),
    sources: storedSources.filter((source) => source.included),
    projectTitle: isHomeProject(projectId)
      ? "Home"
      : project?.title.trim() || "Untitled Study",
  };
}

async function buildTextSession(
  file: File,
  accountId: string,
  projectId: string,
  onProgress?: (message: string) => void,
): Promise<CleaningSession> {
  onProgress?.("Reading transcript…");
  const text = await readTranscriptText(file);
  const parsed = parseTranscriptFile(text, file.name);
  const sessionId = makeSessionId();
  onProgress?.("Loading rules and source context…");
  const pipelineContext = await loadTranscriptPipelineContext(
    accountId,
    projectId,
    sessionId,
  );
  onProgress?.("Detecting and protecting personal information…");
  const dictionary = loadDictionaryForProject(accountId, projectId);
  const turns = applyDetectionToTurns(parsed.turns, dictionary);
  const cleaningState = {
    ...redactionToggleMaps(turns),
    dictionary,
  };
  const appliedDefinitions = appliedDefinitionVersions(
    pipelineContext.definitions,
  );
  const studySetupSnapshot = await buildStudySetupSnapshot(
    accountId,
    projectId,
    pipelineContext.sources,
    dictionary,
    pipelineContext.definitions,
    pipelineContext.projectTitle,
  );
  onProgress?.("Applying corrections…");
  onProgress?.("Finalizing transcript…");

  const createdAt = new Date().toISOString();
  return {
    id: sessionId,
    projectId,
    title: parsed.title,
    fileName: file.name,
    fileKind: "text",
    originalTurns: structuredClone(turns),
    turns,
    speakers: parsed.speakers,
    duration: parsed.duration,
    origin: { source: "device", importedAt: createdAt },
    cleaningState,
    appliedDefinitions,
    contextDocumentIds: isHomeProject(projectId)
      ? []
      : pipelineContext.sources.map((source) => source.id),
    studySetupSnapshotVersion: 3,
    studySetupSnapshot,
    currentVersion: 1,
    status: "draft",
    createdAt,
  };
}

export type UploadProcessResult =
  { ok: true; sessionId: string } | { ok: false; error: string };

export async function processUploadedFile(
  file: File,
  accountId: string,
  projectId: string,
  onProgress?: (message: string) => void,
): Promise<UploadProcessResult> {
  const kind = fileKindFromName(file.name);
  if (!kind) {
    return {
      ok: false,
      error:
        "Unsupported file type. Upload a text transcript (.txt, .srt, .vtt, .json, or .docx). Older .doc files need to be saved as .docx first.",
    };
  }

  try {
    onProgress?.("Reading transcript…");

    const session = await buildTextSession(
      file,
      accountId,
      projectId,
      onProgress,
    );

    await saveCleaningSession(accountId, session);
    return { ok: true, sessionId: session.id };
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Could not process that file. Try a different export.";

    return { ok: false, error: message };
  }
}
