import type {
  ManualCleanupTag,
  PiiKind,
  ShieldTurn,
  TurnSegment,
} from "./types";
import {
  classifyPiiKind,
  piiPlaceholder,
  safePiiReplacement,
} from "./detect.ts";

export type { ManualCleanupTag } from "./types";

export type SegmentSelection = {
  turnId: string;
  start: number;
  end: number;
  original: string;
  piiKind?: PiiKind;
  ranges: { turnId: string; start: number; end: number }[];
};

type NormalizedSourceUnit = {
  value: string;
  turnIndex?: number;
  start?: number;
  end?: number;
  startsSourceCharacter?: boolean;
  endsSourceCharacter?: boolean;
};

const NORMALIZED_WORD_CHARACTER = /[\p{L}\p{M}\p{N}_]/u;
const COMBINING_MARK = /^\p{M}$/u;

type SourceCharacterGroup = {
  value: string;
  start: number;
  end: number;
};

function normalizeValue(value: string): string[] {
  return Array.from(value.normalize("NFKD").toLocaleLowerCase("en-US"));
}

function sourceCharacterGroups(value: string): SourceCharacterGroup[] {
  const groups: SourceCharacterGroup[] = [];
  let offset = 0;
  for (const character of value) {
    const start = offset;
    offset += character.length;
    const previous = groups.at(-1);
    if (previous && COMBINING_MARK.test(character)) {
      previous.value += character;
      previous.end = offset;
    } else {
      groups.push({ value: character, start, end: offset });
    }
  }
  return groups;
}

function normalizedGroupLengths(
  value: string,
  groups: SourceCharacterGroup[],
  normalizedLength: number,
): number[] {
  const independentLengths = groups.map(
    (group) => normalizeValue(group.value).length,
  );
  if (
    independentLengths.reduce((total, length) => total + length, 0) ===
    normalizedLength
  ) {
    return independentLengths;
  }

  let previousBoundary = 0;
  return groups.map((group) => {
    const boundary = normalizeValue(value.slice(0, group.end)).length;
    const length = boundary - previousBoundary;
    previousBoundary = boundary;
    return length;
  });
}

function appendNormalizedValue(
  units: NormalizedSourceUnit[],
  value: string,
  turnIndex?: number,
): void {
  const groups = sourceCharacterGroups(value);
  const normalized = normalizeValue(value);
  const groupLengths = normalizedGroupLengths(value, groups, normalized.length);
  let normalizedOffset = 0;

  groups.forEach((group, groupIndex) => {
    const groupLength = groupLengths[groupIndex];
    const normalizedGroup = normalized.slice(
      normalizedOffset,
      normalizedOffset + groupLength,
    );
    normalizedOffset += groupLength;

    normalizedGroup.forEach((normalizedCharacter, normalizedIndex) => {
      if (/\s/u.test(normalizedCharacter)) {
        const previous = units.at(-1);
        if (previous?.value === " ") {
          if (previous.turnIndex === turnIndex && turnIndex !== undefined) {
            previous.end = group.end;
          }
          return;
        }
        units.push({
          value: " ",
          ...(turnIndex === undefined
            ? {}
            : {
                turnIndex,
                start: group.start,
                end: group.end,
                startsSourceCharacter: true,
                endsSourceCharacter: true,
              }),
        });
        return;
      }

      units.push({
        value: normalizedCharacter,
        ...(turnIndex === undefined
          ? {}
          : {
              turnIndex,
              start: group.start,
              end: group.end,
              startsSourceCharacter: normalizedIndex === 0,
              endsSourceCharacter:
                normalizedIndex === normalizedGroup.length - 1,
            }),
      });
    });
  });
}

/** Normalize values before comparing exact transcript occurrences. */
export function normalizeExactMatch(value: string): string {
  const units: NormalizedSourceUnit[] = [];
  appendNormalizedValue(units, value);
  return units
    .map((unit) => unit.value)
    .join("")
    .trim();
}

function isNormalizedWordCharacter(value: string | undefined): boolean {
  return value ? NORMALIZED_WORD_CHARACTER.test(value) : false;
}

function findNormalizedTarget(
  units: NormalizedSourceUnit[],
  target: string[],
  searchFrom: number,
): number {
  const lastStart = units.length - target.length;
  for (let start = searchFrom; start <= lastStart; start += 1) {
    if (target.every((value, index) => units[start + index].value === value)) {
      return start;
    }
  }
  return -1;
}

