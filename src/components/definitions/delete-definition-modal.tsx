"use client";

import { useEffect, useId, useRef } from "react";
import { TSButton } from "@/components/app/ts-button";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function DeleteDefinitionModal({
  title,
  description,
  open,
  confirming,
  onCancel,
  onConfirm,
}: {
  title: string;
  description: string;
  open: boolean;
  confirming?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmingRef = useRef(Boolean(confirming));
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    confirmingRef.current = Boolean(confirming);
    onCancelRef.current = onCancel;
  }, [confirming, onCancel]);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    cancelRef.current?.focus();

    const focusableInDialog = () => {
      const dialog = dialogRef.current;
      if (!dialog) return [] as HTMLElement[];
      return Array.from(
        dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((element) => element.offsetParent !== null);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!confirmingRef.current) onCancelRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = focusableInDialog();
      if (!focusable.length) {
        event.preventDefault();
        dialogRef.current?.focus();
        return;
      }
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !dialogRef.current?.contains(active)) {
          event.preventDefault();
          last.focus();
        }
        return;
      }
      if (active === last || !dialogRef.current?.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="p-md fixed inset-0 z-50 flex items-center justify-center">
      <button
        type="button"
        className="absolute inset-0 bg-black/20"
        aria-label="Close dialog"
        tabIndex={-1}
        onClick={() => {
          if (!confirming) onCancel();
        }}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-busy={confirming || undefined}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        className="border-stroke-light bg-background-white gap-md rounded-base p-md relative z-10 flex w-full max-w-[495px] flex-col items-end border shadow-lg outline-none"
      >
        <div className="gap-xs flex w-full flex-col items-start">
          <h2
            id={titleId}
            className="text-body-lg text-text-primary tracking-(--tracking-body-lg) leading-(--leading-body-lg) w-full font-normal"
          >
            Delete this rule?
          </h2>
          <p
            id={descriptionId}
            className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) max-w-[404px] font-normal"
          >
            Deleting this rule will remove it as a check on your transcripts.
          </p>
        </div>

        <div className="border-stroke-light bg-background-light rounded-base p-s flex w-full flex-col border">
          <div className="flex w-full flex-col gap-px">
            <p className="text-body-sm text-text-primary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
              {title}
            </p>
            <p className="text-caption text-text-secondary tracking-(--tracking-caption) leading-(--leading-caption) font-normal">
              {description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-[9px]">
          <TSButton
            ref={cancelRef}
            variant="secondary"
            onClick={() => {
              if (!confirming) onCancel();
            }}
          >
            Cancel
          </TSButton>
          <TSButton variant="danger" onClick={onConfirm} disabled={confirming}>
            {confirming ? "Deleting…" : "Delete this rule"}
          </TSButton>
        </div>
      </div>
    </div>
  );
}
