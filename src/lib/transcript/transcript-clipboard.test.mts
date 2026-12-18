import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

const { buildTranscriptClipboardText, copyTranscriptXml } =
  await import("./transcript-clipboard.ts");

test("builds a paste-ready XML payload", () => {
  const xml = `<?xml version="1.0"?><transcript><title>Demo</title></transcript>`;
  const text = buildTranscriptClipboardText(xml);

  assert.equal(text, xml);
});

test("copyTranscriptXml reports success when clipboard write works", async () => {
  const writes: string[] = [];
  const previousNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      clipboard: {
        writeText: async (value: string) => {
          writes.push(value);
        },
      },
    },
  });

  try {
    const xml = `<transcript>ok</transcript>`;
    const result = await copyTranscriptXml(xml);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.text, buildTranscriptClipboardText(xml));
    assert.equal(
      result.payloadSha256,
      createHash("sha256").update(result.text).digest("hex"),
    );
    assert.deepEqual(writes, [result.text]);
  } finally {
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: previousNavigator,
    });
  }
});

test("copyTranscriptXml reports failure when clipboard write throws", async () => {
  const previousNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      clipboard: {
        writeText: async () => {
          throw new Error("denied");
        },
      },
    },
  });

  try {
    const result = await copyTranscriptXml(`<transcript>fail</transcript>`);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.match(result.error, /clipboard/i);
  } finally {
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: previousNavigator,
    });
  }
});

test("copyTranscriptXml reports failure when clipboard API is unavailable", async () => {
  const previousNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {},
  });

  try {
    const result = await copyTranscriptXml(`<transcript>missing</transcript>`);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.match(result.error, /not available/i);
  } finally {
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: previousNavigator,
    });
  }
});
