"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "shield:highlight-coachmark-dismissed";

type Anchor = {
  top: number;
  left: number;
};

function wasDismissed() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return true;
  }
}

function markDismissed() {
  try {
    localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    /* ignore */
  }
}

export function HighlightCoachmark({
  enabled,
  revision = 0,
  scrollRootSelector = ".pd-main-inner",
}: {
  enabled: boolean;
  /** Bump when transcript segments change so we re-anchor. */
  revision?: number;
  scrollRootSelector?: string;
}) {
  const [anchor, setAnchor] = useState<Anchor | null>(null);

  const dismiss = useCallback(() => {
    setAnchor(null);
    markDismissed();
  }, []);

  const measure = useCallback(() => {
    if (wasDismissed()) {
      setAnchor(null);
      return;
    }
    const el = document.querySelector(
      `${scrollRootSelector} .pd-seg--pii-redacted, ${scrollRootSelector} .pd-seg--pii`,
    ) as HTMLElement | null;
    if (!el) {
      setAnchor(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      setAnchor(null);
      return;
    }
    setAnchor({
      top: rect.top,
      left: rect.left + rect.width / 2,
    });
  }, [scrollRootSelector]);

  useEffect(() => {
    if (!enabled || wasDismissed()) {
      queueMicrotask(() => setAnchor(null));
      return;
    }

    const timers = [
      window.setTimeout(measure, 50),
      window.setTimeout(measure, 250),
    ];
    const root = document.querySelector(scrollRootSelector);

    root?.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);

    const onPointerDown = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest(".pd-seg") ||
        target.closest("[data-highlight-coachmark]")
      ) {
        dismiss();
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      root?.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [enabled, measure, dismiss, scrollRootSelector, revision]);

  if (!enabled || !anchor) return null;

  return (
    <div
      data-highlight-coachmark
      className="pointer-events-none fixed z-50 flex -translate-x-1/2 -translate-y-full flex-col items-center"
      style={{ top: anchor.top - 6, left: anchor.left }}
      role="status"
    >
      <div className="bg-background-dark text-text-white rounded-base px-xs py-xs text-caption leading-(--leading-body) tracking-(--tracking-caption) shadow-xs mb-[-1px] whitespace-nowrap text-center font-normal">
        Click a highlighted term to decide what happens to it
      </div>
      <div
        className="h-0 w-0 border-x-[7px] border-t-[8px] border-x-transparent border-t-[var(--color-background-dark,#061b31)]"
        aria-hidden
      />
    </div>
  );
}
