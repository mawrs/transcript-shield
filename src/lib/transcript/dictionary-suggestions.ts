import type { ContextDocument } from "./project-models";
import { dictionaryEntryKey } from "./workspace-dictionary.ts";

export type DictionarySuggestion = {
  id: string;
  sourceId: string;
  sourceTitle: string;
  heard: string;
  term: string;
  reason: "explicit_mapping" | "named_product";
};

const EXPLICIT_PATTERNS = [
  /["“]?([^"”\n=→>-]{2,60})["”]?\s*(?:=>|->|→)\s*["“]?([^"”\n]{2,60})["”]?/g,
  /(?:heard|transcribed)\s+as\s+["“]?([^"”,;]{2,60})["”]?\s*[,;]\s*(?:use|correct(?:ly)?|canonical)\s+["“]?([^"”,;]{2,60})["”]?/gi,
  /(?:canonical|correct(?:ly)?)\s*:\s*([^,;]{2,60})[,;]\s*(?:heard|transcribed)\s+as\s*:\s*([^,;]{2,60})/gi,
] as const;

const PRODUCT_LABEL_PATTERN =
  /^(?:product|brand|platform|tool|service)\s+name\s*:\s*(.{2,60})$/gim;

function cleanValue(value: string): string {
  return value
    .trim()
    .replace(/^["“'‘]+|["”'’.,;:]+$/g, "")
    .replace(/\s+/g, " ");
}

function likelyTerm(value: string): boolean {
  const words = value.split(/\s+/);
  return (
    value.length >= 2 &&
    value.length <= 60 &&
    words.length <= 6 &&
    !/[@\n]|\d{3}[-.\s]\d{3}/.test(value)
  );
}

export function suggestDictionaryTermsFromSources(
  documents: ContextDocument[],
): DictionarySuggestion[] {
  const suggestions = new Map<string, DictionarySuggestion>();
  for (const source of documents) {
    if (!source.included || source.extractionStatus !== "complete") continue;
    let index = 0;
    for (const pattern of EXPLICIT_PATTERNS) {
      for (const match of source.extractedText.matchAll(
        new RegExp(pattern.source, pattern.flags),
      )) {
        const first = cleanValue(match[1] ?? "");
        const second = cleanValue(match[2] ?? "");
        const reversed = pattern === EXPLICIT_PATTERNS[2];
        const heard = reversed ? second : first;
        const term = reversed ? first : second;
        if (!likelyTerm(heard) || !likelyTerm(term)) continue;
        const key = dictionaryEntryKey({ heard, term, enabled: true });
        if (!suggestions.has(key)) {
          suggestions.set(key, {
            id: `${source.id}:mapping:${index++}`,
            sourceId: source.id,
            sourceTitle: source.title,
            heard,
            term,
            reason: "explicit_mapping",
          });
        }
      }
    }

    for (const match of source.extractedText.matchAll(PRODUCT_LABEL_PATTERN)) {
      const term = cleanValue(match[1] ?? "");
      if (!likelyTerm(term)) continue;
      const heard = term.toLocaleLowerCase("en-US");
      const key = dictionaryEntryKey({ heard, term, enabled: true });
      if (!suggestions.has(key)) {
        suggestions.set(key, {
          id: `${source.id}:product:${index++}`,
          sourceId: source.id,
          sourceTitle: source.title,
          heard,
          term,
          reason: "named_product",
        });
      }
    }
  }
  return [...suggestions.values()];
}
