export type ExportDownloadFormat = "docx" | "txt" | "srt" | "csv" | "xml";

export type XmlTranscriptTurn = {
  startSeconds: number;
  speaker: string;
  role: string;
  text: string;
};

export type XmlTranscriptCleanupStats = {
  personalInfoRedacted: number;
  personalInfoTotal: number;
  fillersRemoved: number;
  fillersTotal: number;
  meaningsProtected: number;
  meaningsTotal: number;
  dictionaryDone: number;
  dictionaryTotal: number;
};

export type XmlTranscriptMetadata = {
  exportId?: string;
  exportedAt?: string;
  projectId?: string;
  transcriptId?: string;
  version?: number;
  cleanup?: XmlTranscriptCleanupStats;
  contextSourceCount?: number;
};

export type XmlTranscript = {
  title: string;
  durationSeconds: number;
  turns: XmlTranscriptTurn[];
  metadata?: XmlTranscriptMetadata;
};

function xmlNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return String(Number(value.toFixed(3)));
}

export function escapeXml(value: unknown): string {
  return String(value ?? "")
    .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\u{10FFFF}]/gu, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildMetadataXml(metadata?: XmlTranscriptMetadata): string {
  if (!metadata) return "";

  const lines: string[] = [];
  if (metadata.exportId) {
    lines.push(`    <exportId>${escapeXml(metadata.exportId)}</exportId>`);
  }
  if (metadata.exportedAt) {
    lines.push(
      `    <exportedAt>${escapeXml(metadata.exportedAt)}</exportedAt>`,
    );
  }
  if (metadata.projectId) {
    lines.push(`    <projectId>${escapeXml(metadata.projectId)}</projectId>`);
  }
  if (metadata.transcriptId) {
    lines.push(
      `    <transcriptId>${escapeXml(metadata.transcriptId)}</transcriptId>`,
    );
  }
  if (metadata.version != null && Number.isFinite(metadata.version)) {
    lines.push(`    <version>${xmlNumber(metadata.version)}</version>`);
  }
  if (metadata.cleanup) {
    const cleanup = metadata.cleanup;
    lines.push(
      `    <cleanup personalInfoRedacted="${xmlNumber(cleanup.personalInfoRedacted)}" personalInfoTotal="${xmlNumber(cleanup.personalInfoTotal)}" fillersRemoved="${xmlNumber(cleanup.fillersRemoved)}" fillersTotal="${xmlNumber(cleanup.fillersTotal)}" meaningsProtected="${xmlNumber(cleanup.meaningsProtected)}" meaningsTotal="${xmlNumber(cleanup.meaningsTotal)}" dictionaryDone="${xmlNumber(cleanup.dictionaryDone)}" dictionaryTotal="${xmlNumber(cleanup.dictionaryTotal)}" />`,
    );
  }
  if (
    metadata.contextSourceCount != null &&
    Number.isFinite(metadata.contextSourceCount)
  ) {
    lines.push(
      `    <contextSourceCount>${xmlNumber(metadata.contextSourceCount)}</contextSourceCount>`,
    );
  }

  if (lines.length === 0) return "";
  return `  <metadata>\n${lines.join("\n")}\n  </metadata>\n`;
}

export function buildTranscriptXml(transcript: XmlTranscript): string {
  const turns = transcript.turns
    .map(
      (
        turn,
        index,
      ) => `    <turn index="${index + 1}" startSeconds="${xmlNumber(turn.startSeconds)}">
      <speaker role="${escapeXml(turn.role)}">${escapeXml(turn.speaker)}</speaker>
      <text>${escapeXml(turn.text)}</text>
    </turn>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<transcript>
${buildMetadataXml(transcript.metadata)}  <title>${escapeXml(transcript.title)}</title>
  <durationSeconds>${xmlNumber(transcript.durationSeconds)}</durationSeconds>
  <turns>
${turns}
  </turns>
</transcript>
`;
}
