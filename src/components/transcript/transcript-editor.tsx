"use client";

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  forwardRef,
  useImperativeHandle,
  type Dispatch,
  type SetStateAction,
} from "react";
import { Menu, ShieldCheck, X } from "lucide-react";
import type { User } from "@/lib/local-user";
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
  insertManualCleanupSegment,
  manualCleanupIdsForNormalizedExactMatch,
  reapplyManualCleanup,
  removeManualCleanupSegment,
  selectionsForNormalizedExactMatches,
  type SegmentSelection,
} from "@/lib/transcript/manual-cleanup";
import {
  classifyPiiKind,
  piiPlaceholder,
  resolvePiiKind,
} from "@/lib/transcript/detect";
import {
  PII_CATEGORIES,
  resolvePiiCategoryProtection,
  setPiiCategoryProtection as applyPiiCategoryProtection,
} from "@/lib/transcript/pii-categories";
import type {
  AppliedDefinitionVersion,
  CleaningState,
  StudySetupSnapshot,
} from "@/lib/transcript/project-models";
import type { StaticCheckResult } from "@/lib/transcript/static-checks";
import { findActiveWord } from "@/lib/transcript/word-playback";
import { copyTranscriptXml } from "@/lib/transcript/transcript-clipboard";
import type { ExportDownloadFormat } from "@/lib/transcript/export";
import {
  buildExportContent,
  createExportFile,
  exportHasVisiblePii,
} from "@/lib/transcript/transcript-export";
import type {
  ManualCleanupTag,
  PiiCategoryId,
  ShieldSpeaker,
  ShieldTurn,
  ToggleMap,
} from "@/lib/transcript/types";
import type { TranscriptVersionDiff } from "@/lib/transcript/version-diff";
import type {
  TranscriptViewMode,
  TranscriptWorkspaceHandle,
  TranscriptWorkspaceSnapshot,
} from "@/lib/transcript/workspace-api";
import type { WorkspaceDictionaryEntry } from "@/lib/transcript/workspace-dictionary";
import {
  evaluateOutboundGuard,
  unresolvedCriticalRuleCount,
} from "@/lib/transcript/export-guards";
import { studyLibraryPath } from "@/lib/transcript/workspace-navigation";
import { cn } from "@/lib/utils";
import type { SidebarFocus } from "@/lib/transcript/sidebar-focus";
import {
  TranscriptSidebar,
  correctionsDetail,
  piiDetail,
  type SidebarSpeaker,
} from "@/components/transcript/transcript-sidebar";
import { TSInAppNav } from "@/components/app/ts-in-app-nav";
import { TSButton } from "@/components/app/ts-button";
import { HighlightCoachmark } from "@/components/transcript/highlight-coachmark";
import {
  ExportModal,
  type ExportSendOptions,
} from "@/components/transcript/export-modal";
import { DictionaryReview } from "@/components/transcript/dictionary-review";
import { PrivacyProtection } from "@/components/transcript/privacy-protection";
import { RulesChecklist } from "@/components/transcript/rules-checklist";
import {
  TranscriptReviewRail,
  type TranscriptReviewTab,
} from "@/components/transcript/transcript-review-rail";
import { EditorPopover, type EditorPopoverState } from "./editor/editor-popover";
import { AudioBar, SourceVideo } from "./editor/media-player";
import { sourceOffsetForBoundary } from "./editor/source-offset";
import { c, F } from "./editor/theme";
import { Turn } from "./editor/transcript-turn";
import "./transcript-editor.css";

type ExportContext = {
  exportId: string;
  exportedAt: string;
  version?: number;
};

type SpanTarget = { turnId: string; segmentId?: string };

export type ClipboardExportDetails = {
  destination: "clipboard";
  exportId: string;
  format: "xml";
  payloadSha256: string;
  proceedAnyway: boolean;
  unresolvedCriticalRules: number;
  unresolvedPersonalInfo: number;
  version?: number;
  personalInfo: { done: number; total: number };
  studySnapshot?: StudySetupSnapshot;
};

export type DownloadExportDetails = {
  destination: "download";
  exportId: string;
  format: "docx" | "txt" | "srt" | "csv" | "xml";
  fileName: string;
  payloadSha256: string;
  version?: number;
  studySnapshot?: StudySetupSnapshot;
};

