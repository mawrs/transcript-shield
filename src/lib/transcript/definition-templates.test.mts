import assert from "node:assert/strict";
import { test } from "node:test";

const templatesModule = "./definition-templates.ts";
const { DEFINITION_TEMPLATES } = await import(templatesModule);

test("uses canonical dictionary semantics for preserve terms", () => {
  const template = DEFINITION_TEMPLATES.find(
    (item: { id: string }) => item.id === "preserve_terms",
  );

  assert.equal(template?.title, "Dictionary terms stay correct");
  assert.match(template?.description ?? "", /enabled canonical terms/);
  assert.doesNotMatch(template?.description ?? "", /glossary/i);
});

test("uses honest verification modes for review templates", () => {
  const mode = (id: string) =>
    DEFINITION_TEMPLATES.find((item: { id: string }) => item.id === id)
      ?.verificationMode;

  assert.equal(mode("preserve_figures"), "text");
  assert.equal(mode("review_dictionary"), "human");
  assert.equal(mode("speaker_attribution"), "media");
});