function rangesOverlap(
  left: SegmentSelection["ranges"],
  right: SegmentSelection["ranges"],
): boolean {
  return left.some((leftRange) =>
    right.some(
      (rightRange) =>
        leftRange.turnId === rightRange.turnId &&
        leftRange.start < rightRange.end &&
        leftRange.end > rightRange.start,
    ),
  );
}

/** Find non-overlapping, word-bounded occurrences of the same normalized text. */
export function selectionsForNormalizedExactMatches(
  turns: ShieldTurn[],
  source: SegmentSelection,
): SegmentSelection[] {
  const target = normalizeExactMatch(source.original);
  if (!target) return [];

  const units: NormalizedSourceUnit[] = [];
  turns.forEach((turn, turnIndex) => {
    if (turnIndex > 0) appendNormalizedValue(units, " ");
    appendNormalizedValue(
      units,
      turn.segs.map((segment) => segment.v).join(""),
      turnIndex,
    );
  });
  const targetCharacters = Array.from(target);
  const targetLength = targetCharacters.length;
  const requireLeadingBoundary = isNormalizedWordCharacter(targetCharacters[0]);
  const requireTrailingBoundary = isNormalizedWordCharacter(
    targetCharacters.at(-1),
  );
  const matches: SegmentSelection[] = [];
  let searchFrom = 0;

  while (searchFrom <= units.length - targetLength) {
    const start = findNormalizedTarget(units, targetCharacters, searchFrom);
    if (start < 0) break;
    const end = start + targetLength;
    const startsAtSourceBoundary =
      units[start].turnIndex === undefined ||
      units[start].startsSourceCharacter === true;
    const endsAtSourceBoundary =
      units[end - 1].turnIndex === undefined ||
      units[end - 1].endsSourceCharacter === true;
    const hasValidLeadingBoundary =
      !requireLeadingBoundary ||
      !isNormalizedWordCharacter(units[start - 1]?.value);
    const hasValidTrailingBoundary =
      !requireTrailingBoundary || !isNormalizedWordCharacter(units[end]?.value);

    if (
      startsAtSourceBoundary &&
      endsAtSourceBoundary &&
      hasValidLeadingBoundary &&
      hasValidTrailingBoundary
    ) {
      const rangesByTurn = new Map<number, { start: number; end: number }>();
      for (const unit of units.slice(start, end)) {
        if (
          unit.turnIndex === undefined ||
          unit.start === undefined ||
          unit.end === undefined
        ) {
          continue;
        }
        const range = rangesByTurn.get(unit.turnIndex);
        if (range) {
          range.start = Math.min(range.start, unit.start);
          range.end = Math.max(range.end, unit.end);
        } else {
          rangesByTurn.set(unit.turnIndex, {
            start: unit.start,
            end: unit.end,
          });
        }
      }

      const ranges = [...rangesByTurn.entries()]
        .sort(([left], [right]) => left - right)
        .map(([turnIndex, range]) => ({
          turnId: turns[turnIndex].id,
          ...range,
        }));
      if (
        ranges.length > 0 &&
        !matches.some((match) => rangesOverlap(match.ranges, ranges))
      ) {
        const matchedOriginal = ranges
          .map((range) => {
            const turn = turns.find((item) => item.id === range.turnId);
            const text = turn?.segs.map((segment) => segment.v).join("") ?? "";
            return text.slice(range.start, range.end);
          })
          .join("\n");
        matches.push({
          ...ranges[0],
          original: matchedOriginal,
          ...(source.piiKind ? { piiKind: source.piiKind } : {}),
          ranges,
        });
      }
    }

    searchFrom =
      startsAtSourceBoundary &&
      endsAtSourceBoundary &&
      hasValidLeadingBoundary &&
      hasValidTrailingBoundary
        ? end
        : start + 1;
  }

  return matches;
}

function sourcePiiKind(segment: TurnSegment): PiiKind | undefined {
  if (segment.t === "txt") return undefined;
  if (segment.t === "pii") return segment.kind;
  return segment.restoreSegments
    ?.map(sourcePiiKind)
    .find((kind): kind is PiiKind => Boolean(kind));
}

