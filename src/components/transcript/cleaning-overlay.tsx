"use client";

import { clsx } from "clsx/lite";

export function TranscriptCleaningOverlay({
  title = "Cleaning transcript",
  subtitle = "Protecting hard PII and applying Dictionary corrections…",
}: {
  title?: string;
  subtitle?: string;
}) {
  return (
    <div
      className="bg-mauve-950/45 z-100 fixed inset-0 grid place-items-center p-6"
      role="status"
      aria-live="polite"
    >
      <div className="border-mauve-200 dark:border-mauve-800 dark:bg-mauve-950 max-w-sm rounded-2xl border bg-white px-12 py-10 text-center">
        <div className="border-mauve-200 border-t-primary dark:border-mauve-700 dark:border-t-primary mx-auto mb-5 size-10 animate-spin rounded-full border-[3px]" />
        <p className="font-display text-mauve-950 text-lg/7 font-semibold dark:text-white">
          {title}
        </p>
        <p className="text-mauve-700 dark:text-mauve-400 mt-2 text-sm/7">
          {subtitle}
        </p>
      </div>
    </div>
  );
}

export function UploadDropzoneNotice({
  message,
  variant = "error",
  className,
}: {
  message: string;
  variant?: "error" | "notice";
  className?: string;
}) {
  return (
    <p
      className={clsx(
        "text-sm/7",
        variant === "error"
          ? "text-destructive"
          : "text-mauve-700 dark:text-mauve-400",
        className,
      )}
    >
      {message}
    </p>
  );
}
