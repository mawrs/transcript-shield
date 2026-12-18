"use client";

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  forwardRef,
  useImperativeHandle,
} from "react";
import {
  Play,
  Pause,
  ChevronDown,
  ShieldCheck,
  Lock,
  Eraser,
  Menu,
  X,
} from "lucide-react";
import {
  loadStudyDictionary,
  loadWorkspaceDictionary,
  saveStudyDictionary,
  saveWorkspaceDictionary,
} from "@/lib/transcript/dictionary-store";
import {
  PLAYGROUND_DEMO_DURATION,
  PLAYGROUND_DEMO_TITLE,
  PLAYGROUND_DEMO_TURNS,
} from "@/lib/transcript/playground-demo-data";
import {
  mergeStaticDetectionsIntoTurns,
  redetectTurnsWithDictionary,
  redetectionToggleMaps,
  redactionToggleMaps,
} from "@/lib/transcript/build-segmented-turns";
import { appendAuditEvent } from "@/lib/transcript/project-store";
import { dictionaryEntryKey } from "@/lib/transcript/workspace-dictionary";
import {
  defaultReplacementForSegment,
  defaultTagForSegment,
  insertManualCleanupSegment,
  manualCleanupIdsForNormalizedExactMatch,
  reapplyManualCleanup,
  removeManualCleanupSegment,
  selectionForSegment,
  selectionsForNormalizedExactMatches,
} from "@/lib/transcript/manual-cleanup";
import { effectiveCleanedTurnText as turnText } from "@/lib/transcript/effective-cleaned-text";
import {
  classifyPiiKind,
  detectedHardPiiCount,
  piiPlaceholder,
  resolvePiiKind,
  safePiiReplacement,
} from "@/lib/transcript/detect";
import {
  PII_CATEGORIES,
  resolvePiiCategoryProtection,
  setPiiCategoryProtection as applyPiiCategoryProtection,
} from "@/lib/transcript/pii-categories";
import {
  findActiveWord,
  mapWordsToSegments,
  wordNeedsSpace,
} from "@/lib/transcript/word-playback";
import {
  copyTranscriptXml,
  sha256Hex,
} from "@/lib/transcript/transcript-clipboard";
import { buildTranscriptXml } from "@/lib/transcript/export";
import {
  evaluateOutboundGuard,
  unresolvedCriticalRuleCount,
} from "@/lib/transcript/export-guards";
import { studyLibraryPath } from "@/lib/transcript/workspace-navigation";
import { cn } from "@/lib/utils";
import { isSegmentDimmed, isTurnDimmed } from "@/lib/transcript/sidebar-focus";
import {
  TranscriptSidebar,
  correctionsDetail,
  piiDetail,
} from "@/components/transcript/transcript-sidebar";
import { TSInAppNav } from "@/components/app/ts-in-app-nav";
import { TSButton } from "@/components/app/ts-button";
import { HighlightCoachmark } from "@/components/transcript/highlight-coachmark";
import { HighlightCleanupPopover } from "@/components/transcript/highlight-cleanup-popover";
import { SpeakerEditPopover } from "@/components/transcript/speaker-edit-popover";
import { ExportModal } from "@/components/transcript/export-modal";
import { DictionaryReview } from "@/components/transcript/dictionary-review";
import { PrivacyProtection } from "@/components/transcript/privacy-protection";
import { RulesChecklist } from "@/components/transcript/rules-checklist";
import { TranscriptReviewRail } from "@/components/transcript/transcript-review-rail";
import "./transcript-editor.css";

const c = {
  bg: "#fafbfc",
  surface: "#ffffff",
  sunken: "#f0f0f3",
  ink: "#171721",
  inkSoft: "#64646e",
  muted: "#70707d",
  line: "#e2e2e8",
  lineStrong: "#d4d4dc",
  peridot: "#5266eb",
  peridotDeep: "#4354d4",
  peridotTint: "#eef2ff",
  peridotGlow: "#9cb4e8",
  amber: "#5266eb",
  amberTint: "#eef2ff",
  blue: "#5266eb",
  blueTint: "#eef2ff",
  fillerInk: "#9090a0",
};
const F = {
  ui: "var(--font-sans)",
  read: "'Newsreader', Georgia, 'Times New Roman', serif",
  mono: "var(--font-mono)",
};

const DEMO_TURNS = PLAYGROUND_DEMO_TURNS;
const DEMO_DURATION = PLAYGROUND_DEMO_DURATION;
const DEMO_DOC_TITLE = PLAYGROUND_DEMO_TITLE;
const EMPTY_RULE_CHECKS = [];
const EMPTY_CONTEXT_SOURCE_NAMES = [];
const DEFAULT_SPEAKERS = {
  S1: { label: "Speaker A", role: "Moderator" },
  S2: { label: "Speaker B", role: "Participant" },
};
const PII_LABEL = {
  name: "Name",
  email: "Email address",
  phone: "Phone number",
  ssn: "SSN",
  tax_id: "Tax ID",
  credit_card: "Card number",
  bank_account: "Bank account",
  account_number: "Account number",
  passport: "Passport number",
  drivers_license: "Driver license",
  date_of_birth: "Date of birth",
  healthcare_number: "Healthcare ID",
  medical_record_number: "Medical record number",
  ip: "IP address",
  mac_address: "Device address",
  username: "Username",
  address: "Street address",
  vehicle_id: "Vehicle identifier",
  precise_location: "Precise location",
  sensitive: "Sensitive non-PII",
  other: "Personal info",
};
const PII_DESCRIPTION = {
  name: "Cleared from the transcript and anything you share.",
  email: "Cleared from the transcript and anything you share.",
  phone: "Cleared from the transcript and anything you share.",
  ssn: "Cleared from the transcript and anything you share.",
  credit_card: "Cleared from the transcript and anything you share.",
  ip: "Cleared from the transcript and anything you share.",
  address: "Cleared from the transcript and anything you share.",
  sensitive: "Cleared from the transcript and anything you share.",
  other: "Cleared from the transcript and anything you share.",
};
function highlightPopoverCopy(seg) {
  if (!seg || seg.t === "txt") {
    return {
      title: "Custom Cleanup",
      category: "Custom",
      description:
        "Choose how this text should appear in the cleaned transcript.",
    };
  }
  if (seg.t === "pii") {
    const kind = resolvePiiKind(seg.kind, seg.v);
    return {
      title: PII_LABEL[kind] ?? "Personal info",
      category: "PII",
      description:
        PII_DESCRIPTION[kind] ??
        "Cleared from the transcript and anything you share.",
    };
  }
  if (seg.t === "fill") {
    return {
      title: "Filler Word",
      category: "Filler",
      description:
        "Trimmed from the reading copy. The audio still has every word, so playback never changes.",
    };
  }
  if (seg.t === "meaning") {
    return {
      title: "Meaning Marker",
      category: "Meaning",
      description:
        "Signals uncertainty or frequency. Kept in the export to preserve the speaker's intent.",
    };
  }
  if (seg.t === "term") {
    return {
      title: "Transcription Fix",
      category: "Dictionary",
      description: `Heard as “${seg.heard}”. Corrects to “${seg.term}”.`,
    };
  }
  return {
    title: "Custom Cleanup",
    category: "Custom",
    description:
      "Choose how this text should appear in the cleaned transcript.",
  };
}
const WAVE = Array.from({ length: 72 }, (_, i) => {
  const a =
    Math.sin(i * 0.7) * 0.5 +
    Math.sin(i * 0.23) * 0.35 +
    Math.sin(i * 0.9) * 0.18;
  return 0.22 + Math.abs(a) * 0.72;
});
const fmt = (s) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function sourceOffsetForBoundary(node, offset, edge) {
  const element = node instanceof Element ? node : node.parentElement;
  const sourceElement = element?.closest("[data-source-start]");
  if (!sourceElement) return null;

  const sourceStart = Number(sourceElement.dataset.sourceStart);
  const sourceEnd = Number(sourceElement.dataset.sourceEnd);
  if (!Number.isFinite(sourceStart) || !Number.isFinite(sourceEnd)) return null;
  if (sourceElement.dataset.sourceDirect !== "true") {
    return edge === "start" ? sourceStart : sourceEnd;
  }

  const prefix = document.createRange();
  prefix.selectNodeContents(sourceElement);
  prefix.setEnd(node, offset);
  const localOffset = Math.min(
    prefix.toString().length,
    sourceEnd - sourceStart,
  );
  return sourceStart + localOffset;
}

function splitDocTitle(docTitle) {
  if (docTitle.includes(" · ")) return docTitle.split(" · ");
  if (docTitle.includes(" - ")) return docTitle.split(" - ");
  return [docTitle];
}

