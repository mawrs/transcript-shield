"use client";

import { useEffect, useId, useRef } from "react";
import { TSButton } from "@/components/app/ts-button";

export function RemoveTranscriptModal({
  fileName,
  open,
  onCancel,
  onConfirm,
}: {
  fileName: string;
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="p-md fixed inset-0 z-50 flex items-center justify-center">
      <button
        type="button"
        className="absolute inset-0 bg-black/20"
        aria-label="Close dialog"
        onClick={onCancel}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="border-stroke-light bg-background-white gap-md rounded-base p-md relative z-10 flex w-full max-w-[495px] flex-col items-end border shadow-lg"
      >
        <div className="gap-xs flex w-full flex-col items-start">
          <h2
            id={titleId}
            className="text-body-lg text-text-primary tracking-(--tracking-body-lg) leading-(--leading-body-lg) w-full font-normal"
          >
            Delete “{fileName}”
          </h2>
          <p
            id={descriptionId}
            className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) max-w-[404px] font-normal"
          >
            This permanently deletes the transcript, its history, and redaction
            work from this browser.
          </p>
        </div>

        <div className="border-stroke-light bg-background-light rounded-base p-s flex w-full flex-col border">
          <p className="text-caption text-text-primary tracking-(--tracking-caption) leading-(--leading-caption) font-medium">
            This cannot be undone. Export first if you need to keep a copy.
          </p>
        </div>

        <div className="flex items-center gap-[9px]">
          <TSButton ref={cancelRef} variant="secondary" onClick={onCancel}>
            Cancel
          </TSButton>
          <TSButton variant="danger" onClick={onConfirm}>
            Delete transcript
          </TSButton>
        </div>
      </div>
    </div>
  );
}
