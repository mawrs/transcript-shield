import assert from "node:assert/strict";
import test from "node:test";

const exportModule = "./export.ts";
const { buildTranscriptXml, escapeXml } = await import(exportModule);

test("escapeXml escapes XML entities and strips invalid control characters", () => {
  assert.equal(
    escapeXml(`A & B < C > D "quoted" 'single'\u0000`),
    "A &amp; B &lt; C &gt; D &quot;quoted&quot; &apos;single&apos;",
  );
});

test("buildTranscriptXml exports cleaned transcript metadata and turns", () => {
  const xml = buildTranscriptXml({
    title: "Research & discovery",
    durationSeconds: 61.23456,
    turns: [
      {
        startSeconds: 1.25,
        speaker: "Alex <Lead>",
        role: `Research "Lead"`,
        text: "We removed filler & redacted <private> details.",
      },
    ],
  });

  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.doesNotMatch(xml, /<metadata>/);
  assert.match(xml, /<title>Research &amp; discovery<\/title>/);
  assert.match(xml, /<durationSeconds>61\.235<\/durationSeconds>/);
  assert.match(xml, /<turn index="1" startSeconds="1\.25">/);
  assert.match(
    xml,
    /<speaker role="Research &quot;Lead&quot;">Alex &lt;Lead&gt;<\/speaker>/,
  );
  assert.match(
    xml,
    /<text>We removed filler &amp; redacted &lt;private&gt; details\.<\/text>/,
  );
});

test("buildTranscriptXml includes escaped safe metadata when provided", () => {
  const xml = buildTranscriptXml({
    title: "Demo",
    durationSeconds: 12,
    metadata: {
      exportId: "export-456",
      exportedAt: "2026-08-11T20:33:42.641Z",
      projectId: "project-789",
      transcriptId: "abc-123",
      version: 2,
      cleanup: {
        personalInfoRedacted: 9,
        personalInfoTotal: 9,
        fillersRemoved: 15,
        fillersTotal: 15,
        meaningsProtected: 0,
        meaningsTotal: 6,
        dictionaryDone: 5,
        dictionaryTotal: 5,
      },
      contextSourceCount: 2,
    },
    turns: [
      {
        startSeconds: 0,
        speaker: "Speaker A",
        role: "Moderator",
        text: "Hello",
      },
    ],
  });

  assert.match(xml, /<metadata>/);
  assert.match(xml, /<exportId>export-456<\/exportId>/);
  assert.match(xml, /<exportedAt>2026-08-11T20:33:42\.641Z<\/exportedAt>/);
  assert.match(xml, /<projectId>project-789<\/projectId>/);
  assert.match(xml, /<transcriptId>abc-123<\/transcriptId>/);
  assert.match(xml, /<version>2<\/version>/);
  assert.match(
    xml,
    /<cleanup personalInfoRedacted="9" personalInfoTotal="9" fillersRemoved="15" fillersTotal="15" meaningsProtected="0" meaningsTotal="6" dictionaryDone="5" dictionaryTotal="5" \/>/,
  );
  assert.match(xml, /<contextSourceCount>2<\/contextSourceCount>/);
  assert.doesNotMatch(xml, /fileName/);
  assert.doesNotMatch(xml, /<source>/);
  assert.doesNotMatch(xml, /attachment=/);
});
