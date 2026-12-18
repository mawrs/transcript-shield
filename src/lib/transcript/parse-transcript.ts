import type { ShieldSpeaker, ShieldTurn } from "./types";
import { speakerLetterLabel } from "./speaker-labels";

function textSegs(text: string) {
  return [{ t: "txt" as const, v: text }];
}

function lineToTurn(
  line: string,
  start: number,
  sp: string,
  id: string,
): ShieldTurn {
  return { id, sp, start, segs: textSegs(line.trim()) };
}

export function parseTranscriptFile(text: string, fileName: string) {
  const base = fileName.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");
  const title = base || "Uploaded transcript";
  const ext = extensionOf(fileName);

  if (ext === "srt") return parseSrt(text, title);
  if (ext === "vtt") return parseVtt(text, title);
  return parsePlain(text, title);
}

function extensionOf(fileName: string): string {
  return (fileName.split(".").pop() ?? "").toLowerCase();
}

function parseSrt(text: string, title: string) {
  const blocks = text.trim().split(/\n\s*\n/);
  const turns: ShieldTurn[] = [];
  const speakers: Record<string, { label: string; role: string }> = {};
  let spIdx = 0;

  for (const block of blocks) {
    const lines = block.trim().split("\n");
    if (lines.length < 2) continue;
    const timeLine = lines.find((l) => l.includes("-->"));
    if (!timeLine) continue;
    const start = srtTimeToSec(timeLine.split("-->")[0].trim());
    const body = lines
      .slice(lines.indexOf(timeLine) + 1)
      .join(" ")
      .trim();
    if (!body) continue;

    let sp = "S1";
    let content = body;
    const colon = body.match(/^([^:]{1,40}):\s*([\s\S]+)$/);
    if (colon) {
      const label = colon[1].trim();
      content = colon[2].trim();
      sp = speakerId(speakers, label);
    } else {
      sp = spIdx % 2 === 0 ? "S1" : "S2";
      spIdx++;
    }

    turns.push(lineToTurn(content, start, sp, `u${turns.length + 1}`));
  }

  if (!turns.length) return parsePlain(text, title);
  return {
    title,
    turns,
    speakers: buildSpeakers(speakers),
    duration: Math.max(...turns.map((t) => t.start)) + 30,
  };
}

function parseVtt(text: string, title: string) {
  const withoutHeader = text.replace(/^WEBVTT[^\n]*\n/i, "");
  const srtLike = withoutHeader
    .replace(
      /(\d{2}:\d{2}:\d{2}\.\d{3}) --> (\d{2}:\d{2}:\d{2}\.\d{3})/g,
      (_, a, b) => {
        const toSrt = (t: string) => t.replace(".", ",");
        return `${toSrt(a)} --> ${toSrt(b)}`;
      },
    )
    .replace(/^(\d+|\d+\.\d+)\s*\n/gm, "");
  return parseSrt(srtLike, title);
}

function srtTimeToSec(t: string) {
  const [h, m, rest] = t.split(":");
  const [s, ms] = rest.split(",");
  return (+h || 0) * 3600 + (+m || 0) * 60 + (+s || 0) + (+ms || 0) / 1000;
}

function speakerId(
  map: Record<string, { label: string; role: string; sourceLabel?: string }>,
  sourceLabel: string,
) {
  const hit = Object.entries(map).find(
    ([, v]) => v.sourceLabel === sourceLabel,
  );
  if (hit) return hit[0];
  const index = Object.keys(map).length;
  const id = `S${index + 1}`;
  map[id] = {
    label: speakerLetterLabel(index),
    sourceLabel,
    role: roleForLabel(sourceLabel, index === 0),
  };
  return id;
}

