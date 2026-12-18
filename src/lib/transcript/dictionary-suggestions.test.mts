import assert from "node:assert/strict";
import { test } from "node:test";
import type { ContextDocument } from "./project-models";

const { suggestDictionaryTermsFromSources } =
  await import("./dictionary-suggestions.ts");

function source(text: string): ContextDocument {
  return {
    id: "source-1",
    projectId: "study-1",
    fileName: "glossary.txt",
    title: "Product glossary",
    kind: "glossary",
    mimeType: "text/plain",
    extractedText: text,
    contentHash: "abc123",
    extractionStatus: "complete",
    included: true,
    createdAt: "2026-09-12T00:00:00.000Z",
    updatedAt: "2026-09-12T00:00:00.000Z",
  };
}

test("suggests only explicit mappings and labeled product names", () => {
  const suggestions = suggestDictionaryTermsFromSources([
    source(
      [
        "Research Brief",
        "Martin Fowler joined the discussion.",
        "pair a dot -> Peridot",
        "Product name: Transcript Shield",
      ].join("\n"),
    ),
  ]);

  assert.deepEqual(
    suggestions.map(
      ({ heard, term, reason }: (typeof suggestions)[number]) => ({
        heard,
        term,
        reason,
      }),
    ),
    [
      {
        heard: "pair a dot",
        term: "Peridot",
        reason: "explicit_mapping",
      },
      {
        heard: "transcript shield",
        term: "Transcript Shield",
        reason: "named_product",
      },
    ],
  );
});

test("does not suggest headings or person names", () => {
  assert.deepEqual(
    suggestDictionaryTermsFromSources([
      source("Research Brief\nParticipants\nAda Lovelace"),
    ]),
    [],
  );
});
