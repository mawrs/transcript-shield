import {
  definitionApplicability,
  type ContextDocument,
  type Definition,
  verificationModeForDefinitionKind,
} from "./project-models.ts";
import {
  FREQUENCY_TERMS,
  HEDGE_TERMS,
  languagePattern,
} from "./rule-patterns.ts";
import type { CleaningSession, ShieldTurn } from "./types";

export type StaticCheckStatus =
  "passed" | "failed" | "needs_review" | "requires_media" | "not_applicable";

export type StaticCheckSpanRef = {
  turnId: string;
  segmentId?: string;
  original: string;
};

export type StaticCheckResult = {
  definitionId: string;
  definitionVersion: number;
  kind: Definition["kind"];
  severity: Definition["severity"];
  verificationMode: Definition["verificationMode"];
  applicability: string;
  title: string;
  status: StaticCheckStatus;
  summary: string;
  spans: StaticCheckSpanRef[];
};

const HEDGE_PATTERN = languagePattern(HEDGE_TERMS);
const FREQUENCY_PATTERN = languagePattern(FREQUENCY_TERMS);
const FIGURE_PATTERN =
  /\b\d[\d,]*(?:\.\d+)?%?|\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}(?:,\s*\d{4})?\b/gi;
function turnText(turn: ShieldTurn): string {
  return turn.segs.map((segment) => segment.v).join("");
}

function baseResult(
  definition: Definition,
  status: StaticCheckStatus,
  summary: string,
  spans: StaticCheckSpanRef[],
): StaticCheckResult {
  return {
    definitionId: definition.id,
    definitionVersion: definition.version,
    kind: definition.kind,
    severity: definition.severity,
    verificationMode: verificationModeForDefinitionKind(definition.kind),
    applicability: definitionApplicability(definition),
    title: definition.title,
    status,
    summary,
    spans,
  };
}

