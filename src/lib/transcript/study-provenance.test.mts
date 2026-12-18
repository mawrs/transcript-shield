import assert from "node:assert/strict";
import test from "node:test";
import {
  buildStudySetupSnapshot,
  studySetupHasChanges,
} from "./study-provenance.ts";

const source = {
  id: "source-1",
  projectId: "study-1",
  fileName: "guide.txt",
  title: "Guide",
  kind: "discussion_guide" as const,
  mimeType: "text/plain",
  extractedText: "Interview guide",
  contentHash: "source-hash",
  extractionStatus: "complete" as const,
  included: true,
  createdAt: "2026-09-12T00:00:00.000Z",
  updatedAt: "2026-09-12T00:00:00.000Z",
};

test("builds v3 Home snapshots with Global setup and no Sources", async () => {
  const snapshot = await buildStudySetupSnapshot(
    "account-1",
    "unsorted",
    [source],
    [{ term: "Peridot", heard: "pair a dot", enabled: true }],
    [],
    "General",
  );

  if (snapshot.version !== 3) assert.fail("Expected a v3 snapshot");
  assert.deepEqual(snapshot.location, { kind: "home" });
  assert.deepEqual(snapshot.sources, []);
});

test("captures the Study title in v3 snapshots", async () => {
  const snapshot = await buildStudySetupSnapshot(
    "account-1",
    "study-1",
    [source],
    [],
    [],
    "  Checkout Study  ",
  );

  if (snapshot.version !== 3) assert.fail("Expected a v3 snapshot");
  assert.deepEqual(snapshot.location, {
    kind: "study",
    studyId: "study-1",
    studyTitle: "Checkout Study",
  });
  assert.equal(snapshot.sources.length, 1);
});

test("detects changes to pinned Study setup content", async () => {
  const dictionary = [{ term: "Peridot", heard: "pair a dot", enabled: true }];
  const rule = {
    id: "rule-1",
    scope: "project" as const,
    scopeId: "study-1",
    version: 1,
    title: "Keep product names",
    description: "Keep product names intact.",
    kind: "freeform" as const,
    severity: "advisory" as const,
    verificationMode: "human" as const,
    source: "manual" as const,
    examples: [],
    createdAt: "2026-09-12T00:00:00.000Z",
    updatedAt: "2026-09-12T00:00:00.000Z",
  };
  const snapshot = await buildStudySetupSnapshot(
    "account-1",
    "study-1",
    [source],
    dictionary,
    [rule],
    "Checkout Study",
  );

  assert.equal(
    studySetupHasChanges(snapshot, [source], dictionary, [rule]),
    false,
  );
  assert.equal(studySetupHasChanges(snapshot, [source], [], [rule]), true);
  assert.equal(
    studySetupHasChanges(snapshot, [source], dictionary, [
      { ...rule, version: 2 },
    ]),
    true,
  );
  assert.equal(
    studySetupHasChanges(
      snapshot,
      [{ ...source, contentHash: "updated-source-hash" }],
      dictionary,
      [rule],
    ),
    true,
  );
});
