export type CleanupFocusCategory = "fill" | "pii" | "term" | "meaning";

export type SidebarFocus =
  | { type: "speaker"; id: string }
  | { type: "cleanup"; category: CleanupFocusCategory }
  | { type: "dictionary"; term: string; heard: string };

export function toggleSidebarFocus(
  current: SidebarFocus | null,
  next: SidebarFocus,
): SidebarFocus | null {
  if (!current) return next;
  if (current.type !== next.type) return next;
  if (current.type === "speaker" && next.type === "speaker") {
    return current.id === next.id ? null : next;
  }
  if (current.type === "cleanup" && next.type === "cleanup") {
    return current.category === next.category ? null : next;
  }
  if (current.type === "dictionary" && next.type === "dictionary") {
    return current.term === next.term && current.heard === next.heard
      ? null
      : next;
  }
  return next;
}

export function isSpeakerFocused(
  focus: SidebarFocus | null,
  speakerId: string,
): boolean {
  return focus?.type === "speaker" && focus.id === speakerId;
}

export function isCleanupFocused(
  focus: SidebarFocus | null,
  category: CleanupFocusCategory,
): boolean {
  return focus?.type === "cleanup" && focus.category === category;
}

export function isDictionaryFocused(
  focus: SidebarFocus | null,
  term: string,
  heard: string,
): boolean {
  return (
    focus?.type === "dictionary" && focus.term === term && focus.heard === heard
  );
}

export function isTurnDimmed(
  focus: SidebarFocus | null,
  speakerId: string,
): boolean {
  return focus?.type === "speaker" && focus.id !== speakerId;
}

export function isSegmentDimmed(
  focus: SidebarFocus | null,
  seg: { t: string; term?: string; heard?: string } | null | undefined,
): boolean {
  if (!focus || focus.type === "speaker") return false;
  if (!seg) return true;
  if (focus.type === "cleanup") return seg.t !== focus.category;
  if (focus.type === "dictionary") {
    return !(
      seg.t === "term" &&
      seg.term === focus.term &&
      seg.heard === focus.heard
    );
  }
  return false;
}
