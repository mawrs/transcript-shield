import assert from "node:assert/strict";
import { test } from "node:test";

const dictionaryModule = "./workspace-dictionary.ts";
const dictionary = await import(dictionaryModule);

test("new study dictionaries default empty", () => {
  const workspace = [{ term: "Peridot", heard: "pair a dot", enabled: true }];
  assert.deepEqual(dictionary.resolveStudyDictionary(workspace), []);
});

test("applies study additions and workspace exclusions", () => {
  const workspace = [
    { term: "Peridot", heard: "pair a dot", enabled: true },
    { term: "Shield", heard: "field", enabled: true },
  ];
  const resolved = dictionary.resolveStudyDictionary(workspace, {
    version: 1,
    entries: [{ term: "Figma", heard: "fig ma", enabled: true }],
    removedWorkspaceEntries: ["shield\u0000field"],
  });

  assert.deepEqual(
    resolved.map((entry: { term: string }) => entry.term),
    ["Peridot", "Figma"],
  );
});

test("keeps a version-two study dictionary independent from later workspace seeds", () => {
  const stored = {
    version: 2 as const,
    revision: 4,
    entries: [
      { term: "Peridot", heard: "pair a dot", enabled: false },
      { term: "Shield", heard: "field", enabled: true },
    ],
  };
  const workspace = [
    { term: "Peridot", heard: "pair a dot", enabled: true },
    { term: "New Seed", heard: "new seed", enabled: true },
  ];

  assert.deepEqual(
    dictionary.resolveStudyDictionary(workspace, stored),
    stored.entries,
  );
});
