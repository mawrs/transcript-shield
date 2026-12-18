"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { TSButton } from "@/components/app/ts-button";
import { cn } from "@/lib/utils";

export function SourcePreviewModal({
  fileName,
  text,
  included,
  kindLabel,
  contentHash,
  extractionStatus,
  wordCountLabel,
  open,
  onClose,
}: {
  fileName: string;
  text: string;
  included: boolean;
  kindLabel: string;
  contentHash: string;
  extractionStatus: "complete" | "failed";
  wordCountLabel: string;
  open: boolean;
  onClose: () => void;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="p-md fixed inset-0 z-50 flex items-center justify-center">
      <button
        type="button"
        className="absolute inset-0 bg-black/20"
        aria-label="Close dialog"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="border-stroke-light bg-background-white gap-md rounded-base p-md relative z-10 flex h-[min(556px,80dvh)] w-full max-w-[1100px] flex-col border shadow-lg"
      >
        <div className="gap-s flex w-full items-start justify-between">
          <div className="gap-xxs flex min-w-0 flex-1 flex-col">
            <h2
              id={titleId}
              className="text-body-lg text-text-primary tracking-(--tracking-body-lg) leading-(--leading-body-lg) truncate font-normal"
            >
              {fileName}
            </h2>
            <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) gap-xs flex items-center font-normal">
              <span
                className={cn(
                  "text-caption rounded-base shrink-0 border px-1.5 py-0.5 text-center font-medium leading-4",
                  included
                    ? "bg-background-success-soft border-stroke-success-subtle text-text-success-strong"
                    : "text-text-heading border-gray-200 bg-gray-50",
                )}
              >
                {included ? "Active" : "Inactive"}
              </span>
              <span aria-hidden>·</span>
              <span>{wordCountLabel}</span>
              <span aria-hidden>·</span>
              <span>{kindLabel}</span>
              <span aria-hidden>·</span>
              <span>{extractionStatus}</span>
            </p>
            <p className="text-caption text-text-tertiary truncate font-mono">
              SHA-256 {contentHash}
            </p>
          </div>
          <TSButton
            ref={closeRef}
            variant="ghost"
            iconOnly
            size="base"
            className="text-text-secondary size-6 shrink-0"
            aria-label="Close preview"
            onClick={onClose}
          >
            <X className="size-4" strokeWidth={1.75} />
          </TSButton>
        </div>

        <div className="border-stroke-light bg-background-light rounded-base flex min-h-0 flex-1 flex-col overflow-hidden border">
          <div className="py-xs pl-s min-h-0 flex-1 overflow-y-auto">
            <pre className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) max-w-[65ch] whitespace-pre-wrap font-sans font-normal">
              {text}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