function currentText(session: CleaningSession, turn: ShieldTurn): string {
  const state = session.cleaningState;
  return turn.segs
    .map((segment) => {
      if (segment.t === "txt") return segment.v;
      if (segment.t === "fill") {
        return state?.fillers[segment.id] ? "" : segment.v;
      }
      if (segment.t === "meaning") {
        return state?.meanings[segment.id] ? "" : segment.v;
      }
      if (segment.t === "pii") {
        return state?.pii[segment.id] ? "[redacted]" : segment.v;
      }
      if (segment.t === "term") {
        return state?.terms[segment.id] ? segment.term : segment.heard;
      }
      return "";
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function extractLanguageMatches(text: string, pattern: RegExp): string[] {
  const flags = pattern.flags.includes("g")
    ? pattern.flags
    : `${pattern.flags}g`;
  return [...text.matchAll(new RegExp(pattern.source, flags))].map(
    (match) => match[0],
  );
}

function removedMeaningSegmentId(
  session: CleaningSession,
  turn: ShieldTurn,
  value: string,
  pattern: RegExp,
): string | undefined {
  const meanings = session.cleaningState?.meanings ?? {};
  const normalized = value.toLocaleLowerCase("en-US");
  const segment = turn.segs.find(
    (segment) =>
      segment.t === "meaning" &&
      meanings[segment.id] &&
      extractLanguageMatches(segment.v, pattern).some(
        (match) => match.toLocaleLowerCase("en-US") === normalized,
      ),
  );
  return segment?.t === "meaning" ? segment.id : undefined;
}

function evaluateMeaningPreservation(
  definition: Definition,
  session: CleaningSession,
  pattern: RegExp,
  label: string,
): StaticCheckResult {
  const missing: StaticCheckSpanRef[] = [];
  let detected = 0;
  for (const turn of session.turns) {
    const originalMatches = extractLanguageMatches(turnText(turn), pattern);
    detected += originalMatches.length;
    const currentCounts = new Map<string, number>();
    const currentMatches = extractLanguageMatches(
      currentText(session, turn),
      pattern,
    );
    for (const match of currentMatches) {
      const normalized = match.toLocaleLowerCase("en-US");
      currentCounts.set(normalized, (currentCounts.get(normalized) ?? 0) + 1);
    }
    for (const match of originalMatches) {
      const normalized = match.toLocaleLowerCase("en-US");
      const remaining = currentCounts.get(normalized) ?? 0;
      if (remaining > 0) {
        currentCounts.set(normalized, remaining - 1);
        continue;
      }
      missing.push({
        turnId: turn.id,
        segmentId: removedMeaningSegmentId(session, turn, match, pattern),
        original: match,
      });
    }
  }

  if (missing.length > 0) {
    return baseResult(
      definition,
      "failed",
      `${missing.length} ${label}${missing.length === 1 ? "" : "s"} removed from the working transcript.`,
      missing,
    );
  }

  return baseResult(
    definition,
    detected > 0 ? "passed" : "not_applicable",
    detected > 0
      ? `${label[0]?.toUpperCase()}${label.slice(1)}s remain in the working transcript.`
      : `No ${label}s were detected in this transcript.`,
    [],
  );
}

function extractFigures(text: string): string[] {
  return [
    ...text.matchAll(new RegExp(FIGURE_PATTERN.source, FIGURE_PATTERN.flags)),
  ]
    .map((match) => match[0])
    .filter(Boolean);
}

function evaluateFigures(
  definition: Definition,
  session: CleaningSession,
): StaticCheckResult {
  const missing: StaticCheckSpanRef[] = [];
  let detected = 0;
  for (const turn of session.turns) {
    const figures = extractFigures(turnText(turn));
    detected += figures.length;
    const cleaned = currentText(session, turn);
    for (const figure of figures) {
      if (!cleaned.includes(figure)) {
        missing.push({ turnId: turn.id, original: figure });
      }
    }
  }

  if (missing.length > 0) {
    return baseResult(
      definition,
      "failed",
      `${missing.length} figure${missing.length === 1 ? "" : "s"} no longer match the original wording.`,
      missing,
    );
  }
  return baseResult(
    definition,
    detected > 0 ? "passed" : "not_applicable",
    detected > 0
      ? "Detected figures still appear in the working transcript."
      : "No figures were detected in this transcript.",
    [],
  );
}

function enabledCanonicalTerms(session: CleaningSession): string[] {
  const terms = (session.cleaningState?.dictionary ?? [])
    .filter((entry) => entry.enabled)
    .map((entry) => entry.term);
  return [
    ...new Map(
      terms
        .map((term) => term.trim())
        .filter(Boolean)
        .map((term) => [term.toLocaleLowerCase("en-US"), term]),
    ).values(),
  ];
}

function evaluateTerms(
  definition: Definition,
  session: CleaningSession,
): StaticCheckResult {
  const terms = enabledCanonicalTerms(session);
  if (terms.length === 0) {
    return baseResult(
      definition,
      "not_applicable",
      "No enabled terms were found in the study dictionary.",
      [],
    );
  }

  const missing: StaticCheckSpanRef[] = [];
  let detected = 0;
  for (const turn of session.turns) {
    const original = turn.segs
      .map((segment) =>
        segment.t === "term" ? (segment.term ?? segment.v) : segment.v,
      )
      .join("")
      .toLocaleLowerCase("en-US");
    const cleaned = currentText(session, turn).toLocaleLowerCase("en-US");
    for (const term of terms) {
      const normalized = term.toLocaleLowerCase("en-US");
      if (!original.includes(normalized)) continue;
      detected += 1;
      if (!cleaned.includes(normalized)) {
        missing.push({ turnId: turn.id, original: term });
      }
    }
  }

  if (missing.length > 0) {
    return baseResult(
      definition,
      "failed",
      `${missing.length} canonical dictionary term${missing.length === 1 ? "" : "s"} ${missing.length === 1 ? "is" : "are"} missing from the working transcript.`,
      missing,
    );
  }
  return baseResult(
    definition,
    detected > 0 ? "passed" : "not_applicable",
    detected > 0
      ? "Enabled dictionary terms remain in the working transcript."
      : "No enabled dictionary terms appear in this transcript.",
    [],
  );
}

function evaluateDictionary(
  definition: Definition,
  session: CleaningSession,
): StaticCheckResult {
  const terms = session.cleaningState?.terms ?? {};
  const applied: StaticCheckSpanRef[] = [];
  let detected = 0;
  for (const turn of session.turns) {
    for (const segment of turn.segs) {
      if (segment.t !== "term") continue;
      detected += 1;
      if (!terms[segment.id]) continue;
      applied.push({
        turnId: turn.id,
        segmentId: segment.id,
        original: segment.heard,
      });
    }
  }

  if (detected === 0) {
    return baseResult(
      definition,
      "not_applicable",
      "No dictionary replacements were detected in this transcript.",
      [],
    );
  }
  return baseResult(
    definition,
    applied.length > 0 ? "needs_review" : "passed",
    applied.length > 0
      ? `${applied.length} applied dictionary replacement${applied.length === 1 ? "" : "s"} need confirmation.`
      : "Dictionary replacements are present but none are applied.",
    applied,
  );
}

function hasMedia(session: CleaningSession): boolean {
  return Boolean(session.mediaKey) || session.fileKind !== "text";
}

export function evaluateDefinition(
  definition: Definition,
  session: CleaningSession,
  _contexts: ContextDocument[] = [],
): StaticCheckResult {
  void _contexts;
  switch (definition.kind) {
    case "preserve_hedges":
      return evaluateMeaningPreservation(
        definition,
        session,
        HEDGE_PATTERN,
        "hedge marker",
      );
    case "preserve_frequency":
      return evaluateMeaningPreservation(
        definition,
        session,
        FREQUENCY_PATTERN,
        "frequency marker",
      );
    case "preserve_figures":
      return evaluateFigures(definition, session);
    case "preserve_terms":
      return evaluateTerms(definition, session);
    case "review_dictionary":
      return evaluateDictionary(definition, session);
    case "speaker_attribution":
      return baseResult(
        definition,
        hasMedia(session) ? "needs_review" : "requires_media",
        hasMedia(session)
          ? "Media is available; speaker attribution needs human review."
          : "Speaker attribution cannot be verified from text alone.",
        [],
      );
    case "freeform":
      return baseResult(
        definition,
        "needs_review",
        "This custom rule needs human review before export.",
        [],
      );
    default:
      return baseResult(
        definition,
        "not_applicable",
        "No local evaluator is registered for this rule.",
        [],
      );
  }
}

export function evaluateDefinitions(
  definitions: Definition[],
  session: CleaningSession,
  contexts: ContextDocument[] = [],
): StaticCheckResult[] {
  return definitions.map((definition) =>
    evaluateDefinition(definition, session, contexts),
  );
}
