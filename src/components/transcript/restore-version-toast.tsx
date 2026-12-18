"use client";

import { CheckCircle2, X } from "lucide-react";
import { useEffect } from "react";
import { TSButton } from "@/components/app/ts-button";

export function RestoreVersionToast({
  locationLabel,
  onViewHistory,
  onDismiss,
}: {
  locationLabel: string;
  onViewHistory: () => void;
  onDismiss: () => void;
}) {
  useEffect(() => {
    const timeoutId = window.setTimeout(onDismiss, 6000);
    return () => window.clearTimeout(timeoutId);
  }, [onDismiss]);

  const place = locationLabel === "Home" ? "on Home" : `in ${locationLabel}`;

  return (
    <div
      role="status"
      className="border-stroke-light bg-background-white shadow-base rounded-base p-s gap-s right-md top-19 fixed z-50 flex w-80 items-start border"
    >
      <CheckCircle2
        className="text-text-success-strong mt-0.5 size-4 shrink-0"
        aria-hidden
      />
      <div className="gap-xxs flex min-w-0 flex-1 flex-col">
        <p className="text-body-sm text-text-primary leading-(--leading-body-sm) font-medium">
          Restored previous content
        </p>
        <p className="text-caption text-text-secondary leading-(--leading-caption)">
          Saved as a new version {place}. The older snapshot is unchanged.
        </p>
        <TSButton
          variant="ghost"
          size="sm"
          className="text-text-brand -ml-1 w-fit px-1"
          onClick={onViewHistory}
        >
          View history
        </TSButton>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="text-text-tertiary hover:text-text-primary flex size-6 shrink-0 items-center justify-center"
        aria-label="Dismiss restore notice"
      >
        <X className="size-3.5" strokeWidth={2} aria-hidden />
      </button>
    </div>
  );
}
