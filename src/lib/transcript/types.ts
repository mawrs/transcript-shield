import type {
  AppliedDefinitionVersion,
  CleaningState,
  ProjectTranscriptStatus,
  StudySetupSnapshot,
} from "./project-models";

export type ManualCleanupTag =
  "filler" | "meaning" | "pii" | "sensitive" | "term" | "replace" | "remove";

export type ManualCleanupGroup = {
  part: "start" | "continuation";
  turnCount: number;
  original?: string;
};

export type TurnSegment =
  | { t: "txt"; v: string }
  | {
      t: "fill";
      id: string;
      v: string;
      replacement?: string;
      restoreSegments?: TurnSegment[];
      manualTag?: ManualCleanupTag;
      manualGroup?: ManualCleanupGroup;
    }
  | {
      t: "meaning";
      id: string;
      v: string;
      replacement?: string;
      restoreSegments?: TurnSegment[];
      manualTag?: ManualCleanupTag;
      manualGroup?: ManualCleanupGroup;
    }
  | {
      t: "pii";
      id: string;
      kind: PiiKind;
      v: string;
      replacement?: string;
      restoreSegments?: TurnSegment[];
      manualTag?: ManualCleanupTag;
      manualGroup?: ManualCleanupGroup;
    }
  | {
      t: "term";
      id: string;
      term: string;
      heard: string;
      v: string;
      restoreSegments?: TurnSegment[];
      manualTag?: ManualCleanupTag;
      manualGroup?: ManualCleanupGroup;
    };

export type CleanupSegment = Exclude<TurnSegment, { t: "txt" }>;

export type ToggleMap = Record<string, boolean>;

export type CleanupToggles = {
  fillers: ToggleMap;
  meanings: ToggleMap;
  pii: ToggleMap;
  terms: ToggleMap;
};

export type TurnWord = { v: string; s: number; e: number };

export interface ShieldTurn {
  id: string;
  sp: string;
  start: number;
  segs: TurnSegment[];
  words?: TurnWord[];
}

export interface ShieldSpeaker {
  label: string;
  role: string;
}

export type PiiKind =
  | "name"
  | "email"
  | "phone"
  | "ssn"
  | "tax_id"
  | "credit_card"
  | "bank_account"
  | "account_number"
  | "passport"
  | "drivers_license"
  | "date_of_birth"
  | "healthcare_number"
  | "medical_record_number"
  | "ip"
  | "mac_address"
  | "username"
  | "address"
  | "vehicle_id"
  | "precise_location"
  | "sensitive"
  | "other";

export type PiiCategoryId =
  | "names"
  | "emails"
  | "phones"
  | "addresses"
  | "birth_dates"
  | "government_ids"
  | "financial"
  | "healthcare"
  | "online_identifiers"
  | "vehicle_identifiers"
  | "precise_locations";

export interface RedactionSpan {
  id: string;
  type: "filler" | "meaning" | "pii" | "term";
  kind?: PiiKind;
  original: string;
  charStart: number;
  charEnd: number;
  enabled: boolean;
  replacement?: string;
  heard?: string;
}

export type FileKind = "text" | "audio" | "video";

export interface CleaningSession {
  id: string;
  projectId?: string;
  title: string;
  fileName: string;
  fileKind: FileKind;
  originalTurns?: ShieldTurn[];
  turns: ShieldTurn[];
  speakers: Record<string, ShieldSpeaker>;
  duration: number;
  mediaKey?: string;
  mediaMimeType?: string;
  cleaningState?: CleaningState;
  appliedDefinitions?: AppliedDefinitionVersion[];
  contextDocumentIds?: string[];
  studySetupSnapshotVersion?: 1 | 2 | 3;
  studySetupSnapshot?: StudySetupSnapshot;
  currentVersion?: number;
  status?: ProjectTranscriptStatus;
  createdAt?: string;
}

export const SESSION_STORAGE_KEY = "shield:cleaning-session";