function roleForLabel(label: string, isFirst: boolean): string {
  const normalized = label.trim().toLowerCase();
  if (
    /^(interviewer|moderator|you|host|facilitator|speaker\s*a)$/.test(
      normalized,
    ) ||
    /\b(interviewer|moderator)\b/.test(normalized)
  ) {
    return "Moderator";
  }
  if (
    /^(participant|respondent|interviewee|speaker\s*[b-z]|\d+)$/.test(
      normalized,
    ) ||
    /^(speaker\s*\d+)$/.test(normalized) ||
    /\b(participant|respondent)\b/.test(normalized)
  ) {
    return "Participant";
  }
  return isFirst ? "Moderator" : "Participant";
}

function buildSpeakers(
  map: Record<string, { label: string; role: string; sourceLabel?: string }>,
): Record<string, ShieldSpeaker> {
  if (!Object.keys(map).length) {
    return {
      S1: { label: speakerLetterLabel(0), role: "Moderator" },
      S2: { label: speakerLetterLabel(1), role: "Participant" },
    };
  }

  const ordered = Object.entries(map).sort(([a], [b]) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
  const mods = ordered.filter(([, sp]) => sp.role === "Moderator");
  const rest = ordered.filter(([, sp]) => sp.role !== "Moderator");
  const out: Record<string, ShieldSpeaker> = {};
  [...mods, ...rest].forEach(([id, sp], index) => {
    out[id] = {
      label: speakerLetterLabel(index),
      role: sp.role || roleForLabel(sp.sourceLabel ?? sp.label, index === 0),
    };
  });
  if (!out.S1) out.S1 = { label: speakerLetterLabel(0), role: "Moderator" };
  return out;
}

function parsePlain(text: string, title: string) {
  const speakers: Record<string, { label: string; role: string }> = {};
  const turns: ShieldTurn[] = [];
  let t = 0;
  let docTitle = title;

  const stamped = [
    ...text.matchAll(
      /\[(\d{1,2}:\d{2})\]\s*([^(\n]+?)(?:\(([^)]+)\))?\s*\n([\s\S]*?)(?=\n\[|\n*$)/g,
    ),
  ];
  if (stamped.length) {
    stamped.forEach((m, i) => {
      const start = timeToSec(m[1]);
      const label = m[2].trim();
      const role = m[3]?.trim() || roleForLabel(label, i === 0);
      const sp = speakerId(speakers, label);
      speakers[sp].role = role;
      const body = m[4].trim().replace(/\s+/g, " ");
      if (body) turns.push(lineToTurn(body, start, sp, `u${turns.length + 1}`));
    });
    if (turns.length) {
      return {
        title: docTitle,
        turns,
        speakers: buildSpeakers(speakers),
        duration: Math.max(...turns.map((x) => x.start)) + 30,
      };
    }
  }

  const lines = text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  let startedDialogue = false;
  let tookTitle = false;
  for (const line of lines) {
    const colon = line.match(/^([^:]{1,48}):\s*(.+)$/);
    if (colon) {
      startedDialogue = true;
      const sp = speakerId(speakers, colon[1].trim());
      turns.push(lineToTurn(colon[2], t, sp, `u${turns.length + 1}`));
      t += 12;
      continue;
    }
    if (
      !tookTitle &&
      !startedDialogue &&
      turns.length === 0 &&
      !Object.keys(speakers).length
    ) {
      docTitle = line;
      tookTitle = true;
      continue;
    }
    turns.push(
      lineToTurn(
        line,
        t,
        turns.length % 2 === 0 ? "S1" : "S2",
        `u${turns.length + 1}`,
      ),
    );
    t += 12;
  }

  if (!turns.length) {
    turns.push(lineToTurn(text.trim() || "(empty file)", 0, "S1", "u1"));
  }

  return {
    title: docTitle,
    turns,
    speakers: buildSpeakers(speakers),
    duration: Math.max(t, 90),
  };
}

function timeToSec(ts: string) {
  const [m, s] = ts.split(":").map(Number);
  return (m || 0) * 60 + (s || 0);
}
