"use client";

import type { MouseEvent, Ref } from "react";
import { piiPlaceholder, safePiiReplacement } from "@/lib/transcript/detect";
import {
  isSegmentDimmed,
  isTurnDimmed,
  type SidebarFocus,
} from "@/lib/transcript/sidebar-focus";
import type {
  CleanupSegment,
  CleanupToggles,
  ShieldSpeaker,
  ShieldTurn,
  ToggleMap,
  TurnSegment,
  TurnWord,
} from "@/lib/transcript/types";
import type {
  TranscriptVersionDiff,
  VersionChangeKind,
} from "@/lib/transcript/version-diff";
import {
  mapWordsToSegments,
  wordNeedsSpace,
} from "@/lib/transcript/word-playback";
import type { TranscriptViewMode } from "@/lib/transcript/workspace-api";
import { cn } from "@/lib/utils";

export type SegmentPopoverKind = "fill" | "meaning" | "pii" | "term";

export type SegmentClickHandler = (
  kind: SegmentPopoverKind,
  id: string,
  rect: DOMRect,
) => void;

function segmentCleanupApplied(
  seg: TurnSegment | undefined,
  fillers: ToggleMap,
  meanings: ToggleMap,
  pii: ToggleMap,
  terms: ToggleMap,
): boolean {
  if (!seg || seg.t === "txt") return false;
  if (seg.t === "fill") return !!fillers[seg.id];
  if (seg.t === "meaning") return !!meanings[seg.id];
  if (seg.t === "pii") return !!pii[seg.id];
  return !!terms[seg.id];
}

function groupedCleanupLabel(seg: CleanupSegment): string {
  const replacement =
    ("replacement" in seg ? seg.replacement : undefined) ??
    (seg.t === "term" ? seg.term : null) ??
    (seg.t === "pii" ? piiPlaceholder(seg.kind, seg.v) : null) ??
    (seg.manualTag === "remove" ? "[removed passage]" : "[cleaned passage]");
  return `${replacement} · ${seg.manualGroup?.turnCount} turns`;
}

function segmentPopoverKind(seg: CleanupSegment): SegmentPopoverKind {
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
}: CleanupToggles & {
  word: TurnWord;
  seg: TurnSegment;
  isActive: boolean;
  isFirstInSeg: boolean;
  sourceStart: number;
  sourceEnd: number;
  segmentStart: number;
  segmentEnd: number;
  view: TranscriptViewMode;
  dimmed: boolean;
  onItem?: SegmentClickHandler;
  onSeekWord: (seconds: number) => void;
  hasMedia: boolean;
  wordRef: Ref<HTMLElement> | null;
  versionChange?: VersionChangeKind;
}) {
  const orig = view === "original";
  const baseClass = cn(
    "pd-word",
    isActive && "pd-word--active",
    dimmed && "pd-focus-dimmed",
    versionChange && `pd-version-diff--${versionChange}`,
  );
  const seek = (e: MouseEvent) => {
    e.stopPropagation();
    if (hasMedia) onSeekWord(word.s);
  };
  const refProps =
    isActive && wordRef
      ? { ref: wordRef as Ref<HTMLSpanElement & HTMLButtonElement> }
      : {};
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
  const segmentTargetProps =
    seg.t === "txt" ? {} : { "data-segment-id": seg.id };

  if (seg.t === "txt") {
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
    if (seg.manualGroup?.part === "continuation" || !isFirstInSeg) return null;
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

export function Turn({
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
}: CleanupToggles & {
  turn: ShieldTurn;
  active: boolean;
  speaker: ShieldSpeaker;
  view: TranscriptViewMode;
  sidebarFocus: SidebarFocus | null;
  hasMedia: boolean;
  activeWordIndex: number;
  activeWordRef: Ref<HTMLElement>;
  onSeek: () => void;
  onSeekWord: (seconds: number) => void;
  onSelect?: () => void;
  onEditSpeaker?: (rect: DOMRect) => void;
  onItem?: SegmentClickHandler;
  versionDiff: TranscriptVersionDiff | null;
}) {
  const onlySegment = turn.segs.length === 1 ? turn.segs[0] : null;
  if (
    view !== "original" &&
    onlySegment &&
    onlySegment.t !== "txt" &&
    onlySegment.manualGroup?.part === "continuation" &&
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
  const seekUnlessText = (e: MouseEvent) => {
    if ((e.target as Element).closest(".pd-turn-time, .pd-turn-text")) return;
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
                      seg.t === "txt" ? undefined : versionDiff?.segments[seg.id]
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
                    segment.t === "txt"
                      ? undefined
                      : versionDiff?.segments[segment.id]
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
}: CleanupToggles & {
  s: TurnSegment;
  sourceStart: number;
  sourceEnd: number;
  view: TranscriptViewMode;
  dimmed: boolean;
  onItem?: SegmentClickHandler;
  versionChange?: VersionChangeKind;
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
  const segmentTargetProps =
    s.t === "txt" ? {} : { "data-segment-id": s.id };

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
    if (s.manualGroup?.part === "continuation") return null;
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
