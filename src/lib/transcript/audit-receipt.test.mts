import assert from "node:assert/strict";
import test from "node:test";
import {
  auditReceiptFileName,
  buildAuditReceipt,
  serializeAuditReceipt,
} from "./audit-receipt.ts";

test("builds a portable audit receipt with export fingerprints", () => {
  const event = {
    id: "event-1",
    projectId: "project-1",
    transcriptId: "transcript-1",
    action: "export.downloaded" as const,
    actor: { type: "user" as const, name: "person@example.com" },
    metadata: {
      format: "xml",
      payloadSha256: "abc123",
    },
    createdAt: "2026-08-27T15:00:00.000Z",
  };
  const receipt = buildAuditReceipt(
    {
      id: "transcript-1",
      projectId: "project-1",
      title: "Customer Interview",
      fileName: "customer-interview.txt",
      version: 3,
      provenance: {
        version: 2,
        sources: [
          {
            id: "source-1",
            title: "Research brief",
            kind: "research_brief",
            contentHash: "source-hash",
          },
        ],
        dictionary: { version: 2, contentHash: "dictionary-hash" },
        appliedRuleVersions: [{ definitionId: "rule-1", version: 4 }],
      },
    },
    [event],
    {
      receiptId: "receipt-1",
      generatedAt: "2026-08-27T15:01:00.000Z",
    },
  );

  assert.equal(receipt.schemaVersion, 2);
  assert.equal(receipt.events[0]?.metadata?.payloadSha256, "abc123");
  assert.equal(
    receipt.transcript.provenance?.dictionary.contentHash,
    "dictionary-hash",
  );
  assert.match(serializeAuditReceipt(receipt), /"algorithm": "SHA-256"/);
  assert.equal(
    auditReceiptFileName("Customer Interview"),
    "customer-interview-audit-receipt.json",
  );
});

test("uses a safe fallback audit receipt file name", () => {
  assert.equal(auditReceiptFileName("***"), "transcript-audit-receipt.json");
});

test("receipt exposes pinned provenance and setup events", () => {
  const provenance = {
    version: 2 as const,
    sources: [
      {
        id: "source-1",
        title: "Guide",
        kind: "discussion_guide" as const,
        contentHash: "source-hash",
      },
    ],
    dictionary: { version: 2, contentHash: "dictionary-hash" },
    appliedRuleVersions: [{ definitionId: "rule-1", version: 3 }],
  };
  const setupEvent = {
    id: "setup-1",
    projectId: "project-1",
    transcriptId: "transcript-1",
    action: "setup.migrated" as const,
    actor: { type: "system" as const, name: "Transcript Shield" },
    metadata: { provenance },
    createdAt: "2026-09-12T10:00:00.000Z",
  };
  const receipt = buildAuditReceipt(
    {
      id: "transcript-1",
      projectId: "project-1",
      title: "Interview",
      fileName: "interview.txt",
      provenance,
    },
    [setupEvent],
    {
      receiptId: "receipt-2",
      generatedAt: "2026-09-12T10:01:00.000Z",
    },
  );
  assert.equal(receipt.studySnapshot?.sources[0]?.contentHash, "source-hash");
  assert.deepEqual(receipt.events[0]?.metadata?.provenance, provenance);
});

test("labels v3 Home provenance as Global setup", () => {
  const receipt = buildAuditReceipt(
    {
      id: "transcript-home",
      projectId: "unsorted",
      title: "Interview",
      fileName: "interview.txt",
      provenance: {
        version: 3,
        location: { kind: "home" },
        sources: [],
        dictionary: { version: 1, contentHash: "dictionary-hash" },
        appliedRuleVersions: [],
      },
    },
    [],
    {
      receiptId: "receipt-home",
      generatedAt: "2026-09-12T10:01:00.000Z",
    },
  );

  assert.equal(receipt.setup.label, "Global setup");
  assert.deepEqual(receipt.setup.location, { kind: "home" });
});
