import { detectedHardPiiSpans, piiPlaceholder } from "./detect.ts";

// Leave out words that are also common names, such as Grant, Page, or June.
const TITLE_WORDS = new Set(
  `about and for from of the with
  app call checkout customer customers daily dashboard debrief demo design
  discovery draft engineering feature feedback final focus follow group
  interview interviews intro introduction kickoff marketing meeting mobile
  monthly notes onboarding panel participant participants pilot planning
  pricing product project prototype quarterly recording research retro
  retrospective review roadmap round sales sample session sessions standup
  strategy studies study support survey sync team test testing transcript
  transcripts up usability user users web website weekly workshop
  monday tuesday wednesday thursday friday saturday sunday
  january february march july september october november december`.split(/\s+/),
);

function redactNameMatch(match: string): string {
  const words: string[] = [];
  for (const word of match.split(/\s+/)) {
    const next = TITLE_WORDS.has(word.toLowerCase())
      ? word
      : piiPlaceholder("name");
    if (next === word || words.at(-1) !== next) words.push(next);
  }
  return words.join(" ");
}

export function redactExportTitle(title: string): string {
  let result = "";
  let cursor = 0;
  for (const span of detectedHardPiiSpans(title)) {
    result += title.slice(cursor, span.charStart);
    result +=
      span.kind === "name"
        ? redactNameMatch(span.original)
        : piiPlaceholder(span.kind ?? "other", span.original);
    cursor = span.charEnd;
  }
  return result + title.slice(cursor);
}