export type TranscriptEditorProps = {
  embedded?: boolean;
  chrome?: boolean;
  session?: {
    id?: string;
    projectId?: string;
    title: string;
    turns: ShieldTurn[];
    speakers: Record<string, ShieldSpeaker>;
    duration: number;
    fileName?: string;
    currentVersion?: number;
    cleaningState?: CleaningState;
    studySetupSnapshot?: StudySetupSnapshot;
    appliedDefinitions?: AppliedDefinitionVersion[];
    contextDocumentIds?: string[];
  } | null;
  onBack?: (() => void) | null;
  user?: { email?: string | null } | null;
  authUser?: User | null;
  onLogin?: (() => void) | null;
  mediaUrl?: string | null;
  mediaFileName?: string | null;
  mediaKind?: "text" | "audio" | "video";
  sidebarFocus?: SidebarFocus | null;
  ruleChecks?: StaticCheckResult[];
  contextSourceNames?: string[];
  setupUpdateAvailable?: boolean;
  setupUpdateBusy?: boolean;
  setupUpdateLabel?: string;
  onApplySetupUpdate?: (() => void) | null;
  studyId?: string;
  storageAccountId?: string | null;
  readOnly?: boolean;
  versionDiff?: TranscriptVersionDiff | null;
  onWorkspaceChange?: (
    snapshot: TranscriptWorkspaceSnapshot & {
      editingSpeakerId?: string | null;
    },
  ) => void;
  /** Fired after a successful clipboard copy; resolve only after its audit is durable. */
  onClipboardExport?: (details: ClipboardExportDetails) => Promise<void>;
  /** Fired before a file is released; resolve only after its audit is durable. */
  onDownloadExport?: (details: DownloadExportDetails) => Promise<void>;
};

const EMPTY_RULE_CHECKS: StaticCheckResult[] = [];
const EMPTY_CONTEXT_SOURCE_NAMES: string[] = [];
const DEFAULT_SPEAKERS: Record<string, ShieldSpeaker> = {
  S1: { label: "Speaker A", role: "Moderator" },
  S2: { label: "Speaker B", role: "Participant" },
};

function splitDocTitle(docTitle: string): string[] {
  if (docTitle.includes(" · ")) return docTitle.split(" · ");
  if (docTitle.includes(" - ")) return docTitle.split(" - ");
  return [docTitle];
}

const TranscriptEditor = forwardRef<
  TranscriptWorkspaceHandle,
  TranscriptEditorProps
