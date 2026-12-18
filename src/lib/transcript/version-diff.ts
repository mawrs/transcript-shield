import type { CleaningState, TranscriptVersion } from "./project-models";
import type { ShieldSpeaker, ShieldTurn, TurnSegment } from "./types";

export type VersionChangeKind = "added" | "removed";

export type TranscriptVersionSnapshot = Pick<
  TranscriptVersion,
  "title" | "turns" | "speakers" | "cleaningState"
> &
  Partial<
    Pick<
      TranscriptVersion,
      | "appliedDefinitions"
      | "contextDocumentIds"
      | "studySetupSnapshotVersion"
      | "studySetupSnapshot"
    >
  >;

export type TranscriptVersionDiff = {
  segments: Record<string, VersionChangeKind>;
  speakers: Record<string, VersionChangeKind>;
  turns: Record<string, VersionChangeKind>;
  added: number;
  removed: number;
};

const CLEANING_KEYS = ["fillers", "meanings", "pii", "terms"] as const;

function segmentId(segment: TurnSegment): string | null {
  return segment.t === "txt" ? null : segment.id;
}

function segmentsById(turns: ShieldTurn[]): Map<string, TurnSegment> {
  const segments = new Map<string, TurnSegment>();
  for (const turn of turns) {
    for (const segment of turn.segs) {
      const id = segmentId(segment);
      if (id) segments.set(id, segment);
    }
  }
  return segments;
}

function cleaningValue(
  state: CleaningState | undefined,
  key: (typeof CLEANING_KEYS)[number],
  id: string,
): boolean {
  return Boolean(state?.[key]?.[id]);
}

function speakerChanged(
  current: ShieldSpeaker | undefined,
  previous: ShieldSpeaker | undefined,
): boolean {
  return JSON.stringify(current) !== JSON.stringify(previous);
}

export function buildTranscriptVersionDiff(
  current: TranscriptVersionSnapshot,
  previous: TranscriptVersionSnapshot | null,
): TranscriptVersionDiff | null {
  if (!previous) return null;

  const segments: Record<string, VersionChangeKind> = {};
  const speakers: Record<string, VersionChangeKind> = {};
  const turns: Record<string, VersionChangeKind> = {};
  const currentSegments = segmentsById(current.turns);
  const previousSegments = segmentsById(previous.turns);

  for (const [id, segment] of currentSegments) {
    const prior = previousSegments.get(id);
    if (!prior || JSON.stringify(segment) !== JSON.stringify(prior)) {
      segments[id] = "added";
    }
  }

  for (const id of previousSegments.keys()) {
    if (!currentSegments.has(id)) segments[id] = "removed";
  }

  for (const key of CLEANING_KEYS) {
    const ids = new Set([
      ...Object.keys(current.cleaningState?.[key] ?? {}),
      ...Object.keys(previous.cleaningState?.[key] ?? {}),
    ]);
    for (const id of ids) {
      const next = cleaningValue(current.cleaningState, key, id);
      const prior = cleaningValue(previous.cleaningState, key, id);
      if (next === prior) continue;
      segments[id] = next && key !== "terms" ? "removed" : "added";
    }
  }

  const speakerIds = new Set([
    ...Object.keys(current.speakers),
    ...Object.keys(previous.speakers),
  ]);
  for (const id of speakerIds) {
    if (speakerChanged(current.speakers[id], previous.speakers[id])) {
      speakers[id] = current.speakers[id] ? "added" : "removed";
    }
  }

  const previousTurns = new Map(previous.turns.map((turn) => [turn.id, turn]));
  for (const turn of current.turns) {
    const prior = previousTurns.get(turn.id);
    if (!prior) {
      turns[turn.id] = "added";
      continue;
    }
    const currentText = turn.segs.map((segment) => segment.v).join("");
    const previousText = prior.segs.map((segment) => segment.v).join("");
    if (currentText !== previousText) turns[turn.id] = "added";
  }
  for (const turn of previous.turns) {
    if (!current.turns.some((entry) => entry.id === turn.id)) {
      turns[turn.id] = "removed";
    }
  }

  const changes = [
    ...Object.values(segments),
    ...Object.values(speakers),
    ...Object.values(turns),
  ];
  return {
    segments,
    speakers,
    turns,
    added: changes.filter((change) => change === "added").length,
    removed: changes.filter((change) => change === "removed").length,
  };
}
