import assert from "node:assert/strict";
import test from "node:test";

const { evaluateOutboundGuard, unresolvedCriticalRuleCount } =
  await import("./export-guards.ts");

const passedCriticalRule = { severity: "critical", status: "passed" } as const;
const failedCriticalRule = { severity: "critical", status: "failed" } as const;
const advisoryReview = {
  severity: "advisory",
  status: "needs_review",
} as const;

test("visible hard PII blocks every outbound format without a bypass", () => {
  const actions = ["clipboard", "docx", "txt", "srt", "csv", "xml"] as const;
  for (const action of actions) {
    const result = evaluateOutboundGuard({
      action,
      visibleHardPii: 1,
      ruleChecks: [],
      proceedAnyway: true,
    });
    assert.equal(result.blocked, true, action);
    assert.match(result.reason ?? "", /hard identifier/i);
  }
});

test("final rendered text is rescanned independently of toggle counts", () => {
  const result = evaluateOutboundGuard({
    action: "xml",
    visibleHardPii: 0,
    renderedText: "Replacement leaked passport number AB123456.",
    ruleChecks: [],
    proceedAnyway: true,
  });
  assert.equal(result.blocked, true);
  assert.equal(result.visibleHardPii, 1);
});

test("final rendered text treats detected names as hard PII", () => {
  const result = evaluateOutboundGuard({
    action: "clipboard",
    visibleHardPii: 0,
    renderedText: "I spoke with Ada Lovelace yesterday.",
    ruleChecks: [],
  });

  assert.equal(result.blocked, true);
  assert.equal(result.visibleHardPii, 1);
});

test("possible identifiers do not block outbound actions", () => {
  assert.equal(
    evaluateOutboundGuard({
      action: "xml",
      visibleHardPii: 0,
      ruleChecks: [passedCriticalRule, advisoryReview],
    }).blocked,
    false,
  );
});

test("critical rule warnings retain an explicit override", () => {
  assert.equal(
    evaluateOutboundGuard({
      action: "clipboard",
      visibleHardPii: 0,
      ruleChecks: [failedCriticalRule],
    }).blocked,
    true,
  );
  assert.equal(
    evaluateOutboundGuard({
      action: "clipboard",
      visibleHardPii: 0,
      ruleChecks: [failedCriticalRule],
      proceedAnyway: true,
    }).blocked,
    false,
  );
});

test("unresolvedCriticalRuleCount counts blocking critical outcomes only", () => {
  assert.equal(
    unresolvedCriticalRuleCount([
      passedCriticalRule,
      failedCriticalRule,
      advisoryReview,
      { severity: "critical", status: "requires_media" },
    ]),
    2,
  );
});