/** Resolve a detected/manual segment id to character ranges across turns. */
export function selectionForSegment(
  turns: ShieldTurn[],
  segmentId: string,
): SegmentSelection | null {
  const ranges: { turnId: string; start: number; end: number }[] = [];
  let primary: { turnId: string; start: number; end: number } | null = null;
  let original = "";
  let piiKind: PiiKind | undefined;

  for (const turn of turns) {
    let offset = 0;
    for (const segment of turn.segs) {
      const start = offset;
      const end = offset + segment.v.length;
      offset = end;
      if (segment.t === "txt" || segment.id !== segmentId) continue;
      ranges.push({ turnId: turn.id, start, end });
      if (!primary) {
        primary = { turnId: turn.id, start, end };
        original = segment.manualGroup?.original ?? segment.v;
        piiKind = sourcePiiKind(segment);
      }
    }
  }

  if (!primary || ranges.length === 0) return null;
  return {
    turnId: primary.turnId,
    start: primary.start,
    end: primary.end,
    original,
    ...(piiKind ? { piiKind } : {}),
    ranges,
  };
}

/** Find every existing manual cleanup that covers the same normalized source. */
export function manualCleanupIdsForNormalizedExactMatch(
  turns: ShieldTurn[],
  source: SegmentSelection,
): string[] {
  const target = normalizeExactMatch(source.original);
  if (!target) return [];

  const ids = new Set<string>();
  for (const turn of turns) {
    for (const segment of turn.segs) {
      if (segment.t !== "txt" && segment.id.startsWith("manual-")) {
        ids.add(segment.id);
      }
    }
  }

  return [...ids].filter((id) => {
    const selection = selectionForSegment(turns, id);
    return (
      selection !== null && normalizeExactMatch(selection.original) === target
    );
  });
}

/** Rebuild a manual cleanup segment with a new tag / replacement. */
export function reapplyManualCleanup(
  turns: ShieldTurn[],
  segmentId: string,
  tag: ManualCleanupTag,
  replacement?: string,
): ShieldTurn[] | null {
  if (!segmentId.startsWith("manual-")) return null;
  const selection = selectionForSegment(turns, segmentId);
  if (!selection) return null;

  const ranges = selection.ranges;
  return turns.map((turn) => {
    const nextTurn = removeManualCleanupSegment(turn, segmentId);
    const rangeIndex = ranges.findIndex((item) => item.turnId === turn.id);
    if (rangeIndex < 0) return nextTurn;
    const range = ranges[rangeIndex];
    const grouped = ranges.length > 1;
    return insertManualCleanupSegment(nextTurn, {
      id: segmentId,
      tag,
      start: range.start,
      end: range.end,
      piiKind: selection.piiKind,
      replacement: rangeIndex === 0 ? replacement : undefined,
      ...(grouped
        ? {
            group: {
              part: rangeIndex === 0 ? "start" : "continuation",
              turnCount: ranges.length,
              ...(rangeIndex === 0 ? { original: selection.original } : {}),
            },
          }
        : {}),
    });
  });
}

export function defaultTagForSegment(
  segment: TurnSegment | undefined,
): ManualCleanupTag {
  if (!segment || segment.t === "txt") return "sensitive";
  if (segment.manualTag) return segment.manualTag;
  if (segment.t === "fill") return "filler";
  if (segment.t === "meaning") return "meaning";
  if (segment.t === "term") return "term";
  if (segment.t === "pii" && segment.kind === "sensitive") return "sensitive";
  if (segment.t === "pii") return "pii";
  return "sensitive";
}

export function defaultReplacementForSegment(
  segment: TurnSegment | undefined,
  tag: ManualCleanupTag,
): string {
  if (!segment || segment.t === "txt") {
    if (tag === "sensitive") return "[sensitive]";
    if (tag === "pii") return "[personal info]";
    return "";
  }
  if (segment.t === "term") return segment.term;
  if (segment.replacement) return segment.replacement;
  if (tag === "sensitive") return "[sensitive]";
  if (tag === "pii") return "[personal info]";
  return "";
}

