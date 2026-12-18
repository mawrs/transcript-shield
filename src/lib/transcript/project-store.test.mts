import assert from "node:assert/strict";
import { test } from "node:test";
import type { Definition } from "./project-models";
import type { CleaningSession } from "./types";

const modelsModule = "./project-models.ts";
const models = await import(modelsModule);

test("resolves the latest applicable definition versions", () => {
  const base = {
    title: "Preserve hedges",
    description: "Keep uncertainty markers",
    kind: "preserve_hedges" as const,
    verificationMode: "text" as const,
    severity: "critical" as const,
    source: "manual" as const,
    examples: [],
    createdAt: "2026-07-27T00:00:00.000Z",
    updatedAt: "2026-07-27T00:00:00.000Z",
  };
  const resolved = models.resolveDefinitionInheritance(
    [
      {
        ...base,
        id: "global",
        version: 1,
        scope: "workspace",
        scopeId: null,
      },
      {
        ...base,
        id: "project",
        version: 1,
        scope: "project",
        scopeId: "p1",
      },
      {
        ...base,
        id: "project",
        version: 2,
        scope: "project",
        scopeId: "p1",
      },
      {
        ...base,
        id: "other-project",
        version: 1,
        scope: "project",
        scopeId: "p2",
      },
      {
        ...base,
        id: "transcript",
        version: 1,
        scope: "transcript",
        scopeId: "t1",
      },
    ],
    "p1",
    "t1",
  );

  assert.deepEqual(
    resolved.map(({ id, version }: Definition) => [id, version]),
    [
      ["project", 2],
      ["transcript", 1],
    ],
  );
});

test("keeps Global and Study rules location-exclusive", () => {
  const base = {
    title: "Rule",
    description: "Description",
    kind: "freeform" as const,
    verificationMode: "human" as const,
    severity: "advisory" as const,
    source: "manual" as const,
    examples: [],
    createdAt: "2026-07-27T00:00:00.000Z",
    updatedAt: "2026-07-27T00:00:00.000Z",
  };
  const definitions = [
    {
      ...base,
      id: "workspace",
      version: 1,
      scope: "workspace",
      scopeId: null,
    },
    {
      ...base,
      id: "study-a",
      version: 1,
      scope: "project",
      scopeId: "a",
    },
    {
      ...base,
      id: "study-b",
      version: 1,
      scope: "project",
      scopeId: "b",
    },
  ] satisfies Definition[];
  const studyRules = models.resolveDefinitionInheritance(definitions, "a", "");
  const homeRules = models.resolveDefinitionInheritance(
    definitions,
    models.UNSORTED_PROJECT_ID,
    "",
  );

  assert.deepEqual(
    studyRules.map(({ id }: Definition) => id),
    ["study-a"],
  );
  assert.deepEqual(
    homeRules.map(({ id }: Definition) => id),
    ["workspace"],
  );
});

test("resolves exact definition versions for transcript snapshots", () => {
  const base = {
    id: "rule",
    title: "Rule",
    description: "Description",
    scope: "project" as const,
    scopeId: "study",
    kind: "freeform" as const,
    verificationMode: "human" as const,
    severity: "advisory" as const,
    source: "manual" as const,
    examples: [],
    createdAt: "2026-07-27T00:00:00.000Z",
    updatedAt: "2026-07-27T00:00:00.000Z",
  };
  const snapshot = models.resolveAppliedDefinitionSnapshot(
    [
      { ...base, version: 1 },
      { ...base, version: 2, archivedAt: "2026-07-28T00:00:00.000Z" },
    ],
    [{ definitionId: "rule", version: 1 }],
  );

  assert.deepEqual(
    snapshot.map(({ id, version }: Definition) => [id, version]),
    [["rule", 1]],
  );
});

test("keeps inheritance on the latest version after a scope change", () => {
  const base = {
    id: "rule",
    title: "Rule",
    description: "Description",
    kind: "freeform" as const,
    verificationMode: "human" as const,
    severity: "advisory" as const,
    source: "manual" as const,
    examples: [],
    createdAt: "2026-07-27T00:00:00.000Z",
    updatedAt: "2026-07-27T00:00:00.000Z",
  };
  const resolved = models.resolveDefinitionInheritance(
    [
      {
        ...base,
        version: 1,
        scope: "project",
        scopeId: "study-a",
      },
      {
        ...base,
        version: 2,
        scope: "workspace",
        scopeId: null,
      },
    ],
    "study-b",
    "transcript",
  );

  assert.deepEqual(
    resolved.map(({ id, version }: Definition) => [id, version]),
    [],
  );
});

