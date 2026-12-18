"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  loadStudyDictionary,
  loadWorkspaceDictionary,
} from "@/lib/transcript/dictionary-store";
import {
  cleaningSessionFromProjectTranscript,
  contextDocumentsFromStudySnapshot,
  definitionsFromStudySnapshot,
  UNSORTED_PROJECT_ID,
  resolveDefinitionInheritance,
  type ProjectTranscript,
  type ShieldProject,
} from "@/lib/transcript/project-models";
import {
  ensureUnsortedProject,
  getProject,
  listAllProjectTranscripts,
  listContextDocuments,
  listDefinitions,
  listProjects,
} from "@/lib/transcript/project-store";
import { migrateHomeAndStudies } from "@/lib/transcript/home-studies-migration";
import { summarizeStoredTranscriptReadiness } from "@/lib/transcript/readiness";
import { evaluateDefinitions } from "@/lib/transcript/static-checks";
import type { TranscriptLibraryItem } from "./transcript-library-row";

type LibraryData = {
  loading: boolean;
  error: string | null;
  studies: ShieldProject[];
  activeStudy: ShieldProject | null;
  transcripts: TranscriptLibraryItem[];
  transcriptsByStudy: Record<string, TranscriptLibraryItem[]>;
  ruleCount: number;
  sourceCount: number;
  dictionaryCount: number;
};

function toLibraryItem(transcript: ProjectTranscript): TranscriptLibraryItem {
  const session = cleaningSessionFromProjectTranscript(transcript);
  return {
    id: transcript.id,
    fileName: transcript.fileName,
    updatedAt: transcript.updatedAt,
    source: transcript.origin?.source ?? "device",
    readiness: summarizeStoredTranscriptReadiness(
      transcript.turns,
      transcript.cleaningState,
      evaluateDefinitions(
        definitionsFromStudySnapshot(transcript.studySetupSnapshot),
        session,
        contextDocumentsFromStudySnapshot(
          transcript.studySetupSnapshot,
          transcript.projectId,
        ),
      ),
    ),
  };
}

export function useLibraryData(accountId: string, studyId?: string) {
  const requestIdRef = useRef(0);
  const [data, setData] = useState<LibraryData>({
    loading: true,
    error: null,
    studies: [],
    activeStudy: null,
    transcripts: [],
    transcriptsByStudy: {},
    ruleCount: 0,
    sourceCount: 0,
    dictionaryCount: 0,
  });

  const refresh = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setData((current) => ({ ...current, loading: true, error: null }));
    try {
      await migrateHomeAndStudies(accountId);
      await ensureUnsortedProject(accountId);
      const [projects, allTranscripts, definitions, activeStudy] =
        await Promise.all([
          listProjects(accountId),
          listAllProjectTranscripts(accountId),
          listDefinitions(accountId),
          studyId ? getProject(accountId, studyId) : Promise.resolve(null),
        ]);
      const studies = projects.filter(
        (project) => project.id !== UNSORTED_PROJECT_ID,
      );
      const projectId = studyId ?? UNSORTED_PROJECT_ID;
      const transcriptItems = allTranscripts.map(toLibraryItem);
      const transcriptsByStudy = transcriptItems.reduce<
        Record<string, TranscriptLibraryItem[]>
      >((groups, transcript, index) => {
        const owner = allTranscripts[index]?.projectId ?? UNSORTED_PROJECT_ID;
        groups[owner] = [...(groups[owner] ?? []), transcript];
        return groups;
      }, {});
      const [sources] = await Promise.all([
        studyId
          ? listContextDocuments(accountId, studyId)
          : Promise.resolve([]),
      ]);
      const dictionary = studyId
        ? loadStudyDictionary(accountId, studyId)
        : loadWorkspaceDictionary(accountId);

      if (requestId !== requestIdRef.current) return;
      setData({
        loading: false,
        error: null,
        studies,
        activeStudy,
        transcripts: transcriptsByStudy[projectId] ?? [],
        transcriptsByStudy,
        ruleCount: resolveDefinitionInheritance(definitions, projectId, "")
          .length,
        sourceCount: sources.length,
        dictionaryCount: dictionary.filter((entry) => entry.enabled).length,
      });
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      console.error("Could not load Shield library", error);
      setData((current) => ({
        ...current,
        loading: false,
        error: "Could not load this library from the browser.",
      }));
    }
  }, [accountId, studyId]);

  useEffect(() => {
    queueMicrotask(() => void refresh());
    return () => {
      requestIdRef.current += 1;
    };
  }, [refresh]);

  return { ...data, refresh };
}
