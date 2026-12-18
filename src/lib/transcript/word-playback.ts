import type { ShieldTurn, TurnSegment } from "./types";

export type TurnWordTiming = { v: string; s: number; e: number };

export type WordSegmentMatch = {
  word: TurnWordTiming;
  index: number;
  seg: TurnSegment;
  isFirstInSeg: boolean;
  sourceStart: number;
  sourceEnd: number;
  segmentStart: number;
  segmentEnd: number;
};

const WORD_TOLERANCE_SEC = 0.05;

export function findActiveWord(
  turns: Pick<ShieldTurn, "id" | "words">[],
  time: number,
  enabled: boolean,
): { turnId: string; wordIndex: number } | null {
  if (!enabled) return null;

  for (const turn of turns) {
    const words = turn.words;
    if (!words?.length) continue;

    const wordIndex = words.findIndex(
      (word) =>
        time >= word.s - WORD_TOLERANCE_SEC &&
        time <= word.e + WORD_TOLERANCE_SEC,
    );

    if (wordIndex !== -1) {
      return { turnId: turn.id, wordIndex };
    }
  }

  return null;
}

function segmentRanges(segs: TurnSegment[]) {
  const ranges: { start: number; end: number; seg: TurnSegment }[] = [];
  let offset = 0;
  for (const seg of segs) {
    ranges.push({ start: offset, end: offset + seg.v.length, seg });
    offset += seg.v.length;
  }
  return ranges;
}

/** Map AssemblyAI word timings onto existing redaction segments by character position. */
export function mapWordsToSegments(turn: ShieldTurn): WordSegmentMatch[] {
  const words = turn.words ?? [];
  if (!words.length) return [];

  const fullText = turn.segs.map((seg) => seg.v).join("");
  const ranges = segmentRanges(turn.segs);
  let searchFrom = 0;
  let lastSegKey: string | null = null;

  return words.map((word, index) => {
    let charStart = fullText.indexOf(word.v, searchFrom);
    if (charStart === -1) {
      charStart = searchFrom;
    } else {
      searchFrom = charStart + word.v.length;
    }

    const range = ranges.find((r) => charStart >= r.start && charStart < r.end);
    const seg: TurnSegment = range?.seg ?? { t: "txt", v: word.v };
    const segKey = seg.t === "txt" ? "txt" : seg.id;
    const isFirstInSeg = segKey !== lastSegKey;
    lastSegKey = segKey;

    return {
      word,
      index,
      seg,
      isFirstInSeg,
      sourceStart: charStart,
      sourceEnd: charStart + word.v.length,
      segmentStart: range?.start ?? charStart,
      segmentEnd: range?.end ?? charStart + word.v.length,
    };
  });
}

export function wordNeedsSpace(text: string) {
  return !/[.,!?;:]$/.test(text);
}