function srtTime(s) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  const ms = Math.round((s % 1) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function csvEscape(value) {
  const text = String(value ?? "");
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function buildExportContent(
  format,
  speakers,
  fillers,
  meanings,
  pii,
  terms,
  turns,
  duration,
  docTitle,
  exportMeta,
) {
  const preparedTurns = turns.reduce((prepared, turn, index) => {
    const item = {
      turn,
      index,
      speaker: speakers[turn.sp],
      text: turnText(turn, fillers, meanings, pii, terms),
    };
    if (item.text.trim().length > 0) prepared.push(item);
    return prepared;
  }, []);

  if (format === "xml") {
    return buildTranscriptXml({
      title: docTitle,
      durationSeconds: duration,
      metadata: exportMeta,
      turns: preparedTurns.map(({ turn, speaker, text }) => ({
        startSeconds: turn.start,
        speaker: speaker.label,
        role: speaker.role,
        text,
      })),
    });
  }
  if (format === "srt") {
    return preparedTurns
      .map(({ turn, index, speaker, text }, outputIndex) => {
        const end =
          index < turns.length - 1 ? turns[index + 1].start : duration;
        return `${outputIndex + 1}\n${srtTime(turn.start)} --> ${srtTime(end)}\n${speaker.label}: ${text}\n`;
      })
      .join("\n");
  }
  if (format === "csv") {
    const rows = [
      ["start", "speaker", "role", "text"].map(csvEscape).join(","),
      ...preparedTurns.map(({ turn, speaker, text }) =>
        [fmt(turn.start), speaker.label, speaker.role, text]
          .map(csvEscape)
          .join(","),
      ),
    ];
    return rows.join("\n");
  }
  const header = `${docTitle}\nRecorded today · ${fmt(duration)} · Auto-transcribed\n\n`;
  const body = preparedTurns
    .map(({ turn, speaker, text }) => {
      return `[${fmt(turn.start)}] ${speaker.label} (${speaker.role})\n${text}`;
    })
    .join("\n\n");
  return header + body;
}

async function downloadExport(
  format,
  speakers,
  fillers,
  meanings,
  pii,
  terms,
  turns,
  duration,
  docTitle,
  exportMeta,
  onPrepared = null,
) {
  const content = buildExportContent(
    format,
    speakers,
    fillers,
    meanings,
    pii,
    terms,
    turns,
    duration,
    docTitle,
    exportMeta,
  );
  if (detectedHardPiiCount(content) > 0) {
    throw new Error(
      "Export blocked because the final rendered text contains a hard identifier.",
    );
  }
  const base = docTitle.replace(/\s+/g, "-").toLowerCase();
  const specs = {
    docx: {
      ext: "doc",
      mime: "application/msword",
      body: `<html><head><meta charset="utf-8"></head><body><pre>${content.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre></body></html>`,
    },
    txt: { ext: "txt", mime: "text/plain;charset=utf-8", body: content },
    srt: { ext: "srt", mime: "text/plain;charset=utf-8", body: content },
    csv: { ext: "csv", mime: "text/csv;charset=utf-8", body: content },
    xml: { ext: "xml", mime: "application/xml;charset=utf-8", body: content },
  };
  const { ext, mime, body } = specs[format];
  const payload = format === "docx" ? "\ufeff" + body : body;
  const payloadSha256 = await sha256Hex(payload);
  if (!payloadSha256) {
    throw new Error("A secure audit fingerprint could not be created.");
  }
  const fileName = `${base}.${ext}`;
  await onPrepared?.({ fileName, payloadSha256 });

  const blob = new Blob([payload], {
    type: mime,
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

const TranscriptEditor = forwardRef(function TranscriptEditor(
  {
    embedded = false,
    chrome = true,
    session = null,
    user = null,
    authUser = null,
    onLogin = null,
    mediaUrl = null,
    mediaFileName = null,
    mediaKind = "text",
    onWorkspaceChange = null,
    sidebarFocus = null,
    ruleChecks = EMPTY_RULE_CHECKS,
    contextSourceNames = EMPTY_CONTEXT_SOURCE_NAMES,
    setupUpdateAvailable = false,
    setupUpdateBusy = false,
    setupUpdateLabel = "Study setup updated",
    onApplySetupUpdate = null,
    studyId = undefined,
    storageAccountId = null,
    readOnly = false,
    versionDiff = null,
    onClipboardExport = null,
    onDownloadExport = null,
  },
  ref,
) {
  const initialDictionary =
    session?.cleaningState?.dictionary ??
    (!readOnly && storageAccountId && session?.projectId
      ? loadStudyDictionary(storageAccountId, session.projectId)
      : loadWorkspaceDictionary(storageAccountId));
  const turnsInitial = redetectTurnsWithDictionary(
    mergeStaticDetectionsIntoTurns(session?.turns ?? DEMO_TURNS, {
      includeRegexPii: true,
      dictionary: initialDictionary,
    }),
    initialDictionary,
  );
  const duration = session?.duration ?? DEMO_DURATION;
  const docTitle = session?.title ?? DEMO_DOC_TITLE;
  const titleParts = splitDocTitle(docTitle);
  const initialToggleMaps = redactionToggleMaps(
    turnsInitial,
    session?.cleaningState,
  );

  const [turns, setTurns] = useState(turnsInitial);
  const [view, setView] = useState("cleaned");
  const [speakers, setSpeakers] = useState(
    session?.speakers ?? DEFAULT_SPEAKERS,
  );
  const [editingSp, setEditingSp] = useState(null);
  const [fillers, setFillers] = useState(() => initialToggleMaps.fillers);
  const [meanings, setMeanings] = useState(() => initialToggleMaps.meanings);
  const [pii, setPii] = useState(() => initialToggleMaps.pii);
  const [piiCategoryProtection, setPiiCategoryProtection] = useState(() =>
    resolvePiiCategoryProtection(session?.cleaningState?.piiCategoryProtection),
  );
  const [terms, setTerms] = useState(() => initialToggleMaps.terms);
  const [dictionaryEntries, setDictionaryEntries] = useState(initialDictionary);
  const [pop, setPop] = useState(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportContext, setExportContext] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pendingActionRef = useRef(null);
  const appRef = useRef(null);
  const ruleTargetElementsRef = useRef([]);
  const [compact, setCompact] = useState(false);
  const [reviewDrawer, setReviewDrawer] = useState(false);

  const navigateToRuleSpan = useCallback((span) => {
    const root = appRef.current;
    if (!root) return;

    for (const element of ruleTargetElementsRef.current) {
      element.classList.remove("pd-rule-target");
    }

    const segmentMatches = span.segmentId
      ? [...root.querySelectorAll("[data-segment-id]")].filter(
          (element) => element.dataset.segmentId === span.segmentId,
        )
      : [];
    const turnMatch = [...root.querySelectorAll("[data-turn-id]")].find(
      (element) => element.dataset.turnId === span.turnId,
    );
    const targets = segmentMatches.length
      ? segmentMatches
      : turnMatch
        ? [turnMatch]
        : [];

    for (const element of targets) {
      element.classList.add("pd-rule-target");
    }
    ruleTargetElementsRef.current = targets;
    targets[0]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  const requireAuth = useCallback(
    (action) => {
      if (user || !onLogin) {
        action();
        return;
      }
      pendingActionRef.current = action;
      onLogin();
    },
    [user, onLogin],
  );

  useEffect(() => {
    const el = appRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const w = entry.contentRect.width;
      const isCompact = w < 768;
      setCompact(isCompact);
      setReviewDrawer(w <= 1248);
      if (!isCompact) setSidebarOpen(false);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const mediaRef = useRef(null);
  const hasMedia = Boolean(mediaUrl);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const timeRef = useRef(0);
  const [mediaDuration, setMediaDuration] = useState(0);
  const effectiveDuration = mediaDuration || duration;

  useEffect(() => {
    timeRef.current = t;
  }, [t]);

  // Fake clock only when there is no real media element to drive playback.
  useEffect(() => {
    if (hasMedia || !playing) return;
    const iv = setInterval(() => {
      const next = Math.min(duration, timeRef.current + 0.12);
      timeRef.current = next;
      setT(next);
      if (next >= duration) setPlaying(false);
    }, 70);
    return () => clearInterval(iv);
  }, [playing, duration, hasMedia]);

  const toggle = useCallback(() => {
    const el = mediaRef.current;
    if (hasMedia && el) {
      if (el.paused) el.play().catch(() => {});
      else el.pause();
      return;
    }
    setPlaying((p) => !p);
  }, [hasMedia, setPlaying]);

  const seekTo = useCallback(
    (sec) => {
      const el = mediaRef.current;
      if (hasMedia && el) {
        el.currentTime = sec;
        el.play().catch(() => {});
        return;
      }
      setT(sec);
      setPlaying(true);
    },
    [hasMedia, setT, setPlaying],
  );

  const activeTurn =
    [...turns].reverse().find((tr) => tr.start <= t)?.id ?? null;
  const activeWordLoc = useMemo(
    () => findActiveWord(turns, t, hasMedia),
    [turns, t, hasMedia],
  );
  const activeWordRef = useRef(null);

  useEffect(() => {
    if (!hasMedia || !activeWordRef.current) return;
    activeWordRef.current.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [activeWordLoc?.turnId, activeWordLoc?.wordIndex, hasMedia]);

  const closePop = useCallback(() => setPop(null), [setPop]);

  const handleTextSelection = () => {
    if (readOnly) return;
    requestAnimationFrame(() => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0)
        return;

      const range = selection.getRangeAt(0);
      const startElement =
        range.startContainer instanceof Element
          ? range.startContainer
          : range.startContainer.parentElement;
      const endElement =
        range.endContainer instanceof Element
          ? range.endContainer
          : range.endContainer.parentElement;
      const startTurn = startElement?.closest(".pd-turn-text");
      const endTurn = endElement?.closest(".pd-turn-text");
      if (!startTurn || !endTurn) return;

      const startTurnIndex = turns.findIndex(
        (item) => item.id === startTurn.dataset.turnId,
      );
      const endTurnIndex = turns.findIndex(
        (item) => item.id === endTurn.dataset.turnId,
      );
      if (startTurnIndex < 0 || endTurnIndex < startTurnIndex) return;

      const selectionStart = sourceOffsetForBoundary(
        range.startContainer,
        range.startOffset,
        "start",
      );
      const selectionEnd = sourceOffsetForBoundary(
        range.endContainer,
        range.endOffset,
        "end",
      );
      if (
        selectionStart == null ||
        selectionEnd == null ||
        (startTurn === endTurn && selectionStart >= selectionEnd)
      )
        return;

      const selectedTurns = turns.slice(startTurnIndex, endTurnIndex + 1);
      const ranges = selectedTurns.map((turn, index) => {
        const text = turn.segs.map((segment) => segment.v).join("");
        return {
          turnId: turn.id,
          start: index === 0 ? selectionStart : 0,
          end: index === selectedTurns.length - 1 ? selectionEnd : text.length,
          text,
        };
      });
      const original = ranges
        .map((item) => item.text.slice(item.start, item.end))
        .join("\n")
        .trim();
      if (original.length < 2 || original.length > 1200) return;

      const clientRects = Array.from(range.getClientRects());
      const rect = clientRects.at(-1) ?? range.getBoundingClientRect();
      setPop({
        kind: "create",
        turnId: ranges[0].turnId,
        start: selectionStart,
        end: selectionEnd,
        ranges: ranges.map(({ turnId, start, end }) => ({
          turnId,
          start,
          end,
        })),
        turnCount: ranges.length,
        original,
        rect,
      });
    });
  };

  const applyManualCleanup = (selection, tag, replacement) => {
    const id = `manual-${globalThis.crypto.randomUUID()}`;
    const effectiveTag =
      selection.piiKind &&
      classifyPiiKind(selection.piiKind, selection.original) === "hard"
        ? "pii"
        : tag;
    const ranges = selection.ranges ?? [
      {
        turnId: selection.turnId,
        start: selection.start,
        end: selection.end,
      },
    ];
    setTurns((current) =>
      current.map((turn) => {
        const rangeIndex = ranges.findIndex((item) => item.turnId === turn.id);
        if (rangeIndex < 0) return turn;
        const range = ranges[rangeIndex];
        const grouped = ranges.length > 1;
        return insertManualCleanupSegment(turn, {
          id,
          tag: effectiveTag,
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
      }),
    );
    if (effectiveTag === "filler" || effectiveTag === "remove") {
      setFillers((current) => ({ ...current, [id]: true }));
    } else if (effectiveTag === "meaning") {
      setMeanings((current) => ({ ...current, [id]: true }));
    } else if (effectiveTag === "term" || effectiveTag === "replace") {
      setTerms((current) => ({ ...current, [id]: true }));
    } else {
      setPii((current) => ({ ...current, [id]: true }));
    }
    closePop();
  };

  const applyManualCleanupEverywhere = (selection, tag, replacement) => {
    const effectiveTag =
      selection.piiKind &&
      classifyPiiKind(selection.piiKind, selection.original) === "hard"
        ? "pii"
        : tag;
    const existingManualIds = manualCleanupIdsForNormalizedExactMatch(
      turns,
      selection,
    );
    const baseTurns = turns.map((turn) =>
      existingManualIds.reduce(
        (current, id) => removeManualCleanupSegment(current, id),
        turn,
      ),
    );
    const selections = selectionsForNormalizedExactMatches(
      baseTurns,
      selection,
    );
    if (selections.length === 0) return;

    const cleanupIds = selections.map(
      () => `manual-${globalThis.crypto.randomUUID()}`,
    );
    let nextTurns = baseTurns;
    selections.forEach((match, matchIndex) => {
      const id = cleanupIds[matchIndex];
      nextTurns = nextTurns.map((turn) => {
        const rangeIndex = match.ranges.findIndex(
          (item) => item.turnId === turn.id,
        );
        if (rangeIndex < 0) return turn;
        const range = match.ranges[rangeIndex];
        const grouped = match.ranges.length > 1;
        return insertManualCleanupSegment(turn, {
          id,
          tag: effectiveTag,
          start: range.start,
          end: range.end,
          piiKind: match.piiKind,
          replacement: rangeIndex === 0 ? replacement : undefined,
          ...(grouped
            ? {
                group: {
                  part: rangeIndex === 0 ? "start" : "continuation",
                  turnCount: match.ranges.length,
                  ...(rangeIndex === 0 ? { original: match.original } : {}),
                },
              }
            : {}),
        });
      });
    });
    setTurns(nextTurns);

    const appliedIds = Object.fromEntries(cleanupIds.map((id) => [id, true]));
    if (effectiveTag === "filler" || effectiveTag === "remove") {
      setFillers((current) => ({ ...current, ...appliedIds }));
    } else if (effectiveTag === "meaning") {
      setMeanings((current) => ({ ...current, ...appliedIds }));
    } else if (effectiveTag === "term" || effectiveTag === "replace") {
      setTerms((current) => ({ ...current, ...appliedIds }));
    } else {
      setPii((current) => ({ ...current, ...appliedIds }));
    }
    closePop();
  };

  const undoManualCleanup = (segmentId) => {
    setTurns((current) =>
      current.map((turn) => removeManualCleanupSegment(turn, segmentId)),
    );
    const removeToggle = (setter) => {
      setter((current) => {
        const next = { ...current };
        delete next[segmentId];
        return next;
      });
    };
    removeToggle(setFillers);
    removeToggle(setMeanings);
    removeToggle(setPii);
    removeToggle(setTerms);
    closePop();
  };

  const syncManualToggle = (segmentId, tag) => {
    const removeToggle = (setter) => {
      setter((current) => {
        if (!(segmentId in current)) return current;
        const next = { ...current };
        delete next[segmentId];
        return next;
      });
    };
    removeToggle(setFillers);
    removeToggle(setMeanings);
    removeToggle(setPii);
    removeToggle(setTerms);
    if (tag === "filler" || tag === "remove") {
      setFillers((current) => ({ ...current, [segmentId]: true }));
    } else if (tag === "meaning") {
      setMeanings((current) => ({ ...current, [segmentId]: true }));
    } else if (tag === "term" || tag === "replace") {
      setTerms((current) => ({ ...current, [segmentId]: true }));
    } else {
      setPii((current) => ({ ...current, [segmentId]: true }));
    }
  };

  const reapplyManual = (segmentId, tag, replacement) => {
    setTurns((current) => {
      const next = reapplyManualCleanup(current, segmentId, tag, replacement);
      return next ?? current;
    });
    syncManualToggle(segmentId, tag);
    closePop();
  };

  useEffect(() => {
    const maps = redactionToggleMaps(turns, { piiCategoryProtection });
    const merge = (prev, next) => {
      const merged = { ...next };
      for (const [id, value] of Object.entries(prev)) {
        if (id in merged) merged[id] = value;
      }
      return merged;
    };
    queueMicrotask(() => {
      setFillers((prev) => merge(prev, maps.fillers));
      setMeanings((prev) => merge(prev, maps.meanings));
      setPii((prev) => merge(prev, maps.pii));
      setTerms((prev) => merge(prev, maps.terms));
    });
  }, [piiCategoryProtection, turns]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        closePop();
        setEditingSp(null);
        setExportOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closePop]);

  const counts = useMemo(
    () => ({
      fill: Object.values(fillers).filter(Boolean).length,
      meaning: Object.values(meanings).filter(Boolean).length,
      pii: Object.values(pii).filter(Boolean).length,
      term: Object.values(terms).filter(Boolean).length,
    }),
    [fillers, meanings, pii, terms],
  );
  const totalFill = Object.keys(fillers).length;
  const totalMeaning = Object.keys(meanings).length;
  const totalPii = Object.keys(pii).length;
  const totalTerm = Object.keys(terms).length;
  const privacySpans = useMemo(
    () =>
      turns.flatMap((turn) =>
        turn.segs.flatMap((seg) => {
          if (seg.t !== "pii") return [];
          const kind = resolvePiiKind(seg.kind, seg.v);
          return [
            {
              turnId: turn.id,
              segmentId: seg.id,
              kind,
              original: seg.v,
              classification: classifyPiiKind(seg.kind, seg.v),
              redacted: pii[seg.id] === true,
            },
          ];
        }),
      ),
    [pii, turns],
  );
  const visibleHardPii = privacySpans.filter(
    (span) => span.classification === "hard" && !span.redacted,
  ).length;
  const ruleReviewCount = ruleChecks.filter(
    (check) =>
      check.status === "failed" ||
      check.status === "needs_review" ||
      check.status === "requires_media",
  ).length;
  const waitingCorrections = Math.max(0, totalTerm - counts.term);
  const [reviewTab, setReviewTab] = useState(() =>
    visibleHardPii > 0
      ? "privacy"
      : waitingCorrections > 0
        ? "dictionary"
        : ruleReviewCount > 0
          ? "rules"
          : "privacy",
  );
  const activeReviewTab = reviewTab;
  const [reviewOpen, setReviewOpen] = useState(false);
  const setAllFill = useCallback(
    (val) => {
      setFillers((prev) =>
        Object.fromEntries(Object.keys(prev).map((k) => [k, val])),
      );
    },
    [setFillers],
  );
  const setAllMeanings = useCallback(
    (val) => {
      setMeanings((prev) =>
        Object.fromEntries(Object.keys(prev).map((k) => [k, val])),
      );
    },
    [setMeanings],
  );
  const setAllPii = useCallback(
    (val) => {
      setPiiCategoryProtection(
        Object.fromEntries(
          PII_CATEGORIES.map((category) => [category.id, val]),
        ),
      );
      setPii((prev) =>
        Object.fromEntries(Object.keys(prev).map((key) => [key, val])),
      );
    },
    [setPii, setPiiCategoryProtection],
  );
  const setPiiCategory = useCallback(
    (categoryId, protectedValue) => {
      setPiiCategoryProtection((current) => ({
        ...current,
        [categoryId]: protectedValue,
      }));
      setPii((current) =>
        applyPiiCategoryProtection(turns, current, categoryId, protectedValue),
      );
    },
    [setPii, setPiiCategoryProtection, turns],
  );
  const dictionaryItems = useMemo(
    () =>
      turns.flatMap((turn) =>
        turn.segs.flatMap((seg) =>
          seg.t === "term"
            ? [
                {
                  turnId: turn.id,
                  segmentId: seg.id,
                  heard: seg.heard,
                  term: seg.term,
                  applied: terms[seg.id] === true,
                },
              ]
            : [],
        ),
      ),
    [terms, turns],
  );
  const setDictionaryApplied = useCallback(
    (segmentIds, applied) => {
      setTerms((current) => {
        const next = { ...current };
        for (const segmentId of segmentIds) next[segmentId] = applied;
        return next;
      });
      setView("cleaned");
    },
    [setTerms, setView],
  );
  const setAllTerms = useCallback(
    (val) => {
      setTerms((prev) =>
        Object.fromEntries(Object.keys(prev).map((k) => [k, val])),
      );
    },
    [setTerms],
  );

  const acceptAllFixes = useCallback(() => {
    setAllTerms(true);
    setView("cleaned");
  }, [setAllTerms]);

  const undoAllFixes = useCallback(() => {
    setAllTerms(false);
    setView("cleaned");
  }, [setAllTerms]);

  const activeDictionary = useMemo(
    () =>
      dictionaryEntries.map((entry) => ({
        ...entry,
        enabled: entry.enabled !== false,
      })),
    [dictionaryEntries],
  );

  const redetectWithDictionary = useCallback(
    (nextDictionary) => {
      const detected = redetectTurnsWithDictionary(turns, nextDictionary);
      setTurns(detected);
      const maps = redetectionToggleMaps(
        turns,
        { fillers, meanings, pii, piiCategoryProtection, terms },
        detected,
      );
      setFillers(maps.fillers);
      setMeanings(maps.meanings);
      setPii(maps.pii);
      setTerms(maps.terms);
    },
    [
      fillers,
      meanings,
      pii,
      piiCategoryProtection,
      setFillers,
      setMeanings,
      setPii,
      setTerms,
      setTurns,
      terms,
      turns,
    ],
  );

  const persistDictionary = useCallback(
    (entries) => {
      const normalized = entries.map((entry) => ({
        ...entry,
        enabled: entry.enabled !== false,
      }));
      setDictionaryEntries(normalized);
      if (storageAccountId && session?.projectId) {
        saveStudyDictionary(storageAccountId, session.projectId, normalized);
      } else if (storageAccountId) {
        saveWorkspaceDictionary(storageAccountId, normalized);
      }
    },
    [session, storageAccountId],
  );

  const addDictionaryTerm = useCallback(
    (term, heard) => {
      const cleaned = term.trim();
      if (!cleaned) return;
      const heardValue = (heard ?? cleaned).trim().toLowerCase();
      if (
        dictionaryEntries.some(
          (entry) =>
            entry.term.toLowerCase() === cleaned.toLowerCase() ||
            entry.heard.toLowerCase() === heardValue,
        )
      ) {
        return;
      }
      const nextEntries = [
        ...dictionaryEntries,
        { term: cleaned, heard: heardValue, enabled: true },
      ];
      persistDictionary(nextEntries);
      redetectWithDictionary(nextEntries);
      if (storageAccountId && session?.projectId) {
        void appendAuditEvent(storageAccountId, {
          id: crypto.randomUUID(),
          projectId: session.projectId,
          transcriptId: session.id,
          action: "dictionary.added",
          actor: { type: "user", id: authUser?.id },
          target: {
            dictionaryEntryKey: dictionaryEntryKey(nextEntries.at(-1)),
          },
          after: nextEntries.at(-1),
          createdAt: new Date().toISOString(),
        });
      }
    },
    [
      authUser,
      dictionaryEntries,
      persistDictionary,
      redetectWithDictionary,
      session,
      storageAccountId,
    ],
  );

  const removeDictionaryTerm = useCallback(
    (term) => {
      const removed = dictionaryEntries.find((entry) => entry.term === term);
      const nextEntries = dictionaryEntries.filter(
        (entry) => entry.term !== term,
      );
      persistDictionary(nextEntries);
      redetectWithDictionary(nextEntries);
      if (removed && storageAccountId && session?.projectId) {
        void appendAuditEvent(storageAccountId, {
          id: crypto.randomUUID(),
          projectId: session.projectId,
          transcriptId: session.id,
          action: "dictionary.removed",
          actor: { type: "user", id: authUser?.id },
          target: { dictionaryEntryKey: dictionaryEntryKey(removed) },
          before: removed,
          createdAt: new Date().toISOString(),
        });
      }
    },
    [
      authUser,
      dictionaryEntries,
      persistDictionary,
      redetectWithDictionary,
      session,
      storageAccountId,
    ],
  );

  const buildCurrentExportMeta = useCallback(
    () => ({
      exportId: exportContext?.exportId ?? crypto.randomUUID(),
      exportedAt: exportContext?.exportedAt ?? new Date().toISOString(),
      projectId: session?.projectId,
      transcriptId: session?.id,
      version: exportContext?.version ?? session?.currentVersion,
      cleanup: {
        personalInfoRedacted: counts.pii,
        personalInfoTotal: totalPii,
        fillersRemoved: 0,
        fillersTotal: 0,
        meaningsProtected: 0,
        meaningsTotal: 0,
        dictionaryDone: counts.term,
        dictionaryTotal: totalTerm,
      },
      contextSourceCount: contextSourceNames.length,
    }),
    [
      exportContext,
      session?.projectId,
      session?.id,
      session?.currentVersion,
      counts.pii,
      counts.term,
      totalPii,
      totalTerm,
      contextSourceNames,
    ],
  );

  const openExportDialog = useCallback(
    (context = {}) => {
      setExportContext({
        exportId: context.exportId ?? crypto.randomUUID(),
        exportedAt: new Date().toISOString(),
        version: context.version ?? session?.currentVersion,
      });
      setExportOpen(true);
    },
    [session?.currentVersion, setExportContext, setExportOpen],
  );

  const downloadCurrentExport = useCallback(
    async (format, options = {}) => {
      const guard = evaluateOutboundGuard({
        action: format,
        visibleHardPii,
        ruleChecks,
        proceedAnyway: Boolean(options.proceedAnyway),
      });
      if (guard.blocked) throw new Error(guard.reason);
      if (session?.id && !onDownloadExport) {
        throw new Error(
          "An audit callback is required before downloading this transcript.",
        );
      }
      const exportMetadata = buildCurrentExportMeta();
      await downloadExport(
        format,
        speakers,
        fillers,
        meanings,
        pii,
        terms,
        turns,
        duration,
        docTitle,
        exportMetadata,
        async ({ fileName, payloadSha256 }) => {
          await onDownloadExport?.({
            destination: "download",
            exportId: exportMetadata.exportId,
            format,
            fileName,
            payloadSha256,
            version: exportMetadata.version,
            studySnapshot: session?.studySetupSnapshot,
          });
        },
      );
    },
    [
      buildCurrentExportMeta,
      docTitle,
      duration,
      fillers,
      meanings,
      onDownloadExport,
      pii,
      ruleChecks,
      session?.id,
      session?.studySetupSnapshot,
      speakers,
      terms,
      turns,
      visibleHardPii,
    ],
  );

  useImperativeHandle(
    ref,
    () => ({
      download: downloadCurrentExport,
      openExport: openExportDialog,
      setView,
      saveSpeaker: (id, label, role) => {
        setSpeakers((prev) => ({ ...prev, [id]: { label, role } }));
        setEditingSp(null);
      },
      setAllFillers: setAllFill,
      setAllMeanings,
      setAllPii,
      setAllTerms,
      addDictionaryTerm,
      removeDictionaryTerm,
    }),
    [
      downloadCurrentExport,
      openExportDialog,
      addDictionaryTerm,
      removeDictionaryTerm,
      setAllFill,
      setAllMeanings,
      setAllPii,
      setAllTerms,
    ],
  );

  useEffect(() => {
    onWorkspaceChange?.({
      speakers,
      turns,
      fillers,
      meanings,
      pii,
      piiCategoryProtection,
      terms,
      dictionary: activeDictionary,
      view,
      counts,
      totals: {
        fill: totalFill,
        meaning: totalMeaning,
        pii: totalPii,
        term: totalTerm,
      },
      docTitle,
      duration,
      editingSpeakerId: editingSp,
    });
  }, [
    onWorkspaceChange,
    speakers,
    turns,
    fillers,
    meanings,
    pii,
    piiCategoryProtection,
    terms,
    activeDictionary,
    view,
    counts,
    totalFill,
    totalMeaning,
    totalPii,
    totalTerm,
    docTitle,
    duration,
    editingSp,
  ]);

  const showShell = chrome && !embedded;
  const showHighlightCoachmark =
    view === "cleaned" &&
    /sample-interview/i.test(String(session?.fileName ?? mediaFileName ?? ""));

  return (
    <div
      ref={appRef}
      className={cn(
        "pd-app",
        compact && "pd-compact",
        embedded && "pd-embedded",
        !chrome && "pd-chrome-none",
        readOnly && "pd-app--readonly",
      )}
      style={{
        fontFamily: F.ui,
        background: c.bg,
        color: c.ink,
        height: embedded ? 720 : chrome ? "100vh" : "100%",
        minHeight: embedded ? 720 : chrome ? 640 : 0,
        display: "flex",
        flexDirection: "column",
        WebkitFontSmoothing: "antialiased",
        flex: chrome ? undefined : 1,
        overflow: "hidden",
      }}
    >
      {showShell ? (
        <TSInAppNav
          variant="clean"
          fileName={session?.fileName ?? docTitle}
          onExport={() => requireAuth(() => openExportDialog())}
          showMenuButton={compact}
          menuOpen={sidebarOpen}
          onMenuToggle={() => setSidebarOpen((o) => !o)}
        />
      ) : embedded ? (
        <header className="pd-header pd-header--embedded">
          <div className="pd-header-brand">
            {/* eslint-disable-next-line @next/next/no-img-element -- static brand mark */}
            <img className="pd-logo" src="/logo.svg" alt="Transcript" />
            <button
              type="button"
              className={`pd-btn pd-panel-btn${sidebarOpen ? "pd-panel-btn--open" : ""}`}
              onClick={() => setSidebarOpen((o) => !o)}
              aria-label={sidebarOpen ? "Close menu" : "Open menu"}
              title={sidebarOpen ? "Close menu" : "Open menu"}
            >
              {sidebarOpen ? (
                <X size={18} strokeWidth={2.25} />
              ) : (
                <Menu size={18} strokeWidth={2.25} />
              )}
            </button>
          </div>
        </header>
      ) : null}

      <div
        className="pd-body"
        style={{ flex: 1, minHeight: 0, display: "flex" }}
      >
        {chrome && compact && sidebarOpen && (
          <div
            className="pd-sidebar-backdrop"
            onClick={() => setSidebarOpen(false)}
          />
        )}
        {chrome ? (
          <TranscriptSidebar
            compact={compact}
            open={sidebarOpen}
            speakers={Object.entries(speakers).map(([id, sp]) => ({
              id,
              label: sp.label,
              role: sp.role,
            }))}
            editingSpeakerId={editingSp}
            onSpeakerEdit={(id) => requireAuth(() => setEditingSp(id))}
            onSpeakerSave={(id, label, role) => {
              setSpeakers((s) => ({ ...s, [id]: { label, role } }));
              setEditingSp(null);
            }}
            onSpeakerCancel={() => setEditingSp(null)}
            reviewItems={[
              {
                id: "pii",
                title: "Personal info",
                detail: piiDetail(counts.pii, totalPii),
                icon: "id-card",
              },
              {
                id: "corrections",
                title: "Corrections",
                detail: correctionsDetail(counts.term, totalTerm),
                icon: "eraser",
              },
            ]}
            dictionary={activeDictionary}
          />
        ) : null}

        <main
          className="pd-main"
          onClick={() => {
            closePop();
            if (compact) setSidebarOpen(false);
          }}
        >
          <div className="pd-editor-layout">
            <div className="pd-editor-content">
              <div className="pd-scroll pd-main-inner">
                <header className="pd-doc-head">
                  <div className="pd-doc-meta">
                    <h1 className="pd-title">
                      {titleParts.map((part, i) => (
                        <React.Fragment key={i}>
                          {i > 0 && (
                            <span className="pd-title-sep" aria-hidden>
                              ·
                            </span>
                          )}
                          <span>{part.trim()}</span>
                        </React.Fragment>
                      ))}
                    </h1>
                  </div>
                  {reviewDrawer && !readOnly ? (
                    <TSButton
                      variant="secondary"
                      size="sm"
                      onClick={() => setReviewOpen(true)}
                    >
                      <ShieldCheck className="size-4" aria-hidden />
                      Review
                    </TSButton>
                  ) : null}
                </header>

                <div id="transcript-content" className="pd-turns">
                  {turns.map((turn) => (
                    <Turn
                      key={turn.id}
                      turn={turn}
                      active={activeTurn === turn.id}
                      speaker={speakers[turn.sp]}
                      view={view}
                      fillers={fillers}
                      meanings={meanings}
                      pii={pii}
                      terms={terms}
                      sidebarFocus={sidebarFocus}
                      versionDiff={readOnly ? versionDiff : null}
                      t={t}
                      hasMedia={hasMedia}
                      activeWordIndex={
                        activeWordLoc?.turnId === turn.id
                          ? activeWordLoc.wordIndex
                          : -1
                      }
                      activeWordRef={activeWordRef}
                      onSeek={() => seekTo(turn.start)}
                      onSeekWord={seekTo}
                      onSelect={readOnly ? undefined : handleTextSelection}
                      onEditSpeaker={
                        readOnly
                          ? undefined
                          : (rect) =>
                              requireAuth(() =>
                                setPop({ kind: "speaker", id: turn.sp, rect }),
                              )
                      }
                      onItem={
                        readOnly
                          ? undefined
                          : (kind, id, rect) =>
                              requireAuth(() => setPop({ kind, id, rect }))
                      }
                    />
                  ))}
                </div>
              </div>
            </div>

            <TranscriptReviewRail
              open={reviewOpen}
              drawer={reviewDrawer}
              activeTab={activeReviewTab}
              onTabChange={setReviewTab}
              onClose={() => setReviewOpen(false)}
              privacyCount={visibleHardPii}
              dictionaryCount={waitingCorrections}
              ruleReviewCount={ruleReviewCount}
              setupUpdateAvailable={setupUpdateAvailable}
              setupUpdateBusy={setupUpdateBusy}
              setupUpdateLabel={setupUpdateLabel}
              onApplySetupUpdate={onApplySetupUpdate}
              privacy={
                <PrivacyProtection
                  spans={privacySpans}
                  categoryProtection={piiCategoryProtection}
                  onNavigateSpan={navigateToRuleSpan}
                  onSetCategoryProtection={setPiiCategory}
                  onRedactAll={() => setAllPii(true)}
                  readOnly={readOnly}
                />
              }
              dictionary={
                <DictionaryReview
                  items={dictionaryItems}
                  dictionaryHref={studyLibraryPath(
                    "dictionary",
                    session?.id,
                    studyId,
                  )}
                  onNavigate={navigateToRuleSpan}
                  onSetApplied={setDictionaryApplied}
                  onApplyAll={() => requireAuth(acceptAllFixes)}
                  onUndoAll={() => requireAuth(undoAllFixes)}
                  readOnly={readOnly}
                />
              }
              rules={
                <RulesChecklist
                  checks={ruleChecks}
                  onNavigateSpan={navigateToRuleSpan}
                  studyId={studyId}
                />
              }
            />
          </div>
        </main>
      </div>

      {(mediaKind === "audio" || mediaKind === "video") && (
        <>
          <AudioBar
            playing={playing}
            toggle={toggle}
            t={t}
            onScrub={(sec) => {
              const el = mediaRef.current;
              if (hasMedia && el) {
                el.currentTime = sec;
              } else {
                setT(sec);
              }
            }}
            duration={effectiveDuration}
          />
          <SourceVideo
            playing={playing}
            t={t}
            toggle={toggle}
            name={(speakers.S2 ?? speakers.S1)?.label}
            compact={compact}
            mediaUrl={mediaUrl}
            mediaFileName={mediaFileName ?? session?.fileName}
            mediaKind={mediaKind}
            mediaRef={mediaRef}
            onTime={setT}
            onPlayState={setPlaying}
            onDuration={setMediaDuration}
          />
        </>
      )}

      {pop && !readOnly ? (
        <Popover
          pop={pop}
          onClose={closePop}
          turns={turns}
          speakers={speakers}
          fillers={fillers}
          meanings={meanings}
          pii={pii}
          terms={terms}
          setFillers={setFillers}
          setMeanings={setMeanings}
          setPii={setPii}
          setTerms={setTerms}
          onApplyManual={applyManualCleanup}
          onApplyManualEverywhere={applyManualCleanupEverywhere}
          onUndoManual={undoManualCleanup}
          onReapplyManual={reapplyManual}
          onUpdatePlaceholder={(segmentId, tag, placeholder) => {
            setTurns((current) =>
              current.map((turn) => ({
                ...turn,
                segs: turn.segs.map((segment) => {
                  if (segment.t === "txt" || segment.id !== segmentId) {
                    return segment;
                  }
                  if (
                    segment.t === "pii" &&
                    classifyPiiKind(segment.kind, segment.v) === "hard"
                  ) {
                    return {
                      ...segment,
                      replacement: piiPlaceholder(segment.kind, segment.v),
                      manualTag: "pii",
                    };
                  }
                  if (
                    segment.t === "term" ||
                    tag === "term" ||
                    tag === "replace"
                  ) {
                    return {
                      ...segment,
                      term: placeholder.trim() || segment.term || segment.v,
                      ...(tag ? { manualTag: tag } : {}),
                    };
                  }
                  return {
                    ...segment,
                    replacement: placeholder.trim() || undefined,
                    ...(tag ? { manualTag: tag } : {}),
                  };
                }),
              })),
            );
            syncManualToggle(segmentId, tag);
            closePop();
          }}
          onSaveSpeaker={(id, label, role) => {
            setSpeakers((current) => ({
              ...current,
              [id]: { label, role },
            }));
            closePop();
          }}
        />
      ) : null}
      <ExportModal
        open={exportOpen}
        onCancel={() => setExportOpen(false)}
        ruleChecks={ruleChecks}
        visibleHardPii={visibleHardPii}
        studyId={studyId}
        onDownload={downloadCurrentExport}
        onSend={async (_destination, options = {}) => {
          const unresolvedCriticalRules =
            unresolvedCriticalRuleCount(ruleChecks);
          const proceedAnyway = Boolean(options.proceedAnyway);
          const guard = evaluateOutboundGuard({
            action: "clipboard",
            visibleHardPii,
            ruleChecks,
            proceedAnyway,
          });
          if (guard.blocked) {
            return {
              ok: false,
              error: guard.reason,
            };
          }
          if (session?.id && !onClipboardExport) {
            return {
              ok: false,
              error:
                "Copy is unavailable because its audit record cannot be saved.",
            };
          }

          const exportMetadata = buildCurrentExportMeta();
          const xml = buildExportContent(
            "xml",
            speakers,
            fillers,
            meanings,
            pii,
            terms,
            turns,
            duration,
            docTitle,
            exportMetadata,
          );
          if (detectedHardPiiCount(xml) > 0) {
            return {
              ok: false,
              error:
                "Copy blocked because the final rendered text contains a hard identifier.",
            };
          }
          const result = await copyTranscriptXml(xml);
          if (result.ok) {
            try {
              await onClipboardExport?.({
                destination: "clipboard",
                exportId: exportMetadata.exportId,
                format: "xml",
                payloadSha256: result.payloadSha256,
                proceedAnyway,
                unresolvedCriticalRules,
                unresolvedPersonalInfo: visibleHardPii,
                version: exportMetadata.version,
                personalInfo: { done: counts.pii, total: totalPii },
                studySnapshot: session?.studySetupSnapshot,
              });
            } catch (error) {
              console.error("Could not record clipboard export audit", error);
              return {
                ok: false,
                error:
                  "Transcript was copied, but its audit record could not be saved. Try again to record the export.",
              };
            }
          }
          return result;
        }}
      />
      <HighlightCoachmark
        enabled={showHighlightCoachmark}
        revision={totalPii}
      />
    </div>
  );
});

export default TranscriptEditor;

function Segmented({ value, onChange, options, fill }) {
  return (
    <div
      className={`pd-segmented${fill ? "pd-segmented--fill" : ""}`}
      role="group"
    >
      {options.map(([val, label]) => (
        <button
          key={val}
          type="button"
          onClick={() => onChange(val)}
          className={`pd-btn pd-segmented-btn${value === val ? "pd-segmented-btn--active" : ""}`}
          aria-pressed={value === val}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function segmentCleanupApplied(seg, fillers, meanings, pii, terms) {
  if (!seg || seg.t === "txt") return false;
  if (seg.t === "fill") return !!fillers[seg.id];
  if (seg.t === "meaning") return !!meanings[seg.id];
  if (seg.t === "pii") return !!pii[seg.id];
  return !!terms[seg.id];
}

function groupedCleanupLabel(seg) {
  const replacement =
    seg.replacement ??
    (seg.t === "term" ? seg.term : null) ??
    (seg.t === "pii" ? piiPlaceholder(seg.kind, seg.v) : null) ??
    (seg.manualTag === "remove" ? "[removed passage]" : "[cleaned passage]");
  return `${replacement} · ${seg.manualGroup.turnCount} turns`;
}

function segmentPopoverKind(seg) {
  if (seg.t === "fill") return "fill";
  if (seg.t === "meaning") return "meaning";
  if (seg.t === "pii") return "pii";
  return "term";
}

function TimedWord({
  word,
  seg,
  isActive,
  isFirstInSeg,
  sourceStart,
  sourceEnd,
  segmentStart,
  segmentEnd,
  view,
  fillers,
  meanings,
  pii,
  terms,
  dimmed,
  onItem,
  onSeekWord,
  hasMedia,
  wordRef,
  versionChange,
}) {
  const orig = view === "original";
  const baseClass = cn(
    "pd-word",
    isActive && "pd-word--active",
    dimmed && "pd-focus-dimmed",
    versionChange && `pd-version-diff--${versionChange}`,
  );
  const seek = (e) => {
    e.stopPropagation();
    if (hasMedia) onSeekWord(word.s);
  };
  const refProps = isActive && wordRef ? { ref: wordRef } : {};
  const directSourceProps = {
    "data-source-start": sourceStart,
    "data-source-end": sourceEnd,
    "data-source-direct": true,
  };
  const segmentSourceProps = {
    "data-source-start": segmentStart,
    "data-source-end": segmentEnd,
    "data-source-direct": false,
  };
  const segmentTargetProps = seg?.id ? { "data-segment-id": seg.id } : {};

  if (!seg || seg.t === "txt") {
    return (
      <span
        {...refProps}
        {...directSourceProps}
        className={baseClass}
        onClick={seek}
      >
        {word.v}
        {wordNeedsSpace(word.v) ? " " : ""}
      </span>
    );
  }

  const groupedApplied =
    seg.manualGroup &&
    segmentCleanupApplied(seg, fillers, meanings, pii, terms);
  if (!orig && groupedApplied) {
    if (seg.manualGroup.part === "continuation" || !isFirstInSeg) return null;
    return (
      <button
        type="button"
        {...refProps}
        {...segmentSourceProps}
        {...segmentTargetProps}
        className={cn(
          "pd-seg",
          "pd-seg--pii-redacted",
          "pd-seg--grouped-cleanup",
          baseClass,
        )}
        onClick={(event) => {
          event.stopPropagation();
          onItem?.(
            segmentPopoverKind(seg),
            seg.id,
            event.currentTarget.getBoundingClientRect(),
          );
        }}
      >
        {groupedCleanupLabel(seg)}
      </button>
    );
  }

  if (seg.t === "fill") {
    const removed = fillers[seg.id];
    if (orig) {
      return (
        <span
          {...refProps}
          {...directSourceProps}
          {...segmentTargetProps}
          className={baseClass}
          onClick={seek}
        >
          {word.v}
          {wordNeedsSpace(word.v) ? " " : ""}
        </span>
      );
    }
    if (removed && seg.replacement) {
      if (!isFirstInSeg) return null;
      return (
        <span
          {...refProps}
          {...segmentSourceProps}
          {...segmentTargetProps}
          className={cn("pd-seg", "pd-seg--term", baseClass)}
          onClick={(e) => {
            e.stopPropagation();
            onItem?.("fill", seg.id, e.currentTarget.getBoundingClientRect());
          }}
        >
          {seg.replacement}
          {wordNeedsSpace(seg.v) ? " " : ""}
        </span>
      );
    }
    return (
      <span
        {...refProps}
        {...directSourceProps}
        {...segmentTargetProps}
        className={cn(
          "pd-seg",
          "pd-seg--fill",
          removed && "pd-seg--fill-removed",
          baseClass,
        )}
        onClick={(e) => {
          e.stopPropagation();
          onItem?.("fill", seg.id, e.currentTarget.getBoundingClientRect());
        }}
      >
        {word.v}
        {wordNeedsSpace(word.v) ? " " : ""}
      </span>
    );
  }

  if (seg.t === "meaning") {
    const removed = meanings[seg.id];
    if (orig) {
      return (
        <span
          {...refProps}
          {...directSourceProps}
          {...segmentTargetProps}
          className={baseClass}
          onClick={seek}
        >
          {word.v}
          {wordNeedsSpace(word.v) ? " " : ""}
        </span>
      );
    }
    if (removed && seg.replacement) {
      if (!isFirstInSeg) return null;
      return (
        <span
          {...refProps}
          {...segmentSourceProps}
          {...segmentTargetProps}
          className={cn("pd-seg", "pd-seg--term", baseClass)}
          onClick={(e) => {
            e.stopPropagation();
            onItem?.(
              "meaning",
              seg.id,
              e.currentTarget.getBoundingClientRect(),
            );
          }}
        >
          {seg.replacement}
          {wordNeedsSpace(seg.v) ? " " : ""}
        </span>
      );
    }
    return (
      <span
        {...refProps}
        {...directSourceProps}
        {...segmentTargetProps}
        className={cn(
          "pd-seg",
          "pd-seg--meaning",
          removed && "pd-seg--meaning-removed",
          baseClass,
        )}
        onClick={(e) => {
          e.stopPropagation();
          onItem?.("meaning", seg.id, e.currentTarget.getBoundingClientRect());
        }}
      >
        {word.v}
        {wordNeedsSpace(word.v) ? " " : ""}
      </span>
    );
  }

  if (seg.t === "pii") {
    const redacted = pii[seg.id];
    if (orig) {
      return (
        <span
          {...refProps}
          {...directSourceProps}
          {...segmentTargetProps}
          className={baseClass}
          onClick={seek}
        >
          {word.v}
          {wordNeedsSpace(word.v) ? " " : ""}
        </span>
      );
    }
    if (redacted) {
      if (!isFirstInSeg) return null;
      return (
        <span
          {...refProps}
          {...segmentSourceProps}
          {...segmentTargetProps}
          className={cn("pd-seg", "pd-seg--pii-redacted", baseClass)}
          onClick={(e) => {
            e.stopPropagation();
            onItem?.("pii", seg.id, e.currentTarget.getBoundingClientRect());
          }}
        >
          {safePiiReplacement(seg.kind, seg.v, seg.replacement)}
          {wordNeedsSpace(seg.v) ? " " : ""}
        </span>
      );
    }
    return (
      <span
        {...refProps}
        {...directSourceProps}
        {...segmentTargetProps}
        className={cn("pd-seg", "pd-seg--pii", baseClass)}
        onClick={(e) => {
          e.stopPropagation();
          onItem?.("pii", seg.id, e.currentTarget.getBoundingClientRect());
        }}
      >
        {word.v}
        {wordNeedsSpace(word.v) ? " " : ""}
      </span>
    );
  }

  if (seg.t === "term") {
    const corrected = terms[seg.id];
    const label = corrected ? seg.term : seg.heard;
    if (orig) {
      return (
        <span
          {...refProps}
          {...directSourceProps}
          {...segmentTargetProps}
          className={baseClass}
          onClick={seek}
        >
          {word.v}
          {wordNeedsSpace(word.v) ? " " : ""}
        </span>
      );
    }
    return (
      <span
        {...refProps}
        {...(corrected ? segmentSourceProps : directSourceProps)}
        {...segmentTargetProps}
        className={cn("pd-seg", "pd-seg--term", baseClass)}
        onClick={(e) => {
          e.stopPropagation();
          onItem?.("term", seg.id, e.currentTarget.getBoundingClientRect());
        }}
      >
        {isFirstInSeg ? label : word.v}
        {wordNeedsSpace(word.v) ? " " : ""}
      </span>
    );
  }

  return null;
}

function Turn({
  turn,
  active,
  speaker,
  view,
  fillers,
  meanings,
  pii,
  terms,
  sidebarFocus,
  hasMedia,
  activeWordIndex,
  activeWordRef,
  onSeek,
  onSeekWord,
  onSelect,
  onEditSpeaker,
  onItem,
  versionDiff,
}) {
  const onlySegment = turn.segs.length === 1 ? turn.segs[0] : null;
  if (
    view !== "original" &&
    onlySegment?.manualGroup?.part === "continuation" &&
    segmentCleanupApplied(onlySegment, fillers, meanings, pii, terms)
  ) {
    return null;
  }

  const wordMatches =
    hasMedia && turn.words?.length ? mapWordsToSegments(turn) : [];
  const useWordLevel = wordMatches.length > 0;
  let segmentOffset = 0;
  const segmentMatches = turn.segs.map((segment) => {
    const sourceStart = segmentOffset;
    segmentOffset += segment.v.length;
    return { segment, sourceStart, sourceEnd: segmentOffset };
  });
  const turnDimmed = isTurnDimmed(sidebarFocus, turn.sp);
  const headDimmed =
    !turnDimmed &&
    (sidebarFocus?.type === "cleanup" || sidebarFocus?.type === "dictionary");
  const seekUnlessText = (e) => {
    if (e.target.closest(".pd-turn-time, .pd-turn-text")) return;
    onSeek();
  };

  return (
    <div
      className={cn(
        "pd-turn",
        active && "pd-turn--active",
        turnDimmed && "pd-turn--dimmed",
        versionDiff?.turns[turn.id] &&
          `pd-version-diff--${versionDiff.turns[turn.id]}`,
      )}
      onClick={seekUnlessText}
    >
      <div className="pd-turn-content">
        {onEditSpeaker ? (
          <button
            type="button"
            className={cn(
              "pd-turn-head",
              headDimmed && "pd-focus-dimmed",
              versionDiff?.speakers[turn.sp] &&
                `pd-version-diff--${versionDiff.speakers[turn.sp]}`,
            )}
            aria-label={`Edit ${speaker.label}`}
            onClick={(event) => {
              event.stopPropagation();
              onEditSpeaker(event.currentTarget.getBoundingClientRect());
            }}
          >
            <span className="pd-turn-speaker">{speaker.label}</span>
            <span className="pd-turn-role">{speaker.role}</span>
          </button>
        ) : (
          <div
            className={cn(
              "pd-turn-head",
              headDimmed && "pd-focus-dimmed",
              versionDiff?.speakers[turn.sp] &&
                `pd-version-diff--${versionDiff.speakers[turn.sp]}`,
            )}
          >
            <span className="pd-turn-speaker">{speaker.label}</span>
            <span className="pd-turn-role">{speaker.role}</span>
          </div>
        )}
        <p className="pd-turn-text" data-turn-id={turn.id} onMouseUp={onSelect}>
          {useWordLevel
            ? wordMatches.map(
                ({
                  word,
                  index,
                  seg,
                  isFirstInSeg,
                  sourceStart,
                  sourceEnd,
                  segmentStart,
                  segmentEnd,
                }) => (
                  <TimedWord
                    key={`${turn.id}-w${index}`}
                    word={word}
                    seg={seg}
                    isActive={activeWordIndex === index}
                    isFirstInSeg={isFirstInSeg}
                    sourceStart={sourceStart}
                    sourceEnd={sourceEnd}
                    segmentStart={segmentStart}
                    segmentEnd={segmentEnd}
                    view={view}
                    fillers={fillers}
                    meanings={meanings}
                    pii={pii}
                    terms={terms}
                    dimmed={!turnDimmed && isSegmentDimmed(sidebarFocus, seg)}
                    versionChange={
                      seg?.id ? versionDiff?.segments[seg.id] : undefined
                    }
                    onItem={onItem}
                    onSeekWord={onSeekWord}
                    hasMedia={hasMedia}
                    wordRef={activeWordIndex === index ? activeWordRef : null}
                  />
                ),
              )
            : segmentMatches.map(({ segment, sourceStart, sourceEnd }, i) => (
                <Segment
                  key={i}
                  s={segment}
                  sourceStart={sourceStart}
                  sourceEnd={sourceEnd}
                  view={view}
                  fillers={fillers}
                  meanings={meanings}
                  pii={pii}
                  terms={terms}
                  dimmed={!turnDimmed && isSegmentDimmed(sidebarFocus, segment)}
                  versionChange={
                    segment.id ? versionDiff?.segments[segment.id] : undefined
                  }
                  onItem={onItem}
                />
              ))}
        </p>
      </div>
    </div>
  );
}

function Segment({
  s,
  sourceStart,
  sourceEnd,
  view,
  fillers,
  meanings,
  pii,
  terms,
  dimmed,
  onItem,
  versionChange,
}) {
  const orig = view === "original";
  const dimClass = cn(
    dimmed && "pd-focus-dimmed",
    versionChange && `pd-version-diff--${versionChange}`,
  );
  const directSourceProps = {
    "data-source-start": sourceStart,
    "data-source-end": sourceEnd,
    "data-source-direct": true,
  };
  const replacementSourceProps = {
    "data-source-start": sourceStart,
    "data-source-end": sourceEnd,
    "data-source-direct": false,
  };
  const segmentTargetProps = s.id ? { "data-segment-id": s.id } : {};

  if (s.t === "txt") {
    return (
      <span {...directSourceProps} {...segmentTargetProps} className={dimClass}>
        {s.v}
      </span>
    );
  }

  const groupedApplied =
    s.manualGroup && segmentCleanupApplied(s, fillers, meanings, pii, terms);
  if (!orig && groupedApplied) {
    if (s.manualGroup.part === "continuation") return null;
    return (
      <button
        type="button"
        {...replacementSourceProps}
        {...segmentTargetProps}
        className={cn(
          "pd-seg",
          "pd-seg--pii-redacted",
          "pd-seg--grouped-cleanup",
          dimClass,
        )}
        onClick={(event) => {
          event.stopPropagation();
          onItem?.(
            segmentPopoverKind(s),
            s.id,
            event.currentTarget.getBoundingClientRect(),
          );
        }}
      >
        {groupedCleanupLabel(s)}
      </button>
    );
  }

  if (s.t === "fill") {
    const removed = fillers[s.id];
    if (orig)
      return (
        <span
          {...directSourceProps}
          {...segmentTargetProps}
          className={dimClass}
        >
          {s.v}
        </span>
      );
    if (removed && s.replacement) {
      return (
        <span
          {...replacementSourceProps}
          {...segmentTargetProps}
          className={cn("pd-seg", "pd-seg--term", dimClass)}
          onClick={(e) => {
            e.stopPropagation();
            onItem?.("fill", s.id, e.currentTarget.getBoundingClientRect());
          }}
        >
          {s.replacement}
        </span>
      );
    }
    return (
      <span
        {...directSourceProps}
        {...segmentTargetProps}
        className={cn(
          "pd-seg",
          "pd-seg--fill",
          removed && "pd-seg--fill-removed",
          dimClass,
        )}
        onClick={(e) => {
          e.stopPropagation();
          onItem?.("fill", s.id, e.currentTarget.getBoundingClientRect());
        }}
      >
        {s.v}
      </span>
    );
  }

  if (s.t === "meaning") {
    const removed = meanings[s.id];
    if (orig)
      return (
        <span
          {...directSourceProps}
          {...segmentTargetProps}
          className={dimClass}
        >
          {s.v}
        </span>
      );
    if (removed && s.replacement) {
      return (
        <span
          {...replacementSourceProps}
          {...segmentTargetProps}
          className={cn("pd-seg", "pd-seg--term", dimClass)}
          onClick={(e) => {
            e.stopPropagation();
            onItem?.("meaning", s.id, e.currentTarget.getBoundingClientRect());
          }}
        >
          {s.replacement}
        </span>
      );
    }
    return (
      <span
        {...directSourceProps}
        {...segmentTargetProps}
        className={cn(
          "pd-seg",
          "pd-seg--meaning",
          removed && "pd-seg--meaning-removed",
          dimClass,
        )}
        onClick={(e) => {
          e.stopPropagation();
          onItem?.("meaning", s.id, e.currentTarget.getBoundingClientRect());
        }}
      >
        {s.v}
      </span>
    );
  }

  if (s.t === "pii") {
    const redacted = pii[s.id];
    if (orig)
      return (
        <span
          {...directSourceProps}
          {...segmentTargetProps}
          className={dimClass}
        >
          {s.v}
        </span>
      );
    if (redacted) {
      return (
        <span
          {...replacementSourceProps}
          {...segmentTargetProps}
          className={cn("pd-seg", "pd-seg--pii-redacted", dimClass)}
          onClick={(e) => {
            e.stopPropagation();
            onItem?.("pii", s.id, e.currentTarget.getBoundingClientRect());
          }}
        >
          {safePiiReplacement(s.kind, s.v, s.replacement)}
        </span>
      );
    }
    return (
      <span
        {...directSourceProps}
        {...segmentTargetProps}
        className={cn("pd-seg", "pd-seg--pii", dimClass)}
        onClick={(e) => {
          e.stopPropagation();
          onItem?.("pii", s.id, e.currentTarget.getBoundingClientRect());
        }}
      >
        {s.v}
      </span>
    );
  }

  if (s.t === "term") {
    const corrected = terms[s.id];
    if (orig)
      return (
        <span
          {...directSourceProps}
          {...segmentTargetProps}
          className={dimClass}
        >
          {s.heard}
        </span>
      );
    return (
      <span
        {...(corrected ? replacementSourceProps : directSourceProps)}
        {...segmentTargetProps}
        className={cn("pd-seg", "pd-seg--term", dimClass)}
        onClick={(e) => {
          e.stopPropagation();
          onItem?.("term", s.id, e.currentTarget.getBoundingClientRect());
        }}
      >
        {corrected ? s.term : s.heard}
      </span>
    );
  }
  return null;
}

function Popover({
  pop,
  onClose,
  turns,
  speakers,
  fillers,
  meanings,
  pii,
  terms,
  setFillers,
  setMeanings,
  setPii,
  setTerms,
  onApplyManual,
  onApplyManualEverywhere,
  onUndoManual,
  onReapplyManual,
  onUpdatePlaceholder,
  onSaveSpeaker,
}) {
  const ref = useRef(null);
  const isTokenCard =
    pop.kind === "fill" ||
    pop.kind === "meaning" ||
    pop.kind === "pii" ||
    pop.kind === "term";
  const isCardPopover =
    isTokenCard || pop.kind === "create" || pop.kind === "speaker";
  const popoverWidth =
    pop.kind === "speaker"
      ? 320
      : pop.kind === "create" || isTokenCard
        ? 340
        : 280;
  const [pos, setPos] = useState({
    left: 0,
    top: 0,
    width: popoverWidth,
    ready: false,
  });
  useEffect(() => {
    const root = document.querySelector(".pd-app");
    const maxW = root
      ? root.getBoundingClientRect().width - 28
      : window.innerWidth - 28;
    const W = Math.min(popoverWidth, maxW),
      r = pop.rect;
    let left = Math.max(
      14,
      Math.min(r.left + r.width / 2 - W / 2, window.innerWidth - W - 14),
    );
    let top = r.bottom + 8;
    const h = ref.current?.offsetHeight ?? 150;
    if (top + h > window.innerHeight - 90) top = r.top - h - 8;
    setPos((current) => {
      const next = {
        left,
        top,
        width: W,
        ready: current.width === W,
      };
      return current.left === next.left &&
        current.top === next.top &&
        current.width === next.width &&
        current.ready === next.ready
        ? current
        : next;
    });
  }, [pop, popoverWidth, pos.width]);

  const seg = turns.flatMap((t) => t.segs).find((s) => s.id === pop.id);
  const manual = seg?.id?.startsWith("manual-");
  let body = null;
  if (pop.kind === "create") {
    body = (
      <HighlightCleanupPopover
        title="Custom Cleanup"
        category="Custom"
        description="Choose how this text should appear in the cleaned transcript."
        matchedText={pop.original}
        allowCategorySelect
        initialTag="sensitive"
        initialPlaceholder="[sensitive]"
        onReveal={onClose}
        onApply={(tag, placeholder, scope) => {
          if (scope === "everywhere") {
            onApplyManualEverywhere(pop, tag, placeholder);
            return;
          }
          onApplyManual(pop, tag, placeholder);
        }}
      />
    );
  } else if (pop.kind === "speaker") {
    const speaker = speakers?.[pop.id] ?? {
      label: "Speaker",
      role: "Participant",
    };
    body = (
      <SpeakerEditPopover
        initialLabel={speaker.label}
        initialRole={speaker.role}
        onSave={(label, role) => onSaveSpeaker(pop.id, label, role)}
      />
    );
  } else if (isTokenCard && seg) {
    const copy = highlightPopoverCopy(seg);
    const isCustom =
      manual &&
      (seg.manualTag === "replace" ||
        seg.manualTag === "remove" ||
        seg.manualTag === "sensitive" ||
        !seg.manualTag);
    const title = isCustom ? "Custom Cleanup" : copy.title;
    const category = isCustom ? "Custom" : copy.category;
    const initialTag = defaultTagForSegment(seg);
    const applied =
      seg.t === "fill"
        ? !!fillers[seg.id]
        : seg.t === "meaning"
          ? !!meanings[seg.id]
          : seg.t === "term"
            ? !!terms[seg.id]
            : !!pii[seg.id];
    const matchedText = seg.manualGroup?.original ?? seg.v;
    body = (
      <HighlightCleanupPopover
        key={pop.id}
        title={title}
        category={category}
        description={copy.description}
        matchedText={matchedText}
        initialTag={initialTag}
        initialPlaceholder={defaultReplacementForSegment(seg, initialTag)}
        applied={applied}
        allowCategorySelect={manual}
        onReveal={() => {
          if (manual) {
            onUndoManual(seg.id);
            return;
          }
          if (seg.t === "fill") {
            setFillers((current) => ({ ...current, [seg.id]: false }));
          } else if (seg.t === "meaning") {
            setMeanings((current) => ({ ...current, [seg.id]: false }));
          } else if (seg.t === "term") {
            setTerms((current) => ({ ...current, [seg.id]: false }));
          } else {
            setPii((current) => ({ ...current, [seg.id]: false }));
          }
          onClose();
        }}
        onApply={(tag, placeholder, scope) => {
          const selection = selectionForSegment(turns, pop.id);
          if (scope === "everywhere") {
            if (!selection) return;
            onApplyManualEverywhere(selection, tag, placeholder);
            return;
          }
          if (manual) {
            onReapplyManual(seg.id, tag, placeholder);
            return;
          }
          if (applied) {
            onUpdatePlaceholder(seg.id, tag, placeholder);
            return;
          }
          if (!selection) return;
          onApplyManual(selection, tag, placeholder);
        }}
      />
    );
  }

  return (
    <>
      <div
        onClick={onClose}
        style={{ position: "fixed", inset: 0, zIndex: 40 }}
      />
      <div
        ref={ref}
        onClick={(e) => e.stopPropagation()}
        className="pd-popover"
        style={{
          position: "fixed",
          left: pos.left,
          top: pos.top,
          width: pos.width,
          zIndex: 41,
          background: isCardPopover ? "transparent" : c.surface,
          border: isCardPopover ? "none" : `1px solid ${c.lineStrong}`,
          borderRadius: isCardPopover ? 0 : 13,
          boxShadow: "none",
          opacity: pos.ready ? 1 : 0,
          animation: pos.ready ? "pdRise .14s ease both" : "none",
          // Token cards carry shadow-base on the inner card; clipping would hide it.
          overflow: isCardPopover ? "visible" : "hidden",
        }}
      >
        {body}
      </div>
    </>
  );
}

function SourceVideo({
  playing,
  t,
  toggle,
  name,
  compact,
  mediaUrl,
  mediaFileName,
  mediaKind,
  mediaRef,
  onTime,
  onPlayState,
  onDuration,
}) {
  const [collapsed, setCollapsed] = useState(true);
  const [trackedCompact, setTrackedCompact] = useState(compact);
  if (trackedCompact !== compact) {
    setTrackedCompact(compact);
    if (compact) setCollapsed(true);
  }
  const [mode, setMode] = useState("source");
  const share = mode === "shareable";
  const label = mediaFileName || "interview.mp4";
  const isAudio = mediaKind === "audio";

  // A single media element, kept mounted whether the panel is open or collapsed,
  // so the audio bar and this panel always play the exact same clock.
  const mediaEvents = {
    ref: mediaRef,
    src: mediaUrl,
    preload: "metadata",
    onTimeUpdate: (e) => onTime?.(e.currentTarget.currentTime),
    onPlay: () => onPlayState?.(true),
    onPause: () => onPlayState?.(false),
    onEnded: () => onPlayState?.(false),
    onLoadedMetadata: (e) => {
      const d = e.currentTarget.duration;
      if (Number.isFinite(d)) onDuration?.(d);
    },
  };
  const mediaEl = mediaUrl ? (
    isAudio ? (
      <audio
        {...mediaEvents}
        controls
        style={{ width: "100%", display: "block" }}
      />
    ) : (
      <video
        {...mediaEvents}
        controls
        style={{
          width: "100%",
          height: "100%",
          display: "block",
          objectFit: "cover",
        }}
      />
    )
  ) : null;

  return (
    <>
      <button
        onClick={() => setCollapsed(false)}
        className="pd-btn pd-video-collapsed"
        style={{
          position: "fixed",
          right: 24,
          bottom: 94,
          zIndex: 30,
          display: collapsed ? "flex" : "none",
          alignItems: "center",
          gap: 9,
          background: c.ink,
          color: "#fff",
          border: "none",
          borderRadius: 99,
          padding: "8px 15px 8px 9px",
          cursor: "pointer",
          fontFamily: F.ui,
          fontWeight: 600,
          fontSize: 12.5,
          boxShadow: "0 8px 22px rgba(28,33,27,.28)",
        }}
      >
        <span
          onClick={(e) => {
            e.stopPropagation();
            toggle();
          }}
          style={{
            display: "grid",
            placeItems: "center",
            width: 24,
            height: 24,
            borderRadius: 99,
            background: c.peridot,
          }}
        >
          {playing ? (
            <Pause size={11} fill="#fff" color="#fff" />
          ) : (
            <Play
              size={11}
              fill="#fff"
              color="#fff"
              style={{ marginLeft: 1 }}
            />
          )}
        </span>
        <span className="pd-video-collapsed-label">
          {isAudio ? "Source audio" : "Source video"}
        </span>{" "}
        <span
          style={{ fontFamily: F.mono, color: c.peridotGlow, fontWeight: 500 }}
        >
          {fmt(t)}
        </span>
      </button>

      <div
        className="pd-video-panel"
        style={{
          position: "fixed",
          right: 24,
          bottom: 94,
          zIndex: 30,
          width: 300,
          display: collapsed ? "none" : "block",
          background: c.surface,
          borderRadius: 14,
          border: `1px solid ${c.lineStrong}`,
          boxShadow: "0 14px 38px rgba(28,33,27,.22)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "9px 8px 9px 12px",
            borderBottom: `1px solid ${c.line}`,
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 99,
              background: "#D5483B",
            }}
          />
          <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: 0.2 }}>
            Source recording
          </span>
          <span style={{ fontSize: 10.5, color: c.muted, fontFamily: F.mono }}>
            {label}
          </span>
          <div style={{ flex: 1 }} />
          <button
            onClick={() => setCollapsed(true)}
            className="pd-btn"
            title="Minimize"
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: c.muted,
              padding: 3,
              display: "grid",
              placeItems: "center",
              borderRadius: 6,
            }}
          >
            <ChevronDown size={16} />
          </button>
        </div>
        <div style={{ padding: "10px 11px 0" }}>
          <Segmented
            fill
            value={mode}
            onChange={setMode}
            options={[
              ["source", "What you see"],
              ["shareable", "Shareable export"],
            ]}
          />
        </div>
        <div style={{ padding: 11 }}>
          <div
            style={{
              position: "relative",
              borderRadius: 10,
              overflow: "hidden",
              aspectRatio: isAudio ? "auto" : "16 / 9",
              background: "#1a1a1d",
              minHeight: isAudio ? 72 : undefined,
            }}
          >
            {mediaUrl ? (
              mediaEl
            ) : (
              <>
                <VideoScene share={share} name={name} />
                <div
                  style={{
                    position: "absolute",
                    top: 8,
                    left: 8,
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    background: share
                      ? "rgba(220,38,38,.94)"
                      : "rgba(26,26,28,.72)",
                    color: "#fff",
                    borderRadius: 6,
                    padding: "3px 7px",
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: 0.3,
                  }}
                >
                  {share ? (
                    <>
                      <Eraser size={10} /> Redacted for sharing
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={10} /> Untouched source
                    </>
                  )}
                </div>
                <div
                  style={{
                    position: "absolute",
                    bottom: 8,
                    right: 8,
                    fontFamily: F.mono,
                    fontSize: 11,
                    color: "#fff",
                    background: "rgba(28,33,27,.6)",
                    padding: "2px 6px",
                    borderRadius: 5,
                  }}
                >
                  {fmt(t)}
                </div>
                <button
                  onClick={toggle}
                  title={playing ? "Pause" : "Play"}
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "grid",
                    placeItems: "center",
                    background: "transparent",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  {!playing && (
                    <span
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 99,
                        background: "rgba(255,255,255,.94)",
                        display: "grid",
                        placeItems: "center",
                        boxShadow: "0 4px 14px rgba(0,0,0,.32)",
                      }}
                    >
                      <Play
                        size={18}
                        fill={c.ink}
                        color={c.ink}
                        style={{ marginLeft: 2 }}
                      />
                    </span>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
        <div
          style={{
            padding: "0 13px 13px",
            display: "flex",
            alignItems: "flex-start",
            gap: 7,
          }}
        >
          <span
            style={{
              color: share ? c.amber : c.peridot,
              marginTop: 1,
              flexShrink: 0,
              display: "grid",
              placeItems: "center",
            }}
          >
            {share ? <Eraser size={13} /> : <Lock size={13} />}
          </span>
          <p
            style={{
              fontSize: 11.5,
              color: c.inkSoft,
              lineHeight: 1.5,
              margin: 0,
            }}
          >
            {share
              ? "Faces blurred, names dropped. This is the copy teammates and exports get."
              : "The original, faces and voices intact. Only people you give access can open it."}
          </p>
        </div>
      </div>
    </>
  );
}

function VideoScene({ share, name }) {
  return (
    <svg
      viewBox="0 0 320 180"
      preserveAspectRatio="xMidYMid slice"
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      <defs>
        <linearGradient id="vbg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3a40" />
          <stop offset="1" stopColor="#191919" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill="url(#vbg)" />
      <rect
        x="16"
        y="16"
        width="74"
        height="128"
        rx="6"
        fill="#ffffff"
        opacity="0.05"
      />
      <circle cx="262" cy="34" r="58" fill="#ffffff" opacity="0.045" />
      <g style={{ filter: share ? "blur(7px)" : "none" }}>
        <path d="M64 180 q96 -66 192 0 Z" fill="#6b7689" />
        <path d="M78 180 q82 -52 164 0 Z" fill="#7e899d" />
        <rect x="148" y="98" width="24" height="24" rx="9" fill="#c79f88" />
        <circle cx="160" cy="76" r="35" fill="#d9b094" />
        <path
          d="M125 72 q3 -43 35 -43 q32 0 35 43 q-9 -19 -35 -19 q-26 0 -35 19Z"
          fill="#3c2e26"
        />
        <ellipse cx="149" cy="74" rx="2.6" ry="3.3" fill="#3c2e26" />
        <ellipse cx="171" cy="74" rx="2.6" ry="3.3" fill="#3c2e26" />
        <path
          d="M151 88 q9 6 18 0"
          stroke="#b07d62"
          strokeWidth="2.3"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <g>
        <rect
          x="14"
          y="146"
          width="196"
          height="26"
          rx="6"
          fill="rgba(8,10,14,0.6)"
        />
        {share ? (
          <>
            <rect x="22" y="153" width="74" height="11" rx="3" fill="#aeb6c2" />
            <rect x="102" y="155" width="40" height="7" rx="3" fill="#7f8895" />
          </>
        ) : (
          <>
            <text
              x="22"
              y="160"
              fill="#fff"
              fontSize="13"
              fontWeight="700"
              style={{ fontFamily: F.ui }}
            >
              {name}
            </text>
            <text
              x="22"
              y="170"
              fill="#c2c8d2"
              fontSize="8.5"
              fontWeight="500"
              style={{ fontFamily: F.ui, letterSpacing: 0.3 }}
            >
              VP OF PRODUCT · CLEARWATER
            </text>
          </>
        )}
      </g>
    </svg>
  );
}

function AudioBar({ playing, toggle, t, onScrub, duration }) {
  const ref = useRef(null);
  const scrub = (e) => {
    const r = ref.current.getBoundingClientRect();
    onScrub(
      Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * duration,
    );
  };
  const prog = t / duration;
  return (
    <footer
      className="pd-audio"
      style={{
        height: 78,
        flexShrink: 0,
        borderTop: `1px solid ${c.line}`,
        background: c.surface,
        display: "flex",
        alignItems: "center",
        gap: 18,
        padding: "0 24px",
      }}
    >
      <button
        onClick={toggle}
        className="pd-btn"
        style={{
          width: 42,
          height: 42,
          flexShrink: 0,
          borderRadius: 999,
          border: "none",
          background: c.ink,
          color: "#fff",
          cursor: "pointer",
          display: "grid",
          placeItems: "center",
        }}
      >
        {playing ? (
          <Pause size={17} fill="#fff" />
        ) : (
          <Play size={17} fill="#fff" style={{ marginLeft: 2 }} />
        )}
      </button>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 5,
          flex: 1,
          minWidth: 0,
        }}
      >
        <div
          ref={ref}
          onClick={scrub}
          style={{
            display: "flex",
            alignItems: "flex-end",
            gap: 2,
            height: 34,
            cursor: "pointer",
          }}
        >
          {WAVE.map((h, i) => {
            const played = i / WAVE.length <= prog;
            return (
              <div
                key={i}
                className="pd-bar"
                style={{
                  flex: 1,
                  height: `${h * 100}%`,
                  minWidth: 2,
                  borderRadius: 2,
                  background: played ? c.peridot : c.lineStrong,
                }}
              />
            );
          })}
        </div>
        <div
          className="pd-audio-times"
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontFamily: F.mono,
            fontSize: 11,
            color: c.muted,
          }}
        >
          <span style={{ color: c.peridotDeep, fontWeight: 500 }}>
            {fmt(t)}
          </span>
          <span
            className="pd-audio-caption"
            style={{ display: "flex", alignItems: "center", gap: 6 }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: 99,
                background: c.peridot,
                display: "inline-block",
              }}
            />
            source recording — the ground truth behind every citation
          </span>
          <span>{fmt(duration)}</span>
        </div>
      </div>
    </footer>
  );
}
