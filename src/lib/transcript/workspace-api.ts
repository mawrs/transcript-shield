import type { PiiCategoryId, ShieldSpeaker, ShieldTurn } from "./types";
import type { ExportDownloadFormat } from "./export";
import type { WorkspaceDictionaryEntry } from "./workspace-dictionary";

export type TranscriptViewMode = "cleaned" | "original";

export type TranscriptWorkspaceSnapshot = {
  speakers: Record<string, ShieldSpeaker>;
  turns: ShieldTurn[];
  fillers: Record<string, boolean>;
  meanings: Record<string, boolean>;
  pii: Record<string, boolean>;
  piiCategoryProtection: Record<PiiCategoryId, boolean>;
  terms: Record<string, boolean>;
  dictionary: WorkspaceDictionaryEntry[];
  view: TranscriptViewMode;
  /** Applied actions retained for stored export metadata compatibility. */
  counts: { fill: number; meaning: number; pii: number; term: number };
  totals: { fill: number; meaning: number; pii: number; term: number };
  docTitle: string;
  duration: number;
};

export type TranscriptWorkspaceHandle = {
  download: (format: ExportDownloadFormat) => Promise<void>;
  openExport: (context?: { exportId?: string; version?: number }) => void;
  setView: (view: TranscriptViewMode) => void;
  saveSpeaker: (id: string, label: string, role: string) => void;
  setAllFillers: (value: boolean) => void;
  setAllMeanings: (value: boolean) => void;
  setAllPii: (value: boolean) => void;
  setAllTerms: (value: boolean) => void;
  addDictionaryTerm: (term: string, heard?: string) => void;
  removeDictionaryTerm: (term: string) => void;
};

export const DEVICE_TRANSCRIPTS_KEY = "shield:device-transcripts";