>(function TranscriptEditor(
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
    mergeStaticDetectionsIntoTurns(session?.turns ?? PLAYGROUND_DEMO_TURNS, {
      includeRegexPii: true,
      dictionary: initialDictionary,
    }),
    initialDictionary,
  );
  const duration = session?.duration ?? PLAYGROUND_DEMO_DURATION;
  const docTitle = session?.title ?? PLAYGROUND_DEMO_TITLE;
  const titleParts = splitDocTitle(docTitle);
  const initialToggleMaps = redactionToggleMaps(
    turnsInitial,
    session?.cleaningState,
  );

  const [turns, setTurns] = useState(turnsInitial);
  const [view, setView] = useState<TranscriptViewMode>("cleaned");
  const [speakers, setSpeakers] = useState(
    session?.speakers ?? DEFAULT_SPEAKERS,
  );
  const [editingSp, setEditingSp] = useState<string | null>(null);
  const [fillers, setFillers] = useState(() => initialToggleMaps.fillers);
  const [meanings, setMeanings] = useState(() => initialToggleMaps.meanings);
  const [pii, setPii] = useState(() => initialToggleMaps.pii);
  const [piiCategoryProtection, setPiiCategoryProtection] = useState(() =>
    resolvePiiCategoryProtection(session?.cleaningState?.piiCategoryProtection),
  );
  const [terms, setTerms] = useState(() => initialToggleMaps.terms);
  const [dictionaryEntries, setDictionaryEntries] = useState(initialDictionary);
  const [pop, setPop] = useState<EditorPopoverState | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportContext, setExportContext] = useState<ExportContext | null>(
    null,
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pendingActionRef = useRef<(() => void) | null>(null);
  const appRef = useRef<HTMLDivElement>(null);
  const ruleTargetElementsRef = useRef<HTMLElement[]>([]);
  const [compact, setCompact] = useState(false);
  const [reviewDrawer, setReviewDrawer] = useState(false);

  const navigateToRuleSpan = useCallback((span: SpanTarget) => {
    const root = appRef.current;
    if (!root) return;

    for (const element of ruleTargetElementsRef.current) {
      element.classList.remove("pd-rule-target");
    }

    const segmentMatches = span.segmentId
      ? [...root.querySelectorAll<HTMLElement>("[data-segment-id]")].filter(
          (element) => element.dataset.segmentId === span.segmentId,
        )
      : [];
    const turnMatch = [...root.querySelectorAll<HTMLElement>("[data-turn-id]")].find(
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
    (action: () => void) => {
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

  const mediaRef = useRef<HTMLMediaElement>(null);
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
    (sec: number) => {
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
  const activeWordRef = useRef<HTMLElement>(null);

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
      const startTurn = startElement?.closest<HTMLElement>(".pd-turn-text");
      const endTurn = endElement?.closest<HTMLElement>(".pd-turn-text");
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

  const applyManualCleanup = (
    selection: SegmentSelection,
    tag: ManualCleanupTag,
    replacement: string,
  ) => {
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

  const applyManualCleanupEverywhere = (
    selection: SegmentSelection,
    tag: ManualCleanupTag,
    replacement: string,
  ) => {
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

  const undoManualCleanup = (segmentId: string) => {
    setTurns((current) =>
      current.map((turn) => removeManualCleanupSegment(turn, segmentId)),
    );
    const removeToggle = (setter: Dispatch<SetStateAction<ToggleMap>>) => {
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

  const syncManualToggle = (segmentId: string, tag: ManualCleanupTag) => {
    const removeToggle = (setter: Dispatch<SetStateAction<ToggleMap>>) => {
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

  const reapplyManual = (
    segmentId: string,
    tag: ManualCleanupTag,
    replacement: string,
  ) => {
    setTurns((current) => {
      const next = reapplyManualCleanup(current, segmentId, tag, replacement);
      return next ?? current;
    });
    syncManualToggle(segmentId, tag);
    closePop();
  };

  useEffect(() => {
    const maps = redactionToggleMaps(turns, { piiCategoryProtection });
    const merge = (prev: ToggleMap, next: ToggleMap) => {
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
    const onKey = (e: KeyboardEvent) => {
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
  const [reviewTab, setReviewTab] = useState<TranscriptReviewTab>(() =>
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
    (val: boolean) => {
      setFillers((prev) =>
        Object.fromEntries(Object.keys(prev).map((k) => [k, val])),
      );
    },
    [setFillers],
  );
  const setAllMeanings = useCallback(
    (val: boolean) => {
      setMeanings((prev) =>
        Object.fromEntries(Object.keys(prev).map((k) => [k, val])),
      );
    },
    [setMeanings],
  );
  const setAllPii = useCallback(
    (val: boolean) => {
      setPiiCategoryProtection(
        Object.fromEntries(
          PII_CATEGORIES.map((category) => [category.id, val]),
        ) as Record<PiiCategoryId, boolean>,
      );
      setPii((prev) =>
        Object.fromEntries(Object.keys(prev).map((key) => [key, val])),
      );
    },
    [setPii, setPiiCategoryProtection],
  );
  const setPiiCategory = useCallback(
    (categoryId: PiiCategoryId, protectedValue: boolean) => {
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
    (segmentIds: string[], applied: boolean) => {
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
    (val: boolean) => {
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
    (nextDictionary: WorkspaceDictionaryEntry[]) => {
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
    (entries: WorkspaceDictionaryEntry[]) => {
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
    (term: string, heard?: string) => {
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
      const added = { term: cleaned, heard: heardValue, enabled: true };
      const nextEntries = [...dictionaryEntries, added];
      persistDictionary(nextEntries);
      redetectWithDictionary(nextEntries);
      if (storageAccountId && session?.projectId) {
        void appendAuditEvent(storageAccountId, {
          id: crypto.randomUUID(),
          projectId: session.projectId,
          transcriptId: session.id,
          action: "dictionary.added",
          actor: { type: "user", id: authUser?.id },
          target: { dictionaryEntryKey: dictionaryEntryKey(added) },
          after: added,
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
    (term: string) => {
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
    (context: { exportId?: string; version?: number } = {}) => {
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
    async (format: ExportDownloadFormat, options: ExportSendOptions = {}) => {
      const guard = evaluateOutboundGuard({
        action: format,
        visibleHardPii,
        ruleChecks,
        proceedAnyway: Boolean(options.proceedAnyway),
      });
      if (guard.blocked) throw new Error(guard.reason ?? "Export blocked.");
      if (session?.id && !onDownloadExport) {
        throw new Error(
          "An audit callback is required before downloading this transcript.",
        );
      }
      const exportMetadata = buildCurrentExportMeta();
      const file = await createExportFile(format, {
        speakers,
        fillers,
        meanings,
        pii,
        terms,
        turns,
        duration,
        docTitle,
        metadata: exportMetadata,
      });
      await onDownloadExport?.({
        destination: "download",
        exportId: exportMetadata.exportId,
        format,
        fileName: file.fileName,
        payloadSha256: file.payloadSha256,
        version: exportMetadata.version,
        studySnapshot: session?.studySetupSnapshot,
      });
      const url = URL.createObjectURL(
        new Blob([file.payload], { type: file.mimeType }),
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.fileName;
      anchor.click();
      URL.revokeObjectURL(url);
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
              className={cn(
                "pd-btn pd-panel-btn",
                sidebarOpen && "pd-panel-btn--open",
              )}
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
              role: sp.role as SidebarSpeaker["role"],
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
        <EditorPopover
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
                      term:
                        placeholder.trim() ||
                        ("term" in segment ? segment.term : "") ||
                        segment.v,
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
              error: guard.reason ?? "Export blocked.",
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
          const exportInput = {
            speakers,
            fillers,
            meanings,
            pii,
            terms,
            turns,
            duration,
            docTitle,
            metadata: exportMetadata,
          };
          if (exportHasVisiblePii("xml", exportInput)) {
            return {
              ok: false,
              error:
                "Copy blocked because the final rendered text contains a hard identifier.",
            };
          }
          const result = await copyTranscriptXml(
            buildExportContent("xml", exportInput),
          );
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
export type { TranscriptWorkspaceHandle, TranscriptWorkspaceSnapshot };
