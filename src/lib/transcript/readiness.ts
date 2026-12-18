import type { CleaningState, StudySetupSnapshot } from "./project-models.ts";
import type { ExportRuleCheck } from "./export-guards.ts";
import { unresolvedCriticalRuleCount } from "./export-guards.ts";
import { classifyPiiKind } from "./detect.ts";
import type { ShieldTurn } from "./types.ts";

export type ReadinessBlocker = {
  id: "hard_pii" | "critical_rules";
  count: number;
  message: string;
  href: string;
  overridable: boolean;
};

export type TranscriptReadiness = {
  visibleHardPii: number;
  remainingCleanup: number;
  unresolvedCriticalRules: number;
  privacyReady: boolean;
  cleanupReady: boolean;
  rulesReady: boolean;
  readyToExport: boolean;
  blockers: ReadinessBlocker[];
};

type ToggleTotals = {
  fill: number;
  meaning: number;
  pii: number;
  term: number;
};

function appliedCount(values: Record<string, boolean>): number {
  return Object.values(values).filter(Boolean).length;
}

export function unprotectedHardPiiCount(
  turns: ShieldTurn[],
  pii: Record<string, boolean>,
): number {
  return turns.reduce(
    (count, turn) =>
      count +
      turn.segs.filter(
        (segment) =>
          segment.t === "pii" &&
          classifyPiiKind(segment.kind, segment.v) === "hard" &&
          pii[segment.id] !== true,
      ).length,
    0,
  );
}

export function remainingCleanupCount(
  totals: ToggleTotals,
  applied: ToggleTotals,
): number {
  return Math.max(0, totals.term - applied.term);
}

export function buildTranscriptReadiness({
  visibleHardPii,
  totals,
  applied,
  ruleChecks,
}: {
  visibleHardPii: number;
  totals: ToggleTotals;
  applied: ToggleTotals;
  ruleChecks: ExportRuleCheck[];
}): TranscriptReadiness {
  const hardPii = Math.max(0, visibleHardPii);
  const remainingCleanup = remainingCleanupCount(totals, applied);
  const criticalRules = unresolvedCriticalRuleCount(ruleChecks);
  const blockers: ReadinessBlocker[] = [];

  if (hardPii > 0) {
    blockers.push({
      id: "hard_pii",
      count: hardPii,
      message:
        hardPii === 1
          ? "1 hard identifier must be protected."
          : `${hardPii} hard identifiers must be protected.`,
      href: "#privacy-protection",
      overridable: false,
    });
  }
  if (criticalRules > 0) {
    blockers.push({
      id: "critical_rules",
      count: criticalRules,
      message:
        criticalRules === 1
          ? "1 critical Study Rule needs review."
          : `${criticalRules} critical Study Rules need review.`,
      href: "#study-rules",
      overridable: true,
    });
  }

  return {
    visibleHardPii: hardPii,
    remainingCleanup,
    unresolvedCriticalRules: criticalRules,
    privacyReady: hardPii === 0,
    cleanupReady: remainingCleanup === 0,
    rulesReady: criticalRules === 0,
    readyToExport: hardPii === 0 && criticalRules === 0,
    blockers,
  };
}

export function summarizeStoredTranscriptReadiness(
  turns: ShieldTurn[],
  state?: CleaningState,
  ruleChecks: ExportRuleCheck[] = [],
): Pick<
  TranscriptReadiness,
  "visibleHardPii" | "remainingCleanup" | "unresolvedCriticalRules"
> {
  const cleaningState = state ?? {
    fillers: {},
    meanings: {},
    pii: {},
    terms: {},
    dictionary: [],
  };
  const totals = {
    fill: Object.keys(cleaningState.fillers).length,
    meaning: Object.keys(cleaningState.meanings).length,
    pii: Object.keys(cleaningState.pii).length,
    term: Object.keys(cleaningState.terms).length,
  };
  return {
    visibleHardPii: unprotectedHardPiiCount(turns, cleaningState.pii),
    remainingCleanup: remainingCleanupCount(totals, {
      fill: appliedCount(cleaningState.fillers),
      meaning: appliedCount(cleaningState.meanings),
      pii: appliedCount(cleaningState.pii),
      term: appliedCount(cleaningState.terms),
    }),
    unresolvedCriticalRules: unresolvedCriticalRuleCount(ruleChecks),
  };
}

export type ExportReviewMetadata = {
  transcriptVersion: number;
  studyTitle: string;
  setupLabel: string;
  studySnapshot?: StudySetupSnapshot;
  readiness: TranscriptReadiness;
};

export function buildExportReviewMetadata({
  transcriptVersion,
  studyTitle,
  studySnapshot,
  visibleHardPii,
  totals,
  applied,
  ruleChecks,
}: {
  transcriptVersion?: number;
  studyTitle?: string;
  studySnapshot?: StudySetupSnapshot;
  visibleHardPii: number;
  totals: ToggleTotals;
  applied: ToggleTotals;
  ruleChecks: ExportRuleCheck[];
}): ExportReviewMetadata {
  const location =
    studySnapshot?.version === 3 ? studySnapshot.location : undefined;
  const snapshotTitle =
    location?.kind === "home"
      ? "Home"
      : location?.kind === "study"
        ? location.studyTitle
        : undefined;
  const resolvedTitle = studyTitle?.trim() || snapshotTitle || "Home";
  return {
    transcriptVersion: transcriptVersion ?? 1,
    studyTitle: resolvedTitle,
    setupLabel:
      location?.kind === "home" || resolvedTitle === "Home"
        ? "Global setup"
        : resolvedTitle,
    studySnapshot,
    readiness: buildTranscriptReadiness({
      visibleHardPii,
      totals,
      applied,
      ruleChecks,
    }),
  };
}
