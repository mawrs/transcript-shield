import assert from "node:assert/strict";
import test from "node:test";
import type { ShieldTurn } from "./types";
import {
  piiCategoryCounts,
  protectAllPiiCategories,
  resolvePiiCategoryProtection,
  setPiiCategoryProtection,
} from "./pii-categories.ts";

const turns: ShieldTurn[] = [
  {
    id: "turn-1",
    sp: "S1",
    start: 0,
    segs: [
      { t: "pii", id: "name-1", kind: "name", v: "Ada Lovelace" },
      { t: "txt", v: " at " },
      { t: "pii", id: "email-1", kind: "email", v: "ada@example.com" },
      { t: "txt", v: " and " },
      { t: "pii", id: "email-2", kind: "email", v: "team@example.com" },
      {
        t: "pii",
        id: "sensitive-1",
        kind: "sensitive",
        v: "personal detail",
      },
    ],
  },
];

test("category preferences default on and preserve persisted choices", () => {
  const preferences = resolvePiiCategoryProtection({ emails: false });

  assert.equal(preferences.names, true);
  assert.equal(preferences.emails, false);
  assert.equal(preferences.precise_locations, true);
});

test("category helpers count and update all matching hard PII", () => {
  const counts = piiCategoryCounts(turns);
  assert.equal(counts.names, 1);
  assert.equal(counts.emails, 2);
  assert.equal(counts.phones, 0);

  const visibleEmails = setPiiCategoryProtection(
    turns,
    { "name-1": true, "email-1": true, "email-2": true },
    "emails",
    false,
  );
  assert.deepEqual(visibleEmails, {
    "name-1": true,
    "email-1": false,
    "email-2": false,
  });

  assert.deepEqual(protectAllPiiCategories(turns, visibleEmails), {
    "name-1": true,
    "email-1": true,
    "email-2": true,
  });
});
