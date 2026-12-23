import assert from "node:assert/strict";
import test from "node:test";
import mammoth from "mammoth";
import {
  buildExportContent,
  createExportFile,
  type TranscriptExportInput,
} from "./transcript-export.ts";
import { redactExportTitle } from "./export-title.ts";
import { sha256Hex } from "./transcript-clipboard.ts";

function exportInput(redacted = true): TranscriptExportInput {
  return {
    docTitle: "Research & Discovery",
    duration: 75,
    speakers: {
      S1: { label: "Speaker A", role: "Moderator" },
      S2: { label: "Speaker B", role: "Participant" },
    },
    turns: [
      {
        id: "u1",
        sp: "S1",
        start: 4,
        segs: [{ t: "txt", v: 'Is "A < B", or not?' }],
      },
      { id: "u2", sp: "S1", start: 9, segs: [{ t: "txt", v: "  " }] },
      {
        id: "u3",
        sp: "S2",
        start: 61.5,
        segs: [
          { t: "txt", v: "Email me at " },
          { t: "pii", id: "p1", kind: "email", v: "sam@example.com" },
        ],
      },
    ],
    fillers: {},
    meanings: {},
    pii: { p1: redacted },
    terms: {},
  };
}

test("text exports skip empty turns and use cleaned text", () => {
  assert.equal(
    buildExportContent("txt", exportInput()),
    'Research & Discovery\nRecorded today · 1:15 · Auto-transcribed\n\n[0:04] Speaker A (Moderator)\nIs "A < B", or not?\n\n[1:01] Speaker B (Participant)\nEmail me at [email]',
  );
  assert.equal(
    buildExportContent("srt", exportInput()),
    '1\n00:00:04,000 --> 00:00:09,000\nSpeaker A: Is "A < B", or not?\n\n2\n00:01:01,500 --> 00:01:15,000\nSpeaker B: Email me at [email]\n',
  );
  assert.equal(
    buildExportContent("csv", exportInput()),
    'start,speaker,role,text\n0:04,Speaker A,Moderator,"Is ""A < B"", or not?"\n1:01,Speaker B,Participant,Email me at [email]',
  );
});

test("Word exports are real .docx files", async () => {
  const file = await createExportFile("docx", exportInput());
  assert.equal(file.fileName, "research-&-discovery.docx");
  assert.match(file.mimeType, /wordprocessingml\.document$/);
  assert.ok(file.payload instanceof Uint8Array);
  assert.equal(file.payloadSha256, await sha256Hex(file.payload));

  const { value } = await mammoth.extractRawText({
    buffer: Buffer.from(file.payload),
  });
  assert.deepEqual(
    value.split("\n").filter(Boolean),
    [
      "Research & Discovery",
      "Recorded today · 1:15 · Auto-transcribed",
      "[0:04] Speaker A (Moderator)",
      'Is "A < B", or not?',
      "[1:01] Speaker B (Participant)",
      "Email me at [email]",
    ],
  );
});

test("every format is blocked while a hard identifier is visible", async () => {
  for (const format of ["docx", "txt", "srt", "csv", "xml"] as const) {
    await assert.rejects(
      createExportFile(format, exportInput(false)),
      /hard identifier/,
    );
  }
});

test("titles keep ordinary words and lose identifiers", () => {
  for (const [title, expected] of [
    ["Customer Interview", "Customer Interview"],
    ["Product Discovery", "Product Discovery"],
    ["Team sync Tuesday", "Team sync Tuesday"],
    ["Jane Smith", "[name]"],
    ["Jane Smith Interview", "[name] Interview"],
    ["Interview With Jane Smith", "Interview With [name]"],
    ["Interview Jane", "Interview [name]"],
    ["Interview with Jane Smith", "Interview with [name]"],
    ["Call with jane@example.com", "Call with [email]"],
    ["Follow up 555-010-0142", "Follow up [phone]"],
  ]) {
    assert.equal(redactExportTitle(title), expected);
    assert.equal(redactExportTitle(expected), expected);
  }
});

test("a title never blocks an export or leaks a name into the file", async () => {
  for (const format of ["docx", "txt", "srt", "csv", "xml"] as const) {
    const plain = await createExportFile(format, {
      ...exportInput(),
      docTitle: "Customer Interview",
    });
    assert.equal(plain.fileName, `customer-interview.${format}`);

    const named = await createExportFile(format, {
      ...exportInput(),
      docTitle: "Jane Smith Interview",
    });
    assert.equal(named.fileName, `name-interview.${format}`);
    const text =
      typeof named.payload === "string"
        ? named.payload
        : (
            await mammoth.extractRawText({ buffer: Buffer.from(named.payload) })
          ).value;
    assert.doesNotMatch(text, /Jane|Smith/);
  }
});

test("a safe title doesn't hide identifiers in the transcript", async () => {
  for (const format of ["docx", "txt", "srt", "csv", "xml"] as const) {
    await assert.rejects(
      createExportFile(format, {
        ...exportInput(false),
        docTitle: "Customer Interview",
      }),
      /hard identifier/,
    );
  }
});
