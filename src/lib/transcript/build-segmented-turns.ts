import {
  classifyPiiKind,
  detectFromTextContent,
  resolvePiiKind,
} from "./detect.ts";
import {
  piiCategoryForKind,
  resolvePiiCategoryProtection,
} from "./pii-categories.ts";
import type { CleaningState } from "./project-models.ts";
import type { RedactionSpan, ShieldTurn, TurnSegment } from "./types.ts";
import {
  WORKSPACE_DICTIONARY,
  type WorkspaceDictionaryEntry,
} from "./workspace-dictionary.ts";

function refinePiiSegment(seg: TurnSegment): TurnSegment {
  if (seg.t !== "pii") return seg;
  const kind = resolvePiiKind(seg.kind, seg.v);
  return kind === seg.kind ? seg : { ...seg, kind };
}

function normalizeLegacyLanguageSegments(
  segments: TurnSegment[],
): TurnSegment[] {
  const normalized: TurnSegment[] = [];
  for (const segment of segments) {
    const next: TurnSegment =
      (segment.t === "fill" || segment.t === "meaning") &&
      !segment.manualTag &&
      !segment.manualGroup
        ? { t: "txt", v: segment.v }
        : segment;
    const previous = normalized.at(-1);
    if (previous?.t === "txt" && next.t === "txt") {
      previous.v += next.v;
    } else {
      normalized.push(next);
    }
  }
  return normalized;
}

function refineTurnPiiKinds(turn: ShieldTurn): ShieldTurn {
  const normalized = normalizeLegacyLanguageSegments(turn.segs);
  let changed =
    normalized.length !== turn.segs.length ||
    normalized.some((segment, index) => segment !== turn.segs[index]);
  const segs = normalized.map((seg) => {
    const next = refinePiiSegment(seg);
    if (next !== seg) changed = true;
    return next;
  });
  return changed ? { ...turn, segs } : turn;
}

function turnPlainText(turn: ShieldTurn): string {
  return turn.segs.map((seg) => (seg.t === "txt" ? seg.v : seg.v)).join("");
}

function splitTextBySpans(
  text: string,
  spans: ReturnType<typeof detectFromTextContent>,
): TurnSegment[] {
  const localSpans = spans
    .filter((span) => text.includes(span.original))
    .sort((a, b) => text.indexOf(a.original) - text.indexOf(b.original));

  if (!localSpans.length) {
    return [{ t: "txt", v: text }];
  }

  const segments: TurnSegment[] = [];
  let cursor = 0;

  for (const span of localSpans) {
    const idx = text.indexOf(span.original, cursor);
    if (idx === -1) continue;

    if (idx > cursor) {
      segments.push({ t: "txt", v: text.slice(cursor, idx) });
    }

    if (span.type === "filler") {
      segments.push({ t: "fill", id: span.id, v: span.original });
    } else if (span.type === "meaning") {
      segments.push({ t: "meaning", id: span.id, v: span.original });
    } else if (span.type === "pii") {
      segments.push({
        t: "pii",
        id: span.id,
        kind: span.kind ?? "other",
        v: span.original,
      });
    } else if (span.type === "term") {
      segments.push({
        t: "term",
        id: span.id,
        term: span.replacement ?? span.original,
        heard: span.heard ?? span.original,
        v: span.original,
      });
    }

    cursor = idx + span.original.length;
  }

  if (cursor < text.length) {
    segments.push({ t: "txt", v: text.slice(cursor) });
  }

  return segments.length > 0 ? segments : [{ t: "txt", v: text }];
}

export function applyDetectionToTurns(
  turns: ShieldTurn[],
  dictionary: WorkspaceDictionaryEntry[] = WORKSPACE_DICTIONARY,
): ShieldTurn[] {
  return turns.map((turn) => {
    const text = turnPlainText(turn);
    const spans = detectFromTextContent(text, dictionary);
    return { ...turn, segs: splitTextBySpans(text, spans) };
  });
}

function stableSegmentKey(turnId: string, seg: TurnSegment): string | null {
  if (seg.t === "txt") return null;
  if (seg.t === "pii") {
    return `${turnId}:${seg.t}:${resolvePiiKind(seg.kind, seg.v)}:${seg.v}`;
  }
  if (seg.t === "term") {
    return `${turnId}:${seg.t}:${seg.v}:${seg.heard}:${seg.term}`;
  }
  return `${turnId}:${seg.t}:${seg.v}`;
}

