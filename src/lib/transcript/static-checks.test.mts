import assert from "node:assert/strict";
import { test } from "node:test";
import type { ContextDocument, Definition } from "./project-models";
import type { CleaningSession } from "./types";

const staticChecksModule = "./static-checks.ts";
const { evaluateDefinition, evaluateDefinitions } = await import(
  staticChecksModule
);

function definition(
  partial: Pick<Definition, "id" | "kind" | "title"> & Partial<Definition>,
): Definition {
  const now = "2026-07-31T00:00:00.000Z";
  return {
    version: 1,
    description: partial.title,
    scope: "workspace",
    scopeId: null,
    verificationMode: "text",
    severity: "advisory",
    source: "manual",
    examples: [],
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}

function session(partial: Partial<CleaningSession> = {}): CleaningSession {
  return {
    id: "session-1",
    title: "Interview",
    fileName: "interview.txt",
    fileKind: "text",
    turns: [
      {
        id: "turn-1",
        sp: "speaker-1",
        start: 0,
        segs: [
          { t: "txt", v: "The AcmeOS result was " },
          { t: "txt", v: "12%" },
          { t: "txt", v: ". Email " },
          {
            t: "pii",
            id: "pii-1",
            kind: "email",
            v: "ada@example.com",
          },
        ],
      },
    ],
    speakers: { "speaker-1": { label: "Ada", role: "Participant" } },
    duration: 12,
    cleaningState: {
      fillers: {},
      meanings: {},
      pii: { "pii-1": true },
      terms: {},
      dictionary: [],
    },
    ...partial,
  };
}

function context(extractedText: string, included = true): ContextDocument {
  const now = "2026-07-31T00:00:00.000Z";
  return {
    id: crypto.randomUUID(),
    projectId: "unsorted",
    fileName: "context.txt",
    title: "Context",
    kind: "other",
    mimeType: "text/plain",
    extractedText,
    contentHash: "source-hash",
    extractionStatus: "complete",
    included,
    createdAt: now,
    updatedAt: now,
  };
}

test("does not treat source phrases as approved terminology", () => {
  const rule = definition({
    id: "terms",
    kind: "preserve_terms",
    title: "Dictionary terms stay correct",
  });
  assert.equal(
    evaluateDefinition(rule, session(), [context("AcmeOS")]).status,
    "not_applicable",
  );

  const redacted = session({
    turns: [
      {
        id: "turn-1",
        sp: "speaker-1",
        start: 0,
        segs: [{ t: "pii", id: "pii-1", kind: "other", v: "AcmeOS" }],
      },
    ],
  });
  assert.equal(
    evaluateDefinition(rule, redacted, [context("AcmeOS")]).status,
    "not_applicable",
  );
});

test("fails a preserve-hedges rule when a hedge is removed", () => {
  const rule = definition({
    id: "hedges",
    kind: "preserve_hedges",
    title: "Hedges are preserved",
  });
  const hedgeSession = session({
    turns: [
      {
        id: "turn-1",
        sp: "speaker-1",
        start: 0,
        segs: [{ t: "meaning", id: "meaning-1", v: "I think" }],
      },
    ],
    cleaningState: {
      fillers: {},
      meanings: { "meaning-1": true },
      pii: {},
      terms: {},
      dictionary: [],
    },
  });

  const result = evaluateDefinition(rule, hedgeSession);
  assert.equal(result.status, "failed");
  assert.equal(result.spans[0]?.segmentId, "meaning-1");
});

test("fails frequency rules when always and never are removed", () => {
  const rule = definition({
    id: "frequency",
    kind: "preserve_frequency",
    title: "Frequency language is preserved",
  });
  const frequencySession = session({
    turns: [
      {
        id: "turn-1",
        sp: "speaker-1",
        start: 0,
        segs: [
          { t: "meaning", id: "meaning-always", v: "always" },
          { t: "txt", v: " and " },
          { t: "meaning", id: "meaning-never", v: "never" },
        ],
      },
    ],
    cleaningState: {
      fillers: {},
      meanings: { "meaning-always": true, "meaning-never": true },
      pii: {},
      terms: {},
      dictionary: [],
    },
  });

  const result = evaluateDefinition(rule, frequencySession);
  assert.equal(result.status, "failed");
  assert.deepEqual(
    result.spans.map((span: { original: string }) => span.original),
    ["always", "never"],
  );
});

test("evaluates frequency language in legacy plain-text segments", () => {
  const rule = definition({
    id: "frequency",
    kind: "preserve_frequency",
    title: "Frequency language is preserved",
  });
  const legacySession = session({
    turns: [
      {
        id: "turn-1",
        sp: "speaker-1",
        start: 0,
        segs: [{ t: "txt", v: "I always check and never assume." }],
      },
    ],
  });

  assert.equal(evaluateDefinition(rule, legacySession).status, "passed");
});

test("fails figure rules when an exact figure is removed", () => {
  const rule = definition({
    id: "figures",
    kind: "preserve_figures",
    title: "Figures stay exact",
    severity: "critical",
  });
  const figureSession = session({
    turns: [
      {
        id: "turn-1",
        sp: "speaker-1",
        start: 0,
        segs: [{ t: "meaning", id: "figure-1", v: "12%" }],
      },
    ],
    cleaningState: {
      fillers: {},
      meanings: { "figure-1": true },
      pii: {},
      terms: {},
      dictionary: [],
    },
  });

  const result = evaluateDefinition(rule, figureSession);
  assert.equal(result.status, "failed");
  assert.equal(result.spans[0]?.original, "12%");
});

test("marks applied dictionary replacements for review", () => {
  const rule = definition({
    id: "dictionary",
    kind: "review_dictionary",
    title: "Dictionary changes are reviewed",
  });
  const dictionarySession = session({
    turns: [
      {
        id: "turn-1",
        sp: "speaker-1",
        start: 0,
        segs: [
          {
            t: "term",
            id: "term-1",
            heard: "acme os",
            term: "AcmeOS",
            v: "acme os",
          },
        ],
      },
    ],
    cleaningState: {
      fillers: {},
      meanings: {},
      pii: {},
      terms: { "term-1": true },
      dictionary: [{ term: "AcmeOS", heard: "acme os", enabled: true }],
    },
  });

  assert.equal(
    evaluateDefinition(rule, dictionarySession).status,
    "needs_review",
  );
});

test("checks canonical dictionary terms even when the transcript heard a variant", () => {
  const rule = definition({
    id: "terms",
    kind: "preserve_terms",
    title: "Dictionary terms stay correct",
  });
  const variantSession = session({
    turns: [
      {
        id: "turn-1",
        sp: "speaker-1",
        start: 0,
        segs: [
          {
            t: "term",
            id: "term-1",
            term: "Peridot",
            heard: "Perry dot",
            v: "Perry dot",
          },
        ],
      },
    ],
    cleaningState: {
      fillers: {},
      meanings: {},
      pii: {},
      terms: { "term-1": false },
      dictionary: [{ term: "Peridot", heard: "Perry dot", enabled: true }],
    },
  });

  assert.equal(evaluateDefinition(rule, variantSession).status, "failed");
  assert.equal(
    evaluateDefinition(rule, {
      ...variantSession,
      cleaningState: {
        ...variantSession.cleaningState!,
        terms: { "term-1": true },
      },
    }).status,
    "passed",
  );
});

test("ignores disabled canonical dictionary terms", () => {
  const rule = definition({
    id: "terms",
    kind: "preserve_terms",
    title: "Dictionary terms stay correct",
  });
  const disabledSession = session({
    cleaningState: {
      fillers: {},
      meanings: {},
      pii: {},
      terms: {},
      dictionary: [{ term: "AcmeOS", heard: "acme os", enabled: false }],
    },
  });

  assert.equal(
    evaluateDefinition(rule, disabledSession, [context("AcmeOS")]).status,
    "not_applicable",
  );
});

test("requires media for speaker-attribution rules on text transcripts", () => {
  const rule = definition({
    id: "speakers",
    kind: "speaker_attribution",
    title: "Speaker attribution holds",
  });
  assert.equal(evaluateDefinition(rule, session()).status, "requires_media");
  assert.equal(
    evaluateDefinition(rule, session({ fileKind: "audio" })).status,
    "needs_review",
  );
});

test("keeps freeform rules in the human review queue", () => {
  const results = evaluateDefinitions(
    [
      definition({
        id: "freeform",
        kind: "freeform",
        title: "Keep the brand voice",
      }),
    ],
    session(),
  );
  assert.equal(results[0]?.status, "needs_review");
  assert.equal(results[0]?.verificationMode, "human");
});
