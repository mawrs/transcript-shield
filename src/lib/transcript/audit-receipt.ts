import {
  transcriptLocationLabel,
  type AuditEvent,
  type StudySetupSnapshot,
  type TranscriptLocation,
} from "./project-models.ts";

export const AUDIT_RECEIPT_SCHEMA_VERSION = 2;

export type AuditReceiptTranscript = {
  id: string;
  projectId: string;
  title: string;
  fileName: string;
  version?: number;
  provenance?: StudySetupSnapshot;
};

export type AuditReceipt = {
  schemaVersion: typeof AUDIT_RECEIPT_SCHEMA_VERSION;
  receiptId: string;
  generatedAt: string;
  transcript: AuditReceiptTranscript;
  verification: {
    algorithm: "SHA-256";
    description: string;
  };
  studySnapshot?: StudySetupSnapshot;
  setup: {
    label: string;
    location?: TranscriptLocation;
  };
  events: AuditEvent[];
};

export function buildAuditReceipt(
  transcript: AuditReceiptTranscript,
  events: AuditEvent[],
  options: { receiptId: string; generatedAt: string },
): AuditReceipt {
  const clonedEvents = structuredClone(events);
  const snapshot = transcript.provenance
    ? structuredClone(transcript.provenance)
    : undefined;
  const location = snapshot?.version === 3 ? snapshot.location : undefined;
  return {
    schemaVersion: AUDIT_RECEIPT_SCHEMA_VERSION,
    receiptId: options.receiptId,
    generatedAt: options.generatedAt,
    transcript,
    verification: {
      algorithm: "SHA-256",
      description:
        "Export events contain the SHA-256 fingerprint of the exact downloaded or copied payload.",
    },
    studySnapshot: snapshot,
    setup: {
      label: location
        ? location.kind === "home"
          ? "Global setup"
          : transcriptLocationLabel(location)
        : "Legacy Study setup",
      location,
    },
    events: clonedEvents,
  };
}

export function serializeAuditReceipt(receipt: AuditReceipt): string {
  return `${JSON.stringify(receipt, null, 2)}\n`;
}

export function auditReceiptFileName(title: string): string {
  const base = title
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return `${base || "transcript"}-audit-receipt.json`;
}
