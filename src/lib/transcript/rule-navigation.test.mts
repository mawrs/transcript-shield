import assert from "node:assert/strict";
import { test } from "node:test";

const navigationModule = "./rule-navigation.ts";
const { ruleSetupPath } = await import(navigationModule);

test("routes dictionary rules to dictionary setup", () => {
  assert.equal(ruleSetupPath("preserve_terms"), "/dictionary");
  assert.equal(ruleSetupPath("review_dictionary"), "/dictionary");
});

test("routes other rule failures to rule management", () => {
  assert.equal(ruleSetupPath("preserve_figures"), "/rules");
  assert.equal(ruleSetupPath("freeform"), "/rules");
});
