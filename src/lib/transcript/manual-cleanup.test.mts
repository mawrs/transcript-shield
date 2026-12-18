import assert from "node:assert/strict";
import { test } from "node:test";
import type { SegmentSelection } from "./manual-cleanup";
import type { ShieldTurn } from "./types";

const manualCleanupModule = "./manual-cleanup.ts";
const {
  defaultTagForSegment,
  insertManualCleanupSegment,
  manualCleanupIdsForNormalizedExactMatch,
  reapplyManualCleanup,
  removeManualCleanupSegment,
  selectionForSegment,
  selectionsForNormalizedExactMatches,
} = await import(manualCleanupModule);

const turn: ShieldTurn = {
  id: "u1",
  sp: "S1",
  start: 0,
  segs: [
    { t: "txt", v: "My morning was difficult and " },
    { t: "pii", id: "p1", kind: "name", v: "Ava" },
    { t: "txt", v: " was upset." },
  ],
};

test("hard PII cannot be retagged with an arbitrary replacement", () => {
  const hardTurn: ShieldTurn = {
    id: "hard",
    sp: "S1",
    start: 0,
    segs: [{ t: "pii", id: "passport", kind: "passport", v: "AB123456" }],
  };
  const updated = insertManualCleanupSegment(hardTurn, {
    id: "manual-hard",
    tag: "replace",
    start: 0,
    end: 8,
    piiKind: "passport",
    replacement: "jane@example.com",
  });

  assert.deepEqual(updated.segs[0], {
    t: "pii",
    id: "manual-hard",
    kind: "passport",
    v: "AB123456",
    replacement: "[passport]",
    restoreSegments: hardTurn.segs,
    manualTag: "pii",
  });
});

test("manual cleanup replaces a selected range across existing segments", () => {
  const updated = insertManualCleanupSegment(turn, {
    id: "manual-1",
    tag: "sensitive",
    start: 3,
    end: 39,
    replacement: "[background about the participant's morning]",
  });

  assert.deepEqual(updated.segs, [
    { t: "txt", v: "My " },
    {
      t: "pii",
      id: "manual-1",
      kind: "sensitive",
      v: "morning was difficult and Ava was up",
      replacement: "[background about the participant's morning]",
      manualTag: "sensitive",
      restoreSegments: [
        { t: "txt", v: "morning was difficult and " },
        { t: "pii", id: "p1", kind: "name", v: "Ava" },
        { t: "txt", v: " was up" },
      ],
    },
    { t: "txt", v: "set." },
  ]);
});

test("manual filler removes the selected text when replacement is blank", () => {
  const updated = insertManualCleanupSegment(turn, {
    id: "manual-2",
    tag: "filler",
    start: 3,
    end: 11,
  });

  assert.deepEqual(updated.segs.slice(0, 3), [
    { t: "txt", v: "My " },
    {
      t: "fill",
      id: "manual-2",
      v: "morning ",
      manualTag: "filler",
      restoreSegments: [{ t: "txt", v: "morning " }],
    },
    { t: "txt", v: "was difficult and " },
  ]);
});

test("removing a manual cleanup restores the previous segmentation", () => {
  const updated = insertManualCleanupSegment(turn, {
    id: "manual-3",
    tag: "sensitive",
    start: 3,
    end: 39,
    replacement: "[sensitive]",
  });
  const beforeUndo = structuredClone(updated);
  const restored = removeManualCleanupSegment(updated, "manual-3");

  assert.deepEqual(restored.segs, turn.segs);
  assert.deepEqual(updated, beforeUndo);
});

test("manual replace changes selected text", () => {
  const updated = insertManualCleanupSegment(turn, {
    id: "manual-4",
    tag: "replace",
    start: 3,
    end: 10,
    replacement: "afternoon",
  });

  assert.deepEqual(updated.segs[1], {
    t: "term",
    id: "manual-4",
    heard: "morning",
    term: "afternoon",
    v: "morning",
    manualTag: "replace",
    restoreSegments: [{ t: "txt", v: "morning" }],
  });
});

test("manual remove deletes selected punctuation without replacement", () => {
  const source = turn.segs.map((segment) => segment.v).join("");
  const updated = insertManualCleanupSegment(turn, {
    id: "manual-5",
    tag: "remove",
    start: source.length - 1,
    end: source.length,
  });

  assert.deepEqual(updated.segs.at(-1), {
    t: "fill",
    id: "manual-5",
    v: ".",
    manualTag: "remove",
    restoreSegments: [{ t: "txt", v: "." }],
  });
});

