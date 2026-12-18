import assert from "node:assert/strict";
import { test } from "node:test";
import type { TranscriptVersionSnapshot } from "./version-diff";

const versionDiffModule = "./version-diff.ts";
const { buildTranscriptVersionDiff } = await import(versionDiffModule);

function snapshot(
  fillers: Record<string, boolean>,
  speakerLabel = "Speaker 1",
): TranscriptVersionSnapshot {
  return {
    turns: [
      {
        id: "turn-1",
        sp: "speaker-1",
        start: 0,
        segs: [
          { t: "txt", v: "Well, " },
          { t: "fill", id: "fill-1", v: "um" },
        ],
      },
    ],
    speakers: {
      "speaker-1": { label: speakerLabel, role: "Host" },
    },
    cleaningState: {
      fillers,
      meanings: {},
      pii: {},
      terms: {},
      dictionary: [],
    },
  };
}

test("marks newly applied cleanup as removed", () => {
  const diff = buildTranscriptVersionDiff(
    snapshot({ "fill-1": true }),
    snapshot({ "fill-1": false }),
  );

  assert.equal(diff?.segments["fill-1"], "removed");
  assert.equal(diff?.removed, 1);
});

test("marks restored cleanup and speaker edits as additions", () => {
  const diff = buildTranscriptVersionDiff(
    snapshot({ "fill-1": false }, "Martin"),
    snapshot({ "fill-1": true }),
  );

  assert.equal(diff?.segments["fill-1"], "added");
  assert.equal(diff?.speakers["speaker-1"], "added");
  assert.equal(diff?.added, 2);
});
