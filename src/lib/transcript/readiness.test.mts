import assert from "node:assert/strict";
import test from "node:test";
import {
  buildExportReviewMetadata,
  buildTranscriptReadiness,
  remainingCleanupCount,
  summarizeStoredTranscriptReadiness,
} from "./readiness.ts";
import {
  cleanCompatibilityPath,
  resolveTranscriptReturnPath,
  studyLibraryPath,
  transcriptWorkspacePath,
} from "./workspace-navigation.ts";

const totals = { fill: 2, meaning: 1, pii: 1, term: 2 };
const applied = { fill: 1, meaning: 1, pii: 0, term: 2 };

test("readiness treats only Dictionary corrections as remaining local cleanup", () => {
  const readiness = buildTranscriptReadiness({
    visibleHardPii: 1,
    totals,
    applied,
    ruleChecks: [{ severity: "critical", status: "needs_review" }],
  });
  assert.equal(remainingCleanupCount(totals, applied), 0);
  assert.equal(readiness.readyToExport, false);
  assert.deepEqual(
    readiness.blockers.map((blocker) => blocker.id),
    ["hard_pii", "critical_rules"],
  );
  assert.equal(readiness.blockers[0]?.overridable, false);
  assert.equal(readiness.blockers[1]?.overridable, true);
});

test("unapplied filler and hedge state does not affect readiness", () => {
  assert.equal(
    remainingCleanupCount(
      { fill: 8, meaning: 4, pii: 0, term: 2 },
      { fill: 0, meaning: 0, pii: 0, term: 1 },
    ),
    1,
  );
});

test("stored transcript summaries include critical rule blockers", () => {
  const summary = summarizeStoredTranscriptReadiness([], undefined, [
    { severity: "critical", status: "needs_review" },
  ]);

  assert.equal(summary.unresolvedCriticalRules, 1);
});

test("export review includes the pinned setup snapshot", () => {
  const studySnapshot = {
    version: 2 as const,
    sources: [
      {
        id: "source-1",
        title: "Guide",
        kind: "discussion_guide" as const,
        contentHash: "source-hash",
      },
    ],
    dictionary: { version: 3, contentHash: "dictionary-hash" },
    appliedRuleVersions: [{ definitionId: "rule-1", version: 2 }],
  };
  const review = buildExportReviewMetadata({
    transcriptVersion: 4,
    studyTitle: "Checkout study",
    studySnapshot,
    visibleHardPii: 0,
    totals,
    applied: totals,
    ruleChecks: [],
  });
  assert.equal(review.transcriptVersion, 4);
  assert.equal(review.studySnapshot?.sources[0]?.contentHash, "source-hash");
  assert.equal(review.readiness.readyToExport, true);
});

test("export review derives Home from a v3 location snapshot", () => {
  const review = buildExportReviewMetadata({
    studySnapshot: {
      version: 3,
      location: { kind: "home" },
      sources: [],
      dictionary: { version: 1, contentHash: "dictionary-hash" },
      appliedRuleVersions: [],
    },
    visibleHardPii: 0,
    totals,
    applied: totals,
    ruleChecks: [],
  });

  assert.equal(review.studyTitle, "Home");
  assert.equal(review.setupLabel, "Global setup");
});

test("export review labels a Study snapshot with the captured Study name", () => {
  const review = buildExportReviewMetadata({
    studySnapshot: {
      version: 3,
      location: {
        kind: "study",
        studyId: "study-b",
        studyTitle: "Study B",
      },
      sources: [],
      dictionary: { version: 2, contentHash: "dictionary-hash" },
      appliedRuleVersions: [],
    },
    visibleHardPii: 0,
    totals,
    applied: totals,
    ruleChecks: [],
  });

  assert.equal(review.setupLabel, "Study B");
});

test("library links preserve an exact active transcript return path", () => {
  assert.equal(
    transcriptWorkspacePath("transcript-1"),
    "/transcripts/transcript-1",
  );
  assert.equal(
    studyLibraryPath("sources", "transcript-1"),
    "/sources?returnTo=%2Ftranscripts%2Ftranscript-1",
  );
  assert.equal(
    resolveTranscriptReturnPath("/upload?transcript=transcript-1"),
    "/transcripts/transcript-1",
  );
  assert.equal(resolveTranscriptReturnPath("https://evil.test"), "/home");
});

test("/clean compatibility preserves session selection query parameters", () => {
  assert.equal(
    cleanCompatibilityPath({
      transcript: "transcript-1",
      source: "legacy",
    }),
    "/transcripts/transcript-1",
  );
});