test("uses legacy dictionary display semantics without mutating history", () => {
  const legacy: Definition = {
    id: "terms",
    version: 3,
    title: "Approved terms are unchanged",
    description:
      "Domain terms from the project glossary keep their intended spelling and meaning; close substitutes do not replace them.",
    scope: "project",
    scopeId: "study",
    kind: "preserve_terms",
    verificationMode: "text",
    severity: "advisory",
    source: "manual",
    examples: [],
    createdAt: "2026-07-27T00:00:00.000Z",
    updatedAt: "2026-07-27T00:00:00.000Z",
  };

  const normalized = models.definitionDisplaySemantics(legacy);
  assert.equal(normalized.title, "Dictionary terms stay correct");
  assert.match(normalized.description, /enabled canonical terms/);
  assert.equal(normalized.version, 3);
  assert.equal(legacy.title, "Approved terms are unchanged");

  const customized = models.definitionDisplaySemantics({
    ...legacy,
    description: "Keep the client's approved wording.",
  });
  assert.equal(customized.title, legacy.title);
  assert.equal(customized.description, "Keep the client's approved wording.");
});

test("normalizes legacy custom rules to manual review", () => {
  const custom: Definition = {
    id: "custom",
    version: 1,
    title: "Keep the tone warm",
    description: "Review the transcript tone.",
    scope: "project",
    scopeId: "study",
    kind: "freeform",
    verificationMode: "text",
    severity: "advisory",
    source: "manual",
    examples: [],
    createdAt: "2026-07-27T00:00:00.000Z",
    updatedAt: "2026-07-27T00:00:00.000Z",
  };

  assert.equal(
    models.definitionDisplaySemantics(custom).verificationMode,
    "human",
  );
});

test("derives historical rules and Sources only from the selected snapshot", () => {
  const rule = {
    id: "rule-1",
    version: 2,
    title: "Historical rule",
    description: "Pinned wording",
    scope: "project" as const,
    scopeId: "study-1",
    kind: "freeform" as const,
    verificationMode: "human" as const,
    severity: "advisory" as const,
    source: "manual" as const,
    examples: [],
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
  };
  const snapshot = {
    version: 2 as const,
    sources: [
      {
        id: "source-1",
        title: "Historical guide",
        kind: "discussion_guide" as const,
        contentHash: "old-hash",
        extractedText: "Pinned source text",
      },
    ],
    dictionary: {
      version: 3,
      contentHash: "dict-hash",
      entries: [{ term: "Peridot", heard: "pair a dot", enabled: true }],
    },
    appliedRuleVersions: [{ definitionId: "rule-1", version: 2 }],
    rules: [rule],
  };

  assert.deepEqual(models.definitionsFromStudySnapshot(snapshot), [rule]);
  assert.equal(
    models.contextDocumentsFromStudySnapshot(snapshot, "study-1")[0]
      .extractedText,
    "Pinned source text",
  );
});

test("legacy transcript references resolve exact stored versions and Source IDs", () => {
  const baseRule = {
    id: "rule-1",
    title: "Rule",
    description: "Pinned rule",
    scope: "project" as const,
    scopeId: "study-1",
    kind: "freeform" as const,
    verificationMode: "human" as const,
    severity: "advisory" as const,
    source: "manual" as const,
    examples: [],
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
  };
  const source = {
    id: "source-old",
    projectId: "study-1",
    fileName: "old.txt",
    title: "Pinned source",
    kind: "discussion_guide" as const,
    mimeType: "text/plain",
    extractedText: "Historical source text",
    contentHash: "old-hash",
    extractionStatus: "complete" as const,
    included: true,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
  };
  const resolved = models.resolveLegacyStudySetupContext(
    [
      { ...baseRule, version: 1 },
      { ...baseRule, version: 2, description: "Current unrelated version" },
    ],
    [
      source,
      { ...source, id: "source-current", title: "Current unrelated source" },
    ],
    {
      appliedDefinitions: [{ definitionId: "rule-1", version: 1 }],
      contextDocumentIds: ["source-old"],
    },
  );

  assert.deepEqual(
    resolved.appliedDefinitions.map(({ id, version }: Definition) => [
      id,
      version,
    ]),
    [["rule-1", 1]],
  );
  assert.deepEqual(
    resolved.appliedContextDocuments.map(({ id }: { id: string }) => id),
    ["source-old"],
  );
});