test("grouped cleanup emits one replacement and restores every turn", () => {
  const groupTurns: ShieldTurn[] = [
    {
      id: "u1",
      sp: "S1",
      start: 0,
      segs: [{ t: "txt", v: "Keep start hide" }],
    },
    { id: "u2", sp: "S2", start: 1, segs: [{ t: "txt", v: "all of this" }] },
    { id: "u3", sp: "S1", start: 2, segs: [{ t: "txt", v: "hide keep end" }] },
  ];
  const ranges = [
    { start: 11, end: 15 },
    { start: 0, end: 11 },
    { start: 0, end: 4 },
  ];
  const updated = groupTurns.map((groupTurn, index) =>
    insertManualCleanupSegment(groupTurn, {
      id: "manual-group",
      tag: "sensitive",
      ...ranges[index],
      replacement: index === 0 ? "[discussion removed]" : undefined,
      group: {
        part: index === 0 ? "start" : "continuation",
        turnCount: 3,
        ...(index === 0 ? { original: "hide\nall of this\nhide" } : {}),
      },
    }),
  );

  assert.equal(updated[0].segs[1]?.manualGroup?.part, "start");
  assert.equal(updated[1].segs[0]?.manualGroup?.part, "continuation");
  assert.equal(updated[2].segs[0]?.manualGroup?.part, "continuation");

  const restored = updated.map((groupTurn) =>
    removeManualCleanupSegment(groupTurn, "manual-group"),
  );
  assert.deepEqual(restored, groupTurns);
});

test("selectionForSegment resolves a detected segment to turn offsets", () => {
  const selection = selectionForSegment([turn], "p1");
  assert.deepEqual(selection, {
    turnId: "u1",
    start: 29,
    end: 32,
    original: "Ava",
    piiKind: "name",
    ranges: [{ turnId: "u1", start: 29, end: 32 }],
  });
  assert.equal(selectionForSegment([turn], "missing"), null);
});

test("defaultTagForSegment maps detected segment types to cleanup tags", () => {
  assert.equal(
    defaultTagForSegment({ t: "fill", id: "f1", v: "um" }),
    "filler",
  );
  assert.equal(
    defaultTagForSegment({ t: "meaning", id: "m1", v: "maybe" }),
    "meaning",
  );
  assert.equal(
    defaultTagForSegment({ t: "pii", id: "p1", kind: "email", v: "a@b.c" }),
    "pii",
  );
  assert.equal(
    defaultTagForSegment({
      t: "pii",
      id: "p2",
      kind: "sensitive",
      v: "secret",
    }),
    "sensitive",
  );
  assert.equal(
    defaultTagForSegment({
      t: "term",
      id: "t1",
      heard: "played",
      term: "Plaid",
      v: "played",
    }),
    "term",
  );
});

test("reapplyManualCleanup changes segment type when category changes", () => {
  const seeded = [
    insertManualCleanupSegment(turn, {
      id: "manual-1",
      tag: "sensitive",
      start: 29,
      end: 32,
      replacement: "[sensitive]",
    }),
  ];
  const next: ShieldTurn[] | null = reapplyManualCleanup(
    seeded,
    "manual-1",
    "filler",
    "",
  );
  assert.ok(next);
  const segment = next[0].segs.find(
    (item) => item.t !== "txt" && item.id === "manual-1",
  );
  assert.equal(segment?.t, "fill");
  assert.equal(segment?.manualTag, "filler");
  assert.equal(segment?.v, "Ava");
  assert.equal(segment?.replacement, undefined);
});

test("detected PII keeps its subtype when converted to a manual cleanup", () => {
  const selection = selectionForSegment([turn], "p1");
  assert.ok(selection);
  const updated = insertManualCleanupSegment(turn, {
    id: "manual-pii",
    tag: "pii",
    start: selection.start,
    end: selection.end,
    piiKind: selection.piiKind,
    replacement: "[participant]",
  });

  const segment = updated.segs.find(
    (item: ShieldTurn["segs"][number]) =>
      item.t !== "txt" && item.id === "manual-pii",
  );
  assert.equal(segment?.t, "pii");
  assert.equal(segment?.kind, "name");
});

test("manual cleanup retains its source PII subtype across category changes", () => {
  const piiCleanup = insertManualCleanupSegment(turn, {
    id: "manual-pii-cycle",
    tag: "pii",
    start: 29,
    end: 32,
    piiKind: "name",
    replacement: "[participant]",
  });
  const fillerCleanup = reapplyManualCleanup(
    [piiCleanup],
    "manual-pii-cycle",
    "filler",
    "",
  );
  assert.ok(fillerCleanup);
  const restoredPiiCleanup = reapplyManualCleanup(
    fillerCleanup,
    "manual-pii-cycle",
    "pii",
    "[participant]",
  );
  assert.ok(restoredPiiCleanup);

  const segment = restoredPiiCleanup[0].segs.find(
    (item: ShieldTurn["segs"][number]) =>
      item.t !== "txt" && item.id === "manual-pii-cycle",
  );
  assert.equal(segment?.t, "pii");
  assert.equal(segment?.kind, "name");
});