export function preserveRedetectedSegmentIds(
  previousTurns: ShieldTurn[],
  detectedTurns: ShieldTurn[],
): ShieldTurn[] {
  const previousIds = new Map<string, string[]>();
  for (const turn of previousTurns) {
    for (const seg of turn.segs) {
      const key = stableSegmentKey(turn.id, seg);
      if (!key || seg.t === "txt") continue;
      const ids = previousIds.get(key) ?? [];
      ids.push(seg.id);
      previousIds.set(key, ids);
    }
  }

  return detectedTurns.map((turn) => ({
    ...turn,
    segs: turn.segs.map((seg) => {
      const key = stableSegmentKey(turn.id, seg);
      if (!key || seg.t === "txt") return seg;
      const id = previousIds.get(key)?.shift();
      return id ? { ...seg, id } : seg;
    }),
  }));
}

export function redetectTurnsWithDictionary(
  previousTurns: ShieldTurn[],
  dictionary: WorkspaceDictionaryEntry[],
): ShieldTurn[] {
  const normalizedTurns = previousTurns.map(refineTurnPiiKinds);
  const detected = normalizedTurns.map((turn) => ({
    ...turn,
    segs: turn.segs.flatMap((seg) => {
      if (seg.t !== "txt" && (seg.t !== "term" || seg.manualTag)) return [seg];
      const text = seg.v;
      const termSpans = detectFromTextContent(text, dictionary).filter(
        (span) => span.type === "term",
      );
      return splitTextBySpans(text, termSpans);
    }),
  }));
  return preserveRedetectedSegmentIds(normalizedTurns, detected);
}

function occupiedRanges(segs: TurnSegment[]): [number, number][] {
  const ranges: [number, number][] = [];
  let offset = 0;
  for (const seg of segs) {
    const len = seg.v.length;
    if (seg.t !== "txt") ranges.push([offset, offset + len]);
    offset += len;
  }
  return ranges;
}

function spansOverlap(
  start: number,
  end: number,
  ranges: [number, number][],
): boolean {
  return ranges.some(([a, b]) => start < b && end > a);
}

function mergeSpansIntoSegments(
  text: string,
  existing: { start: number; end: number; seg: TurnSegment }[],
  newSpans: RedactionSpan[],
): TurnSegment[] {
  const combined = [
    ...existing,
    ...newSpans.map((span, index) => {
      let seg: TurnSegment;
      if (span.type === "filler") {
        seg = { t: "fill", id: span.id || `f${index + 1}`, v: span.original };
      } else if (span.type === "meaning") {
        seg = {
          t: "meaning",
          id: span.id || `m${index + 1}`,
          v: span.original,
        };
      } else if (span.type === "term") {
        seg = {
          t: "term",
          id: span.id || `t${index + 1}`,
          term: span.replacement ?? span.original,
          heard: span.heard ?? span.original,
          v: span.original,
        };
      } else {
        seg = {
          t: "pii",
          id: span.id || `p${index + 1}`,
          kind: span.kind ?? "other",
          v: span.original,
        };
      }
      return { start: span.charStart, end: span.charEnd, seg };
    }),
  ].sort((a, b) => a.start - b.start);

  const segs: TurnSegment[] = [];
  let cursor = 0;
  for (const item of combined) {
    if (item.start > cursor)
      segs.push({ t: "txt", v: text.slice(cursor, item.start) });
    segs.push(item.seg);
    cursor = item.end;
  }
  if (cursor < text.length) segs.push({ t: "txt", v: text.slice(cursor) });
  return segs.length > 0 ? segs : [{ t: "txt", v: text }];
}

/** Adds dictionary and optional regex PII without disturbing existing PII segments. */
export function mergeStaticDetectionsIntoTurns(
  turns: ShieldTurn[],
  options?: {
    includeRegexPii?: boolean;
    dictionary?: WorkspaceDictionaryEntry[];
  },
): ShieldTurn[] {
  const includeRegexPii = options?.includeRegexPii ?? false;

  return turns.map((turn) => {
    const refined = refineTurnPiiKinds(turn);
    const text = turnPlainText(refined);
    const taken = occupiedRanges(refined.segs);
    const existing: { start: number; end: number; seg: TurnSegment }[] = [];
    let offset = 0;
    for (const seg of refined.segs) {
      const len = seg.v.length;
      if (seg.t !== "txt")
        existing.push({
          start: offset,
          end: offset + len,
          seg: refinePiiSegment(seg),
        });
      offset += len;
    }

    const allSpans = detectFromTextContent(text, options?.dictionary);
    const newSpans = allSpans.filter((span) => {
      if (span.type === "pii" && !includeRegexPii) return false;
      return !spansOverlap(span.charStart, span.charEnd, taken);
    });

    if (!newSpans.length) return refined;
    return {
      ...refined,
      segs: mergeSpansIntoSegments(text, existing, newSpans),
    };
  });
}