test("selected legacy version fallback does not use current transcript setup", () => {
  const rule = {
    id: "rule-1",
    title: "Rule",
    description: "Description",
    scope: "project" as const,
    scopeId: "study-1",
    kind: "freeform" as const,
    verificationMode: "human" as const,
    severity: "advisory" as const,
    source: "manual" as const,
    examples: [],
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
  };
  const document = {
    projectId: "study-1",
    fileName: "source.txt",
    title: "Source",
    kind: "other" as const,
    mimeType: "text/plain",
    extractedText: "Source text",
    contentHash: "hash",
    extractionStatus: "complete" as const,
    included: true,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
  };
  const selectedVersion = {
    appliedDefinitions: [{ definitionId: "rule-1", version: 2 }],
    contextDocumentIds: ["source-v2"],
  };
  const resolved = models.resolveLegacyStudySetupContext(
    [
      { ...rule, version: 2 },
      { ...rule, version: 3 },
    ],
    [
      { ...document, id: "source-v2" },
      { ...document, id: "source-current" },
    ],
    selectedVersion,
  );

  assert.equal(resolved.appliedDefinitions[0]?.version, 2);
  assert.deepEqual(
    resolved.appliedContextDocuments.map(({ id }: { id: string }) => id),
    ["source-v2"],
  );
});

test("restoring a version restores its content and pinned setup", () => {
  const current = {
    id: "transcript-1",
    projectId: "study-1",
    title: "Current",
    fileName: "transcript.txt",
    fileKind: "text",
    turns: [],
    speakers: {},
    duration: 0,
    cleaningState: {
      fillers: {},
      meanings: {},
      pii: {},
      terms: {},
      dictionary: [{ term: "Current", heard: "current", enabled: true }],
    },
    appliedDefinitions: [{ definitionId: "rule-current", version: 3 }],
    contextDocumentIds: ["source-current"],
    studySetupSnapshotVersion: 2,
    studySetupSnapshot: {
      version: 2,
      sources: [
        {
          id: "source-current",
          title: "Current source",
          kind: "research_brief",
          contentHash: "current-hash",
          extractedText: "Current source text",
        },
      ],
      dictionary: { version: 2, contentHash: "current-dictionary" },
      appliedRuleVersions: [{ definitionId: "rule-current", version: 3 }],
      rules: [],
    },
  } satisfies CleaningSession;
  const restored = models.restoreSessionFromVersionSnapshot(current, {
    title: "Legacy version",
    turns: [],
    speakers: {},
    cleaningState: {
      fillers: {},
      meanings: {},
      pii: {},
      terms: {},
      dictionary: [{ term: "Legacy", heard: "legacy", enabled: true }],
    },
    appliedDefinitions: [{ definitionId: "rule-legacy", version: 1 }],
    contextDocumentIds: ["source-legacy"],
    studySetupSnapshotVersion: 1,
    studySetupSnapshot: undefined,
  });

  assert.deepEqual(restored.appliedDefinitions, [
    { definitionId: "rule-legacy", version: 1 },
  ]);
  assert.deepEqual(restored.contextDocumentIds, ["source-legacy"]);
  assert.equal(restored.studySetupSnapshotVersion, 1);
  assert.equal(restored.studySetupSnapshot, undefined);
  assert.deepEqual(restored.cleaningState?.dictionary, [
    { term: "Legacy", heard: "legacy", enabled: true },
  ]);
  assert.equal(current.studySetupSnapshotVersion, 2);
});

test("dictionary-only provenance updates preserve pinned Sources and Rules", () => {
  const snapshot = {
    version: 2 as const,
    sources: [
      {
        id: "source-1",
        title: "Guide",
        kind: "discussion_guide" as const,
        contentHash: "source-hash",
        extractedText: "Pinned source",
      },
    ],
    dictionary: { version: 1, contentHash: "dict-1", entries: [] },
    appliedRuleVersions: [{ definitionId: "rule-1", version: 1 }],
    rules: [],
  };
  const updated = models.withStudyDictionarySnapshot(snapshot, {
    version: 2,
    contentHash: "dict-2",
    entries: [{ term: "New", heard: "nu", enabled: true }],
  });

  assert.deepEqual(updated.sources, snapshot.sources);
  assert.deepEqual(updated.appliedRuleVersions, snapshot.appliedRuleVersions);
  assert.equal(updated.dictionary.contentHash, "dict-2");
});

test("keeps legacy privacy definitions stored but out of user rule resolution", () => {
  const legacyPrivacy = {
    id: "legacy-privacy",
    version: 1,
    title: "Hard PII is redacted",
    description: "Legacy system rule",
    scope: "workspace" as const,
    scopeId: null,
    kind: "redact_pii" as const,
    verificationMode: "text" as const,
    severity: "critical" as const,
    source: "system" as const,
    examples: [],
    createdAt: "2026-07-27T00:00:00.000Z",
    updatedAt: "2026-07-27T00:00:00.000Z",
  };

  assert.deepEqual(
    models.resolveDefinitionInheritance([legacyPrivacy], "study", "transcript"),
    [],
  );
  assert.deepEqual(
    models.resolveAppliedDefinitionSnapshot(
      [legacyPrivacy],
      [{ definitionId: legacyPrivacy.id, version: 1 }],
    ),
    [],
  );
  assert.deepEqual(models.appliedDefinitionVersions([legacyPrivacy]), []);
});

