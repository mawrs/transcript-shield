"use client";

import type { ForwardRefExoticComponent, RefAttributes } from "react";
import type { User } from "@/lib/local-user";
import type {
  AppliedDefinitionVersion,
  CleaningState,
  StudySetupSnapshot,
} from "@/lib/transcript/project-models";
import type { SidebarFocus } from "@/lib/transcript/sidebar-focus";
import type { StaticCheckResult } from "@/lib/transcript/static-checks";
import type { ShieldSpeaker, ShieldTurn } from "@/lib/transcript/types";
import type { TranscriptVersionDiff } from "@/lib/transcript/version-diff";
import type {
  TranscriptWorkspaceHandle,
  TranscriptWorkspaceSnapshot,
} from "@/lib/transcript/workspace-api";
import TranscriptEditorImpl from "./transcript-editor.jsx";

export type ClipboardExportDetails = {
  destination: "clipboard";
  exportId: string;
  format: "xml";
  payloadSha256: string;
  proceedAnyway: boolean;
  unresolvedCriticalRules: number;
  unresolvedPersonalInfo: number;
  version?: number;
  personalInfo: { done: number; total: number };
  studySnapshot?: StudySetupSnapshot;
};

export type DownloadExportDetails = {
  destination: "download";
  exportId: string;
  format: "docx" | "txt" | "srt" | "csv" | "xml";
  fileName: string;
  payloadSha256: string;
  version?: number;
  studySnapshot?: StudySetupSnapshot;
};

export type TranscriptEditorProps = {
  embedded?: boolean;
  chrome?: boolean;
  session?: {
    id?: string;
    projectId?: string;
    title: string;
    turns: ShieldTurn[];
    speakers: Record<string, ShieldSpeaker>;
    duration: number;
    fileName?: string;
    currentVersion?: number;
    cleaningState?: CleaningState;
    studySetupSnapshot?: StudySetupSnapshot;
    appliedDefinitions?: AppliedDefinitionVersion[];
    contextDocumentIds?: string[];
  } | null;
  onBack?: (() => void) | null;
  user?: { email?: string | null } | null;
  authUser?: User | null;
  onLogin?: (() => void) | null;
  mediaUrl?: string | null;
  mediaFileName?: string | null;
  mediaKind?: "text" | "audio" | "video";
  sidebarFocus?: SidebarFocus | null;
  ruleChecks?: StaticCheckResult[];
  contextSourceNames?: string[];
  setupUpdateAvailable?: boolean;
  setupUpdateBusy?: boolean;
  setupUpdateLabel?: string;
  onApplySetupUpdate?: (() => void) | null;
  studyId?: string;
  storageAccountId?: string | null;
  readOnly?: boolean;
  versionDiff?: TranscriptVersionDiff | null;
  onWorkspaceChange?: (
    snapshot: TranscriptWorkspaceSnapshot & {
      editingSpeakerId?: string | null;
    },
  ) => void;
  /** Fired after a successful clipboard copy; resolve only after its audit is durable. */
  onClipboardExport?: (details: ClipboardExportDetails) => Promise<void>;
  /** Fired before a file is released; resolve only after its audit is durable. */
  onDownloadExport?: (details: DownloadExportDetails) => Promise<void>;
};

const TranscriptEditor = TranscriptEditorImpl as ForwardRefExoticComponent<
  TranscriptEditorProps & RefAttributes<TranscriptWorkspaceHandle>
>;

export default TranscriptEditor;
export type { TranscriptWorkspaceHandle, TranscriptWorkspaceSnapshot };
