import { detectedHardPiiCount } from "./detect.ts";
import { effectiveCleanedTurnText } from "./effective-cleaned-text.ts";
import {
  buildTranscriptXml,
  escapeXml,
  type ExportDownloadFormat,
  type XmlTranscriptMetadata,
} from "./export.ts";
import { redactExportTitle } from "./export-title.ts";
import { sha256Hex } from "./transcript-clipboard.ts";
import type { CleanupToggles, ShieldSpeaker, ShieldTurn } from "./types";

export type TranscriptExportInput = CleanupToggles & {
  speakers: Record<string, ShieldSpeaker>;
  turns: ShieldTurn[];
  duration: number;
  docTitle: string;
  metadata?: XmlTranscriptMetadata;
};

export type TranscriptExportFile = {
  fileName: string;
  mimeType: string;
  payload: string | Uint8Array<ArrayBuffer>;
  payloadSha256: string;
};

type PreparedTurn = {
  turn: ShieldTurn;
  index: number;
  speaker: ShieldSpeaker;
  text: string;
};

const MIME_TYPES: Record<ExportDownloadFormat, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain;charset=utf-8",
  srt: "text/plain;charset=utf-8",
  csv: "text/csv;charset=utf-8",
  xml: "application/xml;charset=utf-8",
};

export function formatTimestamp(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function srtTime(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  const ms = Math.round((s % 1) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function csvEscape(value: unknown): string {
  const text = String(value ?? "");
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function prepareTurns(input: TranscriptExportInput): PreparedTurn[] {
  const { turns, speakers, fillers, meanings, pii, terms } = input;
  return turns
    .map((turn, index) => ({
      turn,
      index,
      speaker: speakers[turn.sp],
      text: effectiveCleanedTurnText(turn, fillers, meanings, pii, terms),
    }))
    .filter((item) => item.text.trim().length > 0);
}

function summaryLine(duration: number): string {
  return `Recorded today · ${formatTimestamp(duration)} · Auto-transcribed`;
}

function turnHeading({ turn, speaker }: PreparedTurn): string {
  return `[${formatTimestamp(turn.start)}] ${speaker.label} (${speaker.role})`;
}

export function buildExportContent(
  format: ExportDownloadFormat,
  input: TranscriptExportInput,
): string {
  const { turns, duration, metadata } = input;
  const docTitle = redactExportTitle(input.docTitle);
  const preparedTurns = prepareTurns(input);

  if (format === "xml") {
    return buildTranscriptXml({
      title: docTitle,
      durationSeconds: duration,
      metadata,
      turns: preparedTurns.map(({ turn, speaker, text }) => ({
        startSeconds: turn.start,
        speaker: speaker.label,
        role: speaker.role,
        text,
      })),
    });
  }
  if (format === "srt") {
    return preparedTurns
      .map(({ turn, index, speaker, text }, outputIndex) => {
        const end =
          index < turns.length - 1 ? turns[index + 1].start : duration;
        return `${outputIndex + 1}\n${srtTime(turn.start)} --> ${srtTime(end)}\n${speaker.label}: ${text}\n`;
      })
      .join("\n");
  }
  if (format === "csv") {
    return [
      ["start", "speaker", "role", "text"].map(csvEscape).join(","),
      ...preparedTurns.map(({ turn, speaker, text }) =>
        [formatTimestamp(turn.start), speaker.label, speaker.role, text]
          .map(csvEscape)
          .join(","),
      ),
    ].join("\n");
  }
  const body = preparedTurns
    .map((item) => `${turnHeading(item)}\n${item.text}`)
    .join("\n\n");
  return `${docTitle}\n${summaryLine(duration)}\n\n${body}`;
}

/** The title is left out because it's redacted separately, by redactExportTitle. */
export function exportHasVisiblePii(
  format: ExportDownloadFormat,
  input: TranscriptExportInput,
): boolean {
  return buildExportContent(format, { ...input, docTitle: "" })
    .split("\n")
    .some((line) => detectedHardPiiCount(line) > 0);
}

function exportFileName(docTitle: string, format: ExportDownloadFormat) {
  const base = redactExportTitle(docTitle)
    .replace(/[[\]]/g, "")
    .replace(/\s+/g, "-")
    .toLowerCase();
  return `${base}.${format}`;
}

function docxParagraph(text: string, runProperties = "", spacingAfter = 0) {
  return `<w:p><w:pPr><w:spacing w:after="${spacingAfter}"/></w:pPr><w:r><w:rPr>${runProperties}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

async function buildDocx(
  input: TranscriptExportInput,
): Promise<Uint8Array<ArrayBuffer>> {
  const { default: JSZip } = await import("jszip");
  const paragraphs = [
    docxParagraph(
      redactExportTitle(input.docTitle),
      '<w:b/><w:sz w:val="32"/>',
      60,
    ),
    docxParagraph(summaryLine(input.duration), '<w:color w:val="64646E"/>', 240),
    ...prepareTurns(input).flatMap((item) => [
      docxParagraph(turnHeading(item), "<w:b/>"),
      docxParagraph(item.text, "", 200),
    ]),
  ].join("");
  const xmlHeader = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `${xmlHeader}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `${xmlHeader}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    "word/document.xml",
    `${xmlHeader}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  );
  const bytes = await zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
  });
  return new Uint8Array(bytes);
}

export async function createExportFile(
  format: ExportDownloadFormat,
  input: TranscriptExportInput,
): Promise<TranscriptExportFile> {
  if (exportHasVisiblePii(format, input)) {
    throw new Error(
      "Export blocked because the final rendered text contains a hard identifier.",
    );
  }
  const payload =
    format === "docx"
      ? await buildDocx(input)
      : buildExportContent(format, input);
  const payloadSha256 = await sha256Hex(payload);
  if (!payloadSha256) {
    throw new Error("A secure audit fingerprint could not be created.");
  }
  return {
    fileName: exportFileName(input.docTitle, format),
    mimeType: MIME_TYPES[format],
    payload,
    payloadSha256,
  };
}
