import type { PiiKind, RedactionSpan } from "./types";
import {
  WORKSPACE_DICTIONARY,
  type WorkspaceDictionaryEntry,
} from "./workspace-dictionary.ts";

const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_PATTERN =
  /(?<!\d)(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}(?!\d)/g;
const SSN_PATTERN = /\b\d{3}-\d{2}-\d{4}\b/g;
const TAX_ID_PATTERN =
  /\b(?:tax(?:payer)?(?: identification)?|TIN|EIN)\s*(?:number|no\.?|ID|#)?\s*:?\s*(?:\d{2}-\d{7}|\d{9})\b/gi;
const CARD_PATTERN = /\b(?:\d[ -]*?){13,19}\b/g;
const BANK_ACCOUNT_PATTERN =
  /\b(?:bank|checking|savings|routing|ABA)\s+(?:account\s+)?(?:number|no\.?|#)?\s*:?\s*\d{6,17}\b/gi;
const ACCOUNT_NUMBER_PATTERN =
  /(?<!bank )(?<!checking )(?<!savings )(?<!routing )\baccount\s+(?:number|no\.?|#)\s*:?\s*[A-Z0-9-]{6,24}\b/gi;
const PASSPORT_PATTERN =
  /\bpassport\s+(?:number|no\.?|#)?\s*:?\s*[A-Z0-9]{6,12}\b/gi;
const DRIVERS_LICENSE_PATTERN =
  /\b(?:driver(?:'s|s)?\s+licen[cs]e|DL)\s+(?:number|no\.?|#)?\s*:?\s*[A-Z0-9-]{5,20}\b/gi;
const DATE_OF_BIRTH_PATTERN =
  /\b(?:date\s+of\s+birth|DOB)\s*:?\s*(?:\d{1,2}[/-]){2}\d{2,4}\b/gi;
const HEALTHCARE_NUMBER_PATTERN =
  /\b(?:health(?:care)?|insurance|Medicare|Medicaid)\s+(?:member\s+|policy\s+)?(?:number|no\.?|ID|#)\s*:?\s*[A-Z0-9-]{5,24}\b/gi;
const MEDICAL_RECORD_NUMBER_PATTERN =
  /\b(?:medical\s+record|health\s+record|MRN)\s*(?:number|no\.?|ID|#)?\s*:?\s*[A-Z0-9-]{5,24}\b/gi;
const IP_ADDRESS_PATTERN =
  /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g;
const MAC_ADDRESS_PATTERN = /\b(?:[0-9A-F]{2}[:-]){5}[0-9A-F]{2}\b/gi;
const USERNAME_PATTERN =
  /(?<![A-Za-z0-9._%+-])@[A-Za-z0-9_][A-Za-z0-9_.-]{2,30}\b|\b(?:username|user\s+name|screen\s+name|handle)\s*(?:is|:|=)?\s*@?[A-Za-z0-9_][A-Za-z0-9_.-]{2,30}\b/gi;
const VEHICLE_ID_PATTERN =
  /\b[A-HJ-NPR-Z0-9]{17}\b|\b(?:license\s+plate|plate\s+number)\s*(?:is|:|#)?\s*[A-Z0-9-]{4,12}\b/gi;
const PRECISE_LOCATION_PATTERN =
  /\b(?:latitude|lat)\s*(?:is|:|=)?\s*-?(?:90(?:\.0+)?|[0-8]?\d(?:\.\d+)?)\s*[,;]?\s*(?:longitude|lon|lng)\s*(?:is|:|=)?\s*-?(?:180(?:\.0+)?|1[0-7]\d(?:\.\d+)?|\d?\d(?:\.\d+)?)\b/gi;
const STREET_SUFFIX =
  "(?:street|avenue|boulevard|road|lane|drive|court|circle|highway|parkway|place|terrace|trail|way|st|ave|blvd|rd|ln|dr|ct|cir|hwy|pkwy|pl|ter)";
const STREET_NAME_WORD = "[A-Za-z0-9][A-Za-z0-9'’\\-]*";
const STREET_ADDRESS_SOURCE = `\\b\\d{1,6}[A-Za-z]?(?:-\\d{1,6})?[ \\t]+(?:${STREET_NAME_WORD}[ \\t]+){1,3}${STREET_SUFFIX}\\b\\.?(?:[ \\t]+(?:N|S|E|W|NE|NW|SE|SW)\\b)?(?:,?[ \\t]+(?:(?:apt|apartment|unit|suite|ste)\\.?[ \\t]+#?[A-Za-z0-9-]+|#[ \\t]*[A-Za-z0-9-]+))?`;
const STREET_ADDRESS_PATTERN = new RegExp(STREET_ADDRESS_SOURCE, "gi");
const STREET_ADDRESS_EXACT = new RegExp(`^${STREET_ADDRESS_SOURCE}$`, "i");

const PII_PLACEHOLDERS: Record<PiiKind, string> = {
  name: "[name]",
  email: "[email]",
  phone: "[phone]",
  ssn: "[ssn]",
  tax_id: "[tax ID]",
  credit_card: "[card]",
  bank_account: "[bank account]",
  account_number: "[account number]",
  passport: "[passport]",
  drivers_license: "[driver license]",
  date_of_birth: "[date of birth]",
  healthcare_number: "[healthcare number]",
  medical_record_number: "[medical record number]",
  ip: "[IP address]",
  mac_address: "[device address]",
  username: "[username]",
  address: "[address]",
  vehicle_id: "[vehicle identifier]",
  precise_location: "[precise location]",
  sensitive: "[sensitive]",
  other: "[redacted]",
};
const IP_ADDRESS_EXACT =
  /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;

/** True when a PII span value is an IPv4 address (upgrades stale `other` kinds). */
export function isIpAddressValue(value: string): boolean {
  return IP_ADDRESS_EXACT.test(value.trim());
}

export function isStreetAddressValue(value: string): boolean {
  return STREET_ADDRESS_EXACT.test(value.trim());
}

const PII_KINDS = new Set<PiiKind>([
  "name",
  "email",
  "phone",
  "ssn",
  "tax_id",
  "credit_card",
  "bank_account",
  "account_number",
  "passport",
  "drivers_license",
  "date_of_birth",
  "healthcare_number",
  "medical_record_number",
  "ip",
  "mac_address",
  "username",
  "address",
  "vehicle_id",
  "precise_location",
  "sensitive",
  "other",
]);

export function resolvePiiKind(kind: string | undefined, value = ""): PiiKind {
  if ((kind === "other" || !kind) && isIpAddressValue(value)) return "ip";
  if ((kind === "other" || !kind) && isStreetAddressValue(value)) {
    return "address";
  }
  return PII_KINDS.has(kind as PiiKind) ? (kind as PiiKind) : "other";
}

export type PiiClassification = "hard" | "possible";

const HARD_PII_KINDS = new Set<PiiKind>([
  "name",
  "email",
  "phone",
  "ssn",
  "tax_id",
  "credit_card",
  "bank_account",
  "account_number",
  "passport",
  "drivers_license",
  "date_of_birth",
  "healthcare_number",
  "medical_record_number",
  "ip",
  "mac_address",
  "username",
  "address",
  "vehicle_id",
  "precise_location",
]);

export function classifyPiiKind(
  kind: string | undefined,
  value = "",
): PiiClassification {
  return HARD_PII_KINDS.has(resolvePiiKind(kind, value)) ? "hard" : "possible";
}

export function piiPlaceholder(kind: string, value = ""): string {
  const resolvedKind = resolvePiiKind(kind, value);
  return PII_PLACEHOLDERS[resolvedKind] ?? PII_PLACEHOLDERS.other;
}

export function safePiiReplacement(
  kind: string,
  value = "",
  replacement?: string,
): string {
  if (classifyPiiKind(kind, value) === "hard") {
    return piiPlaceholder(kind, value);
  }
  return replacement?.trim() || piiPlaceholder(kind, value);
}

/** First Last (and longer) proper-name sequences. */
const NAME_PATTERN = /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+\b/g;

const NAME_BLOCKLIST = new Set([
  "united states",
  "united kingdom",
  "new york",
  "los angeles",
  "san francisco",
  "north america",
  "south america",
  "hong kong",
  "puerto rico",
  "product design",
  "user research",
  "customer success",
  "artificial intelligence",
  "machine learning",
  "quality assurance",
  "human resources",
  "transcript shield",
  "google meet",
  "zoom cloud",
]);

const NAME_LEADING_WORDS = new Set([
  "actually",
  "hello",
  "hi",
  "no",
  "okay",
  "right",
  "so",
  "sure",
  "thanks",
  "the",
  "well",
  "yeah",
  "yes",
]);

const NON_PERSON_SUFFIXES = new Set([
  "agency",
  "bank",
  "banking",
  "college",
  "company",
  "corp",
  "corporation",
  "finance",
  "financial",
  "group",
  "inc",
  "incorporated",
  "institute",
  "laboratory",
  "labs",
  "limited",
  "llc",
  "ltd",
  "research",
  "studio",
  "studios",
  "systems",
  "technologies",
  "technology",
  "university",
]);

let idSeq = 0;

function makeId() {
  idSeq += 1;
  return `r${idSeq.toString(36)}`;
}

function spansFromRegex(
  text: string,
  pattern: RegExp,
  kind: PiiKind,
): RedactionSpan[] {
  const spans: RedactionSpan[] = [];
  const re = new RegExp(pattern.source, pattern.flags);
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    spans.push({
      id: makeId(),
      type: "pii",
      kind,
      original: match[0],
      charStart: match.index,
      charEnd: match.index + match[0].length,
      enabled: true,
    });
  }
  return spans;
}

function spansFromNames(text: string): RedactionSpan[] {
  return spansFromRegex(text, NAME_PATTERN, "name").flatMap((span) => {
    let original = span.original;
    let charStart = span.charStart;
    let words = original.split(/\s+/);

    while (words.length > 2 && NAME_LEADING_WORDS.has(words[0].toLowerCase())) {
      const leading = original.match(/^\S+\s+/)?.[0];
      if (!leading) break;
      original = original.slice(leading.length);
      charStart += leading.length;
      words = original.split(/\s+/);
    }

    const normalized = original.toLowerCase();
    const lastWord = words.at(-1)?.toLowerCase() ?? "";
    if (
      words.length < 2 ||
      NAME_BLOCKLIST.has(normalized) ||
      NON_PERSON_SUFFIXES.has(lastWord)
    ) {
      return [];
    }

    return [{ ...span, original, charStart }];
  });
}

function passesLuhnCheck(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19 || /^(\d)\1+$/.test(digits)) {
    return false;
  }

  let sum = 0;
  let double = false;
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let digit = Number(digits[index]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

function spansFromDictionary(
  text: string,
  dictionary: WorkspaceDictionaryEntry[],
): RedactionSpan[] {
  const spans: RedactionSpan[] = [];

  for (const entry of dictionary) {
    if (!entry.enabled) continue;
    const pattern = entry.heard.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`\\b${pattern}\\b`, "gi");
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
      spans.push({
        id: makeId(),
        type: "term",
        original: match[0],
        charStart: match.index,
        charEnd: match.index + match[0].length,
        enabled: true,
        replacement: entry.term,
        heard: entry.heard,
      });
    }
  }

  return spans;
}

function dedupeSpans(spans: RedactionSpan[]): RedactionSpan[] {
  const seen = new Set<string>();
  return spans.filter((span) => {
    const key = `${span.type}:${span.original}:${span.charStart}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function detectFromTextContent(
  content: string,
  dictionary: WorkspaceDictionaryEntry[] = WORKSPACE_DICTIONARY,
): RedactionSpan[] {
  const addresses = spansFromRegex(content, STREET_ADDRESS_PATTERN, "address");
  const names = spansFromNames(content).filter(
    (name) =>
      !addresses.some(
        (address) =>
          name.charStart < address.charEnd && name.charEnd > address.charStart,
      ),
  );
  return dedupeSpans([
    ...spansFromDictionary(content, dictionary),
    ...spansFromRegex(content, EMAIL_PATTERN, "email"),
    ...spansFromRegex(content, PHONE_PATTERN, "phone"),
    ...spansFromRegex(content, SSN_PATTERN, "ssn"),
    ...spansFromRegex(content, TAX_ID_PATTERN, "tax_id"),
    ...spansFromRegex(content, CARD_PATTERN, "credit_card").filter((span) =>
      passesLuhnCheck(span.original),
    ),
    ...spansFromRegex(content, BANK_ACCOUNT_PATTERN, "bank_account"),
    ...spansFromRegex(content, ACCOUNT_NUMBER_PATTERN, "account_number"),
    ...spansFromRegex(content, PASSPORT_PATTERN, "passport"),
    ...spansFromRegex(content, DRIVERS_LICENSE_PATTERN, "drivers_license"),
    ...spansFromRegex(content, DATE_OF_BIRTH_PATTERN, "date_of_birth"),
    ...spansFromRegex(content, HEALTHCARE_NUMBER_PATTERN, "healthcare_number"),
    ...spansFromRegex(
      content,
      MEDICAL_RECORD_NUMBER_PATTERN,
      "medical_record_number",
    ),
    ...spansFromRegex(content, IP_ADDRESS_PATTERN, "ip"),
    ...spansFromRegex(content, MAC_ADDRESS_PATTERN, "mac_address"),
    ...spansFromRegex(content, USERNAME_PATTERN, "username"),
    ...spansFromRegex(content, VEHICLE_ID_PATTERN, "vehicle_id"),
    ...spansFromRegex(content, PRECISE_LOCATION_PATTERN, "precise_location"),
    ...addresses,
    ...names,
  ]);
}

export function detectedHardPiiSpans(content: string): RedactionSpan[] {
  const spans = detectFromTextContent(content, [])
    .filter(
      (span) =>
        span.type === "pii" &&
        classifyPiiKind(span.kind, span.original) === "hard",
    )
    .sort(
      (a, b) =>
        a.charStart - b.charStart ||
        b.charEnd - b.charStart - (a.charEnd - a.charStart),
    );
  const nonOverlapping: RedactionSpan[] = [];
  let cursor = -1;
  for (const span of spans) {
    if (span.charStart < cursor) continue;
    nonOverlapping.push(span);
    cursor = span.charEnd;
  }
  return nonOverlapping;
}

export function detectedHardPiiCount(content: string): number {
  return detectedHardPiiSpans(content).length;
}

/** Replace every PII span found by the deterministic detector. */
export function scrubDetectedPii(content: string): string {
  const piiSpans = detectFromTextContent(content)
    .filter((span) => span.type === "pii")
    .sort(
      (a, b) =>
        a.charStart - b.charStart ||
        b.charEnd - b.charStart - (a.charEnd - a.charStart),
    );

  if (!piiSpans.length) return content;

  const parts: string[] = [];
  let cursor = 0;
  for (const span of piiSpans) {
    if (span.charStart < cursor) continue;
    parts.push(content.slice(cursor, span.charStart));
    parts.push(piiPlaceholder(span.kind ?? "other"));
    cursor = span.charEnd;
  }
  parts.push(content.slice(cursor));
  return parts.join("");
}