export function insertManualCleanupSegment(
  turn: ShieldTurn,
  input: {
    id: string;
    tag: ManualCleanupTag;
    start: number;
    end: number;
    piiKind?: PiiKind;
    replacement?: string;
    group?: {
      part: "start" | "continuation";
      turnCount: number;
      original?: string;
    };
  },
): ShieldTurn {
  const text = turn.segs.map((segment) => segment.v).join("");
  if (input.start < 0 || input.end > text.length || input.start >= input.end) {
    return turn;
  }

  const original = text.slice(input.start, input.end);
  const protectsHardPii =
    input.piiKind !== undefined &&
    classifyPiiKind(input.piiKind, original) === "hard";
  const replacement = protectsHardPii
    ? piiPlaceholder(input.piiKind!, original)
    : input.replacement?.trim() || undefined;
  const restoreSegments: TurnSegment[] = [];
  let restoreOffset = 0;
  for (const segment of turn.segs) {
    const segmentStart = restoreOffset;
    const segmentEnd = restoreOffset + segment.v.length;
    restoreOffset = segmentEnd;
    if (segmentEnd <= input.start || segmentStart >= input.end) continue;

    const sliceStart = Math.max(input.start, segmentStart) - segmentStart;
    const sliceEnd = Math.min(input.end, segmentEnd) - segmentStart;
    if (sliceStart === 0 && sliceEnd === segment.v.length) {
      restoreSegments.push(segment);
    } else {
      restoreSegments.push({
        t: "txt",
        v: segment.v.slice(sliceStart, sliceEnd),
      });
    }
  }

  let manualSegment: TurnSegment;
  if (protectsHardPii) {
    manualSegment = {
      t: "pii",
      id: input.id,
      kind: input.piiKind!,
      v: original,
      replacement: safePiiReplacement(
        input.piiKind!,
        original,
        input.replacement,
      ),
      restoreSegments,
      manualTag: "pii",
      ...(input.group ? { manualGroup: input.group } : {}),
    };
  } else if (input.tag === "filler" || input.tag === "remove") {
    manualSegment = {
      t: "fill",
      id: input.id,
      v: original,
      ...(replacement ? { replacement } : {}),
      restoreSegments,
      manualTag: input.tag,
      ...(input.group ? { manualGroup: input.group } : {}),
    };
  } else if (input.tag === "meaning") {
    manualSegment = {
      t: "meaning",
      id: input.id,
      v: original,
      ...(replacement ? { replacement } : {}),
      restoreSegments,
      manualTag: input.tag,
      ...(input.group ? { manualGroup: input.group } : {}),
    };
  } else if (input.tag === "term" || input.tag === "replace") {
    manualSegment = {
      t: "term",
      id: input.id,
      heard: original,
      term: replacement ?? original,
      v: original,
      restoreSegments,
      manualTag: input.tag,
      ...(input.group ? { manualGroup: input.group } : {}),
    };
  } else {
    manualSegment = {
      t: "pii",
      id: input.id,
      kind:
        input.tag === "sensitive" ? "sensitive" : (input.piiKind ?? "other"),
      v: original,
      ...(replacement ? { replacement } : {}),
      restoreSegments,
      manualTag: input.tag,
      ...(input.group ? { manualGroup: input.group } : {}),
    };
  }

  const next: TurnSegment[] = [];
  const append = (segment: TurnSegment) => {
    const previous = next.at(-1);
    if (previous?.t === "txt" && segment.t === "txt") {
      next[next.length - 1] = { t: "txt", v: previous.v + segment.v };
    } else if (segment.v) {
      next.push(segment);
    }
  };
  let offset = 0;
  let inserted = false;

  for (const segment of turn.segs) {
    const segmentStart = offset;
    const segmentEnd = offset + segment.v.length;
    offset = segmentEnd;

    if (segmentEnd <= input.start || segmentStart >= input.end) {
      append(segment);
      continue;
    }
    if (segmentStart < input.start) {
      append({
        t: "txt",
        v: segment.v.slice(0, input.start - segmentStart),
      });
    }
    if (!inserted) {
      append(manualSegment);
      inserted = true;
    }
    if (segmentEnd > input.end) {
      append({
        t: "txt",
        v: segment.v.slice(input.end - segmentStart),
      });
    }
  }

  return inserted ? { ...turn, segs: next } : turn;
}

export function removeManualCleanupSegment(
  turn: ShieldTurn,
  segmentId: string,
): ShieldTurn {
  if (!segmentId.startsWith("manual-")) return turn;

  let removed = false;
  const next: TurnSegment[] = [];
  const append = (segment: TurnSegment) => {
    const previous = next.at(-1);
    if (previous?.t === "txt" && segment.t === "txt") {
      next[next.length - 1] = { t: "txt", v: previous.v + segment.v };
    } else {
      next.push(segment);
    }
  };

  for (const segment of turn.segs) {
    if (segment.t !== "txt" && segment.id === segmentId) {
      if (segment.restoreSegments?.length) {
        segment.restoreSegments.forEach(append);
      } else {
        append({ t: "txt", v: segment.v });
      }
      removed = true;
    } else {
      append(segment);
    }
  }

  return removed ? { ...turn, segs: next } : turn;
}
