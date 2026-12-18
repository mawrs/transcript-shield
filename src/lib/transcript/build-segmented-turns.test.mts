import assert from "node:assert/strict";
import { test } from "node:test";
import type { ShieldTurn } from "./types";

const {
  redactionToggleMaps,
  redetectTurnsWithDictionary,
  redetectionToggleMaps,
} = await import("./build-segmented-turns.ts");

const turns: ShieldTurn[] = [
  {
    id: "turn-1",
    sp: "S1",
    start: 0,
    segs: [
      { t: "pii", id: "email-1", kind: "email", v: "ada@example.com" },
      { t: "txt", v: " spoke with " },
      { t: "pii", id: "name-1", kind: "name", v: "Ada Lovelace" },
      { t: "txt", v: " about " },
      { t: "pii", id: "address-1", kind: "address", v: "123 Main Street" },
      { t: "txt", v: " and " },
      {
        t: "pii",
        id: "sensitive-1",
        kind: "sensitive",
        v: "Project Nightfall",
        manualTag: "sensitive",
      },
    ],
  },
];

test("defaults every hard identifier category to protected", () => {
  const toggles = redactionToggleMaps(turns);
  assert.deepEqual(toggles.pii, {
    "email-1": true,
    "name-1": true,
    "address-1": true,
    "sensitive-1": false,
  });
});

test("category preferences apply to every matching hard-PII span", () => {
  const toggles = redactionToggleMaps(turns, {
    piiCategoryProtection: {
      names: false,
      emails: false,
    },
  });

  assert.deepEqual(toggles.pii, {
    "email-1": false,
    "name-1": false,
    "address-1": true,
    "sensitive-1": false,
  });
});

test("preserves every explicit legacy PII toggle", () => {
  const toggles = redactionToggleMaps(turns, {
    pii: {
      "email-1": false,
      "name-1": true,
      "address-1": false,
      "sensitive-1": true,
    },
  });
  assert.deepEqual(toggles.pii, {
    "email-1": false,
    "name-1": true,
    "address-1": false,
    "sensitive-1": true,
  });
});

test("preserves decisions across re-detection while safely defaulting new hard PII", () => {
  const detected: ShieldTurn[] = [
    {
      ...turns[0],
      segs: [
        {
          t: "pii",
          id: "new-email-id",
          kind: "email",
          v: "ada@example.com",
        },
        { t: "txt", v: " spoke with " },
        { t: "pii", id: "new-name-id", kind: "name", v: "Ada Lovelace" },
        { t: "txt", v: " from " },
        { t: "pii", id: "new-phone-id", kind: "phone", v: "415-555-2671" },
      ],
    },
  ];

  const toggles = redetectionToggleMaps(
    turns,
    {
      fillers: {},
      meanings: {},
      pii: {
        "email-1": false,
        "name-1": true,
        "sensitive-1": false,
      },
      terms: {},
    },
    detected,
  );

  assert.deepEqual(toggles.pii, {
    "new-email-id": false,
    "new-name-id": true,
    "new-phone-id": true,
  });
});

test("preserves unaffected segment ids and decisions when dictionary terms change", () => {
  const previous: ShieldTurn[] = [
    {
      id: "turn-1",
      sp: "S1",
      start: 0,
      segs: [
        { t: "pii", id: "email-stable", kind: "email", v: "ada@example.com" },
        { t: "txt", v: " said pair a dot" },
      ],
    },
  ];
  const detected = redetectTurnsWithDictionary(previous, [
    { term: "Peridot", heard: "pair a dot", enabled: true },
  ]);
  const email = detected[0]?.segs.find((segment) => segment.t === "pii");
  assert.equal(email?.id, "email-stable");

  const maps = redetectionToggleMaps(
    previous,
    { fillers: {}, meanings: {}, pii: { "email-stable": false }, terms: {} },
    detected,
  );
  assert.equal(maps.pii["email-stable"], false);
  assert.equal(
    detected[0]?.segs.some(
      (segment) => segment.t === "term" && segment.term === "Peridot",
    ),
    true,
  );
});

test("dictionary re-detection preserves accepted manual cleanup segments", () => {
  const previous: ShieldTurn[] = [
    {
      id: "turn-1",
      sp: "S1",
      start: 0,
      segs: [
        {
          t: "pii",
          id: "manual-sensitive",
          kind: "sensitive",
          v: "Project Nightfall",
          manualTag: "sensitive",
        },
        { t: "txt", v: " uses pair a dot" },
      ],
    },
  ];
  const detected = redetectTurnsWithDictionary(previous, [
    { term: "Peridot", heard: "pair a dot", enabled: true },
  ]);

  assert.deepEqual(detected[0]?.segs[0], previous[0]?.segs[0]);
  assert.equal(
    detected[0]?.segs.some(
      (segment) => segment.t === "term" && segment.term === "Peridot",
    ),
    true,
  );
});

test("dictionary re-detection restores legacy automatic language segments", () => {
  const previous: ShieldTurn[] = [
    {
      id: "turn-1",
      sp: "S1",
      start: 0,
      segs: [
        { t: "fill", id: "legacy-fill", v: "Um" },
        { t: "txt", v: ", " },
        { t: "meaning", id: "legacy-meaning", v: "maybe" },
      ],
    },
  ];

  const detected = redetectTurnsWithDictionary(previous, []);

  assert.deepEqual(detected[0]?.segs, [{ t: "txt", v: "Um, maybe" }]);
});

test("new PII follows persisted category protection after re-detection", () => {
  const previous: ShieldTurn[] = [
    {
      id: "turn-1",
      sp: "S1",
      start: 0,
      segs: [{ t: "txt", v: "No identifier yet." }],
    },
  ];
  const detected: ShieldTurn[] = [
    {
      ...previous[0],
      segs: [
        { t: "pii", id: "new-email", kind: "email", v: "ada@example.com" },
      ],
    },
  ];

  const maps = redetectionToggleMaps(
    previous,
    {
      fillers: {},
      meanings: {},
      pii: {},
      piiCategoryProtection: { emails: false },
      terms: {},
    },
    detected,
  );

  assert.equal(maps.pii["new-email"], false);
  assert.equal(maps.piiCategoryProtection?.emails, false);
});