test("normalized exact matches ignore case, compatibility, and whitespace", () => {
  const turns: ShieldTurn[] = [
    {
      id: "u1",
      sp: "S1",
      start: 0,
      segs: [
        {
          t: "txt",
          v: "Ａｖａ   Stone met AVA STONE, but Avani Stone did not.",
        },
      ],
    },
  ];
  const matches = selectionsForNormalizedExactMatches(turns, {
    turnId: "u1",
    start: 0,
    end: 11,
    original: "Ava Stone",
    piiKind: "name",
    ranges: [{ turnId: "u1", start: 0, end: 11 }],
  });

  assert.equal(matches.length, 2);
  assert.deepEqual(
    matches.map((match: SegmentSelection) => match.original),
    ["Ａｖａ   Stone", "AVA STONE"],
  );
  assert.ok(
    matches.every((match: SegmentSelection) => match.piiKind === "name"),
  );
});

test("normalized exact matches can span turns without matching substrings", () => {
  const turns: ShieldTurn[] = [
    {
      id: "u1",
      sp: "S1",
      start: 0,
      segs: [{ t: "txt", v: "Ask Project" }],
    },
    {
      id: "u2",
      sp: "S2",
      start: 1,
      segs: [{ t: "txt", v: "Firefly today." }],
    },
    {
      id: "u3",
      sp: "S1",
      start: 2,
      segs: [{ t: "txt", v: "Project Fireflyish is unrelated." }],
    },
  ];
  const matches = selectionsForNormalizedExactMatches(turns, {
    turnId: "u1",
    start: 4,
    end: 11,
    original: "Project\nFirefly",
    ranges: [
      { turnId: "u1", start: 4, end: 11 },
      { turnId: "u2", start: 0, end: 7 },
    ],
  });

  assert.equal(matches.length, 1);
  assert.deepEqual(matches[0].ranges, [
    { turnId: "u1", start: 4, end: 11 },
    { turnId: "u2", start: 0, end: 7 },
  ]);
});

test("normalized exact matches require complete source-character boundaries", () => {
  const turns: ShieldTurn[] = [
    {
      id: "u1",
      sp: "S1",
      start: 0,
      segs: [{ t: "txt", v: "1 ½ １ and ﬃ" }],
    },
  ];
  const digitMatches = selectionsForNormalizedExactMatches(turns, {
    turnId: "u1",
    start: 0,
    end: 1,
    original: "1",
    ranges: [{ turnId: "u1", start: 0, end: 1 }],
  });
  const ligatureMatches = selectionsForNormalizedExactMatches(turns, {
    turnId: "u1",
    start: 10,
    end: 11,
    original: "ffi",
    ranges: [{ turnId: "u1", start: 10, end: 11 }],
  });

  assert.deepEqual(
    digitMatches.map((match: SegmentSelection) => match.original),
    ["1", "１"],
  );
  assert.deepEqual(
    ligatureMatches.map((match: SegmentSelection) => match.original),
    ["ﬃ"],
  );
});

test("normalized exact matches preserve whole-value casing and mark order", () => {
  const turns: ShieldTurn[] = [
    {
      id: "u1",
      sp: "S1",
      start: 0,
      segs: [{ t: "txt", v: "ΟΣ ος and s\u0307\u0323 \u1e69" }],
    },
  ];
  const sigmaMatches = selectionsForNormalizedExactMatches(turns, {
    turnId: "u1",
    start: 0,
    end: 2,
    original: "ος",
    ranges: [{ turnId: "u1", start: 0, end: 2 }],
  });
  const markMatches = selectionsForNormalizedExactMatches(turns, {
    turnId: "u1",
    start: 10,
    end: 13,
    original: "\u1e69",
    ranges: [{ turnId: "u1", start: 10, end: 13 }],
  });

  assert.deepEqual(
    sigmaMatches.map((match: SegmentSelection) => match.original),
    ["ΟΣ", "ος"],
  );
  assert.deepEqual(
    markMatches.map((match: SegmentSelection) => match.original),
    ["s\u0307\u0323", "\u1e69"],
  );
});

test("finds every existing manual cleanup for the same normalized source", () => {
  const sourceTurns: ShieldTurn[] = [
    {
      id: "u1",
      sp: "S1",
      start: 0,
      segs: [{ t: "txt", v: "Played then PLAYED, not player." }],
    },
  ];
  const first = insertManualCleanupSegment(sourceTurns[0], {
    id: "manual-first",
    tag: "term",
    start: 0,
    end: 6,
    replacement: "Plaid",
  });
  const second = insertManualCleanupSegment(first, {
    id: "manual-second",
    tag: "term",
    start: 12,
    end: 18,
    replacement: "Plaid",
  });
  const unrelated = insertManualCleanupSegment(second, {
    id: "manual-unrelated",
    tag: "term",
    start: 24,
    end: 30,
    replacement: "participant",
  });

  const source = selectionForSegment([unrelated], "manual-first");
  assert.ok(source);
  assert.deepEqual(
    manualCleanupIdsForNormalizedExactMatch([unrelated], source).sort(),
    ["manual-first", "manual-second"],
  );
});
