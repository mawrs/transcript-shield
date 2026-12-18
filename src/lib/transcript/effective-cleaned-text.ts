import { safePiiReplacement } from "./detect.ts";
import type { ShieldTurn } from "./types";

type ToggleMap = Record<string, boolean>;

type SourceRange = { start: number; end: number };

export type EffectiveCleanedTurn = {
  text: string;
  sourceRanges: SourceRange[];
};

function effectiveSegmentValue(
  seg: ShieldTurn["segs"][number],
  fillers: ToggleMap,
  meanings: ToggleMap,
  pii: ToggleMap,
  terms: ToggleMap,
): string {
  if (seg.t === "txt") return seg.v;
  if (
    (seg.t === "fill" || seg.t === "meaning") &&
    !seg.manualTag &&
    !seg.manualGroup
  ) {
    return seg.v;
  }
  if (seg.manualGroup?.part === "continuation") {
    const applied =
      seg.t === "fill"
        ? fillers[seg.id]
        : seg.t === "meaning"
          ? meanings[seg.id]
          : seg.t === "pii"
            ? pii[seg.id]
            : terms[seg.id];
    if (applied) return "";
  }
  if (seg.t === "fill")
    return fillers[seg.id] ? (seg.replacement ?? "") : seg.v;
  if (seg.t === "meaning")
    return meanings[seg.id] ? (seg.replacement ?? "") : seg.v;
  if (seg.t === "pii")
    return pii[seg.id]
      ? safePiiReplacement(seg.kind, seg.v, seg.replacement)
      : seg.v;
  if (seg.t === "term") return terms[seg.id] ? seg.term : seg.heard;
  return "";
}

/** Build cleaned review text plus a character map back to the raw transcript. */
export function effectiveCleanedTurn(
  turn: ShieldTurn,
  fillers: ToggleMap,
  meanings: ToggleMap,
  pii: ToggleMap,
  terms: ToggleMap,
): EffectiveCleanedTurn {
  const chars: string[] = [];
  const sourceRanges: SourceRange[] = [];
  let rawOffset = 0;

  for (const seg of turn.segs) {
    const value = effectiveSegmentValue(seg, fillers, meanings, pii, terms);
    const mapsDirectly = value === seg.v;
    for (let index = 0; index < value.length; index += 1) {
      chars.push(value[index]);
      sourceRanges.push(
        mapsDirectly
          ? { start: rawOffset + index, end: rawOffset + index + 1 }
          : { start: rawOffset, end: rawOffset + seg.v.length },
      );
    }
    rawOffset += seg.v.length;
  }

  const normalizedChars: string[] = [];
  const normalizedRanges: SourceRange[] = [];
  let pendingWhitespace: SourceRange | null = null;

  for (let index = 0; index < chars.length; index += 1) {
    const range = sourceRanges[index];
    if (/\s/.test(chars[index])) {
      if (normalizedChars.length) {
        pendingWhitespace = pendingWhitespace
          ? { start: pendingWhitespace.start, end: range.end }
          : range;
      }
      continue;
    }

    if (pendingWhitespace) {
      normalizedChars.push(" ");
      normalizedRanges.push(pendingWhitespace);
      pendingWhitespace = null;
    }
    normalizedChars.push(chars[index]);
    normalizedRanges.push(range);
  }

  return { text: normalizedChars.join(""), sourceRanges: normalizedRanges };
}

/** Build the text currently represented by the user's cleaning choices. */
export function effectiveCleanedTurnText(
  turn: ShieldTurn,
  fillers: ToggleMap,
  meanings: ToggleMap,
  pii: ToggleMap,
  terms: ToggleMap,
): string {
  return effectiveCleanedTurn(turn, fillers, meanings, pii, terms).text;
}
