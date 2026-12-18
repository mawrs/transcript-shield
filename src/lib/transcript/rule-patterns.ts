export const HEDGE_TERMS = [
  "maybe",
  "perhaps",
  "possibly",
  "i think",
  "i guess",
  "i feel",
  "sort of",
  "kind of",
  "i mean",
] as const;

export const FREQUENCY_TERMS = [
  "sometimes",
  "rarely",
  "often",
  "usually",
  "always",
  "never",
] as const;

function escapePattern(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function languagePattern(terms: readonly string[], flags = "i"): RegExp {
  return new RegExp(`\\b(?:${terms.map(escapePattern).join("|")})\\b`, flags);
}

export function meaningLanguagePattern(flags = "gi"): RegExp {
  return languagePattern([...HEDGE_TERMS, ...FREQUENCY_TERMS], flags);
}