test("uses Home as the reserved internal project", () => {
  const home = models.createUnsortedProject("2026-07-27T00:00:00.000Z");
  assert.equal(home.id, "unsorted");
  assert.equal(home.title, "Home");
  assert.equal(models.isHomeProject(home), true);
  assert.deepEqual(models.transcriptLocationForProject(home), { kind: "home" });
});

test("restores a valid active study and otherwise falls back to Home", () => {
  const studies = [{ id: "study-1" }, { id: "unsorted" }];
  assert.equal(models.resolveActiveStudyId(studies, "study-1"), "study-1");
  assert.equal(models.resolveActiveStudyId(studies, "deleted"), "unsorted");
});

test("round-trips explicit study provenance without upgrading legacy snapshots", () => {
  const session = {
    id: "transcript-1",
    projectId: "study-1",
    title: "Interview",
    fileName: "interview.txt",
    fileKind: "text" as const,
    turns: [],
    speakers: {},
    duration: 0,
    appliedDefinitions: [{ definitionId: "rule-1", version: 3 }],
    contextDocumentIds: ["source-1"],
    origin: {
      source: "zoom" as const,
      importedAt: "2026-09-12T00:00:00.000Z",
      zoomMeetingUuid: "meeting-1",
      zoomTranscriptFileId: "file-1",
    },
    studySetupSnapshotVersion: 2 as const,
    studySetupSnapshot: {
      version: 2 as const,
      sources: [
        {
          id: "source-1",
          title: "Research brief",
          kind: "research_brief" as const,
          contentHash: "source-hash",
        },
      ],
      dictionary: { version: 4, contentHash: "dictionary-hash" },
      appliedRuleVersions: [{ definitionId: "rule-1", version: 3 }],
    },
  };
  const transcript = models.projectTranscriptFromSession(
    session,
    "2026-09-12T00:00:00.000Z",
  );
  assert.deepEqual(
    models.cleaningSessionFromProjectTranscript(transcript).studySetupSnapshot,
    session.studySetupSnapshot,
  );
  assert.deepEqual(
    models.cleaningSessionFromProjectTranscript(transcript).origin,
    session.origin,
  );

  const legacy = models.projectTranscriptFromSession({
    ...session,
    id: "legacy",
    studySetupSnapshotVersion: 1,
    studySetupSnapshot: undefined,
  });
  assert.equal(legacy.studySetupSnapshot, undefined);
});

test("autosave does not move a transcript that already changed location", () => {
  const session = {
    id: "t1",
    projectId: "renamed-study",
    title: "Interview",
    fileName: "interview.txt",
    fileKind: "text",
    turns: [],
    speakers: {},
    duration: 0,
    appliedDefinitions: [{ definitionId: "old-rule", version: 1 }],
    contextDocumentIds: ["old-source"],
    studySetupSnapshotVersion: 3 as const,
    studySetupSnapshot: {
      version: 3 as const,
      location: {
        kind: "study" as const,
        studyId: "renamed-study",
        studyTitle: "Renamed Study",
      },
      sources: [],
      dictionary: { version: 1, contentHash: "d", entries: [] },
      appliedRuleVersions: [],
    },
  };
  const stored = {
    projectId: "study-b",
    appliedDefinitions: [],
    contextDocumentIds: [],
    studySetupSnapshotVersion: 3 as const,
    studySetupSnapshot: {
      version: 3 as const,
      location: {
        kind: "study" as const,
        studyId: "study-b",
        studyTitle: "Study B",
      },
      sources: [],
      dictionary: { version: 1, contentHash: "e", entries: [] },
      appliedRuleVersions: [],
    },
  };
  const reconciled = models.reconcileSessionWithStoredLocation(session, stored);
  assert.equal(reconciled.projectId, "study-b");
  assert.deepEqual(reconciled.appliedDefinitions, []);
  assert.equal(reconciled.studySetupSnapshot?.location.kind, "study");
  if (reconciled.studySetupSnapshot?.location.kind === "study") {
    assert.equal(reconciled.studySetupSnapshot.location.studyId, "study-b");
  }
  assert.equal(
    models.reconcileSessionWithStoredLocation(session, {
      ...stored,
      projectId: "renamed-study",
    }).projectId,
    "renamed-study",
  );
});

test("formats move history with explicit Home and Study labels", () => {
  assert.equal(
    models.transcriptMoveVersionLabel(
      { kind: "home" },
      { kind: "study", studyId: "a", studyTitle: "Study A" },
    ),
    "Moved from Home to “Study A”",
  );
  assert.equal(
    models.transcriptMoveVersionLabel(
      { kind: "study", studyId: "a", studyTitle: "Study A" },
      { kind: "study", studyId: "b", studyTitle: "Study B" },
    ),
    "Moved from “Study A” to “Study B”",
  );
});
