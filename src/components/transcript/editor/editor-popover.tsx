"use client";

import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { HighlightCleanupPopover } from "@/components/transcript/highlight-cleanup-popover";
import { SpeakerEditPopover } from "@/components/transcript/speaker-edit-popover";
import { resolvePiiKind } from "@/lib/transcript/detect";
import {
  defaultReplacementForSegment,
  defaultTagForSegment,
  selectionForSegment,
  type SegmentSelection,
} from "@/lib/transcript/manual-cleanup";
import type {
  CleanupSegment,
  CleanupToggles,
  ManualCleanupTag,
  PiiKind,
  ShieldSpeaker,
  ShieldTurn,
  ToggleMap,
} from "@/lib/transcript/types";
import { c } from "./theme";
import type { SegmentPopoverKind } from "./transcript-turn";

export type EditorPopoverState =
  | { kind: SegmentPopoverKind | "speaker"; id: string; rect: DOMRect }
  | (SegmentSelection & { kind: "create"; turnCount: number; rect: DOMRect });

type ApplyCleanup = (
  selection: SegmentSelection,
  tag: ManualCleanupTag,
  replacement: string,
) => void;

type UpdateCleanup = (
  segmentId: string,
  tag: ManualCleanupTag,
  replacement: string,
) => void;

type SetToggles = Dispatch<SetStateAction<ToggleMap>>;

const PII_LABEL: Record<PiiKind, string> = {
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
const PII_DESCRIPTION: Partial<Record<PiiKind, string>> = {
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

function highlightPopoverCopy(seg: CleanupSegment) {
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
  return {
    title: "Transcription Fix",
    category: "Dictionary",
    description: `Heard as “${seg.heard}”. Corrects to “${seg.term}”.`,
  };
}

export function EditorPopover({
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
}: CleanupToggles & {
  pop: EditorPopoverState;
  onClose: () => void;
  turns: ShieldTurn[];
  speakers: Record<string, ShieldSpeaker>;
  setFillers: SetToggles;
  setMeanings: SetToggles;
  setPii: SetToggles;
  setTerms: SetToggles;
  onApplyManual: ApplyCleanup;
  onApplyManualEverywhere: ApplyCleanup;
  onUndoManual: (segmentId: string) => void;
  onReapplyManual: UpdateCleanup;
  onUpdatePlaceholder: UpdateCleanup;
  onSaveSpeaker: (id: string, label: string, role: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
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
    const left = Math.max(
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

  const seg =
    pop.kind === "create"
      ? undefined
      : turns
          .flatMap((turn) => turn.segs)
          .find((s): s is CleanupSegment => s.t !== "txt" && s.id === pop.id);
  const manual = seg?.id?.startsWith("manual-");
  let body: ReactNode = null;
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
    const speaker = speakers[pop.id] ?? {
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
