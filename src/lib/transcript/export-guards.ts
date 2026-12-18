import { detectedHardPiiCount } from "./detect.ts";

export type ExportRuleCheck = {
  severity: "advisory" | "critical";
  status:
    "passed" | "failed" | "needs_review" | "requires_media" | "not_applicable";
};

export type OutboundAction =
  "clipboard" | "docx" | "txt" | "srt" | "csv" | "xml";

export type OutboundGuardInput = {
  action: OutboundAction;
  visibleHardPii: number;
  renderedText?: string;
  ruleChecks: ExportRuleCheck[];
  proceedAnyway?: boolean;
};

export type OutboundGuardResult = {
  blocked: boolean;
  reason: string | null;
  visibleHardPii: number;
  unresolvedCriticalRules: number;
};

export function evaluateOutboundGuard({
  visibleHardPii,
  renderedText = "",
  ruleChecks,
  proceedAnyway = false,
}: OutboundGuardInput): OutboundGuardResult {
  const hardPiiCount = Math.max(
    0,
    visibleHardPii,
    detectedHardPiiCount(renderedText),
  );
  const unresolvedCriticalRules = unresolvedCriticalRuleCount(ruleChecks);
  if (hardPiiCount > 0) {
    return {
      blocked: true,
      reason:
        hardPiiCount === 1
          ? "Protect the visible hard identifier before exporting or sharing this transcript."
          : `Protect all ${hardPiiCount} visible hard identifiers before exporting or sharing this transcript.`,
      visibleHardPii: hardPiiCount,
      unresolvedCriticalRules,
    };
  }
  if (unresolvedCriticalRules > 0 && !proceedAnyway) {
    return {
      blocked: true,
      reason: "Review the unresolved critical rule warnings before exporting.",
      visibleHardPii: 0,
      unresolvedCriticalRules,
    };
  }
  return {
    blocked: false,
    reason: null,
    visibleHardPii: 0,
    unresolvedCriticalRules,
  };
}

export function unresolvedCriticalRuleCount(
  ruleChecks: ExportRuleCheck[],
): number {
  return ruleChecks.filter(
    (check) =>
      check.severity === "critical" &&
      (check.status === "failed" ||
        check.status === "needs_review" ||
        check.status === "requires_media"),
  ).length;
}
