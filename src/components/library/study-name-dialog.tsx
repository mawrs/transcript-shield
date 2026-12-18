"use client";

import { useId, useState } from "react";
import { TSButton } from "@/components/app/ts-button";

export function StudyNameDialog({
  open,
  mode,
  initialTitle = "",
  saving = false,
  error,
  onCancel,
  onSave,
}: {
  open: boolean;
  mode: "create" | "rename";
  initialTitle?: string;
  saving?: boolean;
  error?: string | null;
  onCancel: () => void;
  onSave: (title: string) => void;
}) {
  const titleId = useId();
  const [value, setValue] = useState(initialTitle);

  if (!open) return null;

  const submit = () => {
    const title = value.trim();
    if (title) onSave(title);
  };

  return (
    <div className="p-md fixed inset-0 z-50 flex items-center justify-center">
      <button
        type="button"
        className="absolute inset-0 bg-black/30"
        aria-label="Close dialog"
        onClick={onCancel}
      />
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="border-stroke-light bg-background-white shadow-base gap-md rounded-base p-md relative z-10 flex w-full max-w-md flex-col border"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="gap-xxs flex flex-col">
          <h2 id={titleId} className="text-subheading text-text-primary">
            {mode === "create" ? "New study" : "Rename study"}
          </h2>
          <p className="text-body-sm text-text-secondary">
            {mode === "create"
              ? "Create an empty Study, then add transcripts and setup."
              : "This changes the Study name without changing its contents."}
          </p>
        </div>
        <label className="gap-xxs flex flex-col">
          <span className="text-caption text-text-secondary">Study name</span>
          <input
            autoFocus
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="border-stroke-light bg-background-white text-body-sm text-text-primary rounded-base p-xs focus-visible:border-stroke-dark border outline-none"
          />
        </label>
        {error ? (
          <p className="text-body-sm text-text-danger" role="alert">
            {error}
          </p>
        ) : null}
        <div className="gap-xs flex justify-end">
          <TSButton
            type="button"
            variant="secondary"
            disabled={saving}
            onClick={onCancel}
          >
            Cancel
          </TSButton>
          <TSButton type="submit" disabled={saving || !value.trim()}>
            {saving
              ? "Saving…"
              : mode === "create"
                ? "Create study"
                : "Save name"}
          </TSButton>
        </div>
      </form>
    </div>
  );
}