type CleanupToggleMaps = Pick<
  CleaningState,
  "fillers" | "meanings" | "pii" | "terms"
>;

function hasToggle(
  toggles: Record<string, boolean> | undefined,
  id: string,
): boolean {
  return Boolean(toggles && Object.prototype.hasOwnProperty.call(toggles, id));
}

export function redactionToggleMaps(
  turns: ShieldTurn[],
  existing?: Partial<CleaningState>,
): CleanupToggleMaps {
  const fillers: Record<string, boolean> = {};
  const meanings: Record<string, boolean> = {};
  const pii: Record<string, boolean> = {};
  const terms: Record<string, boolean> = {};
  const categoryProtection = resolvePiiCategoryProtection(
    existing?.piiCategoryProtection,
  );

  for (const turn of turns) {
    for (const seg of turn.segs) {
      if (seg.t === "fill") {
        fillers[seg.id] = hasToggle(existing?.fillers, seg.id)
          ? Boolean(existing?.fillers?.[seg.id])
          : false;
      }
      if (seg.t === "meaning") {
        meanings[seg.id] = hasToggle(existing?.meanings, seg.id)
          ? Boolean(existing?.meanings?.[seg.id])
          : false;
      }
      if (seg.t === "pii") {
        const category = piiCategoryForKind(seg.kind);
        pii[seg.id] = hasToggle(existing?.pii, seg.id)
          ? Boolean(existing?.pii?.[seg.id])
          : classifyPiiKind(seg.kind, seg.v) === "hard" &&
            (!category || categoryProtection[category]);
      }
      if (seg.t === "term") {
        terms[seg.id] = hasToggle(existing?.terms, seg.id)
          ? Boolean(existing?.terms?.[seg.id])
          : false;
      }
    }
  }

  return { fillers, meanings, pii, terms };
}

function segmentDecisionKey(turnId: string, seg: TurnSegment): string | null {
  return stableSegmentKey(turnId, seg);
}

export function redetectionToggleMaps(
  previousTurns: ShieldTurn[],
  previous: CleanupToggleMaps &
    Pick<Partial<CleaningState>, "piiCategoryProtection">,
  detectedTurns: ShieldTurn[],
): CleanupToggleMaps & Pick<Partial<CleaningState>, "piiCategoryProtection"> {
  const decisions = new Map<string, boolean[]>();
  for (const turn of previousTurns) {
    for (const seg of turn.segs) {
      const key = segmentDecisionKey(turn.id, seg);
      if (!key || seg.t === "txt") continue;
      const toggles =
        seg.t === "fill"
          ? previous.fillers
          : seg.t === "meaning"
            ? previous.meanings
            : seg.t === "pii"
              ? previous.pii
              : previous.terms;
      if (!hasToggle(toggles, seg.id)) continue;
      const queue = decisions.get(key) ?? [];
      queue.push(Boolean(toggles[seg.id]));
      decisions.set(key, queue);
    }
  }

  const matched: CleanupToggleMaps = {
    fillers: {},
    meanings: {},
    pii: {},
    terms: {},
  };
  for (const turn of detectedTurns) {
    for (const seg of turn.segs) {
      const key = segmentDecisionKey(turn.id, seg);
      if (!key || seg.t === "txt") continue;
      const decision = decisions.get(key)?.shift();
      if (decision === undefined) continue;
      const toggles =
        seg.t === "fill"
          ? matched.fillers
          : seg.t === "meaning"
            ? matched.meanings
            : seg.t === "pii"
              ? matched.pii
              : matched.terms;
      toggles[seg.id] = decision;
    }
  }
  return {
    ...redactionToggleMaps(detectedTurns, {
      ...matched,
      piiCategoryProtection: previous.piiCategoryProtection,
    }),
    piiCategoryProtection: previous.piiCategoryProtection,
  };
}
