"use client";

import { useId, useMemo, useState } from "react";
import { TSButton } from "@/components/app/ts-button";
import type { TranscriptLibraryItem } from "./transcript-library-row";

export function DeleteStudyDialog({
  open,
  studyTitle,
  transcripts,
  deleting = false,
  error,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  studyTitle: string;
  transcripts: TranscriptLibraryItem[];
  deleting?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (moveToHomeTranscriptIds: string[]) => void;
}) {
  const headingId = useId();
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const transcriptIds = useMemo(
    () => new Set(transcripts.map((transcript) => transcript.id)),
    [transcripts],
  );
  const selectedIds = savedIds.filter((transcriptId) =>
    transcriptIds.has(transcriptId),
  );
  const selectedIdSet = new Set(selectedIds);

  if (!open) return null;

  const deleteCount = transcripts.length - selectedIds.length;
  const cancel = () => {
    setSavedIds([]);
    onCancel();
  };

  return (
    <div className="p-md fixed inset-0 z-50 flex items-center justify-center">
      <button
        type="button"
        className="absolute inset-0 bg-black/35"
        aria-label="Close delete Study dialog"
        onClick={cancel}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="border-stroke-danger-subtle bg-background-white shadow-base gap-md rounded-base p-md relative z-10 flex max-h-[85vh] w-full max-w-xl flex-col border"
      >
        <div className="gap-xxs flex flex-col">
          <h2 id={headingId} className="text-subheading text-text-primary">
            Delete “{studyTitle}”?
          </h2>
          <p className="text-body-sm text-text-danger">
            The Study setup and every transcript not saved below will be
            permanently deleted.
          </p>
        </div>

        {transcripts.length ? (
          <section className="gap-xs flex min-h-0 flex-col">
            <h3 className="text-body-sm text-text-primary font-medium">
              Move transcripts to Home before deleting
            </h3>
            <div className="border-stroke-light divide-stroke-light min-h-0 divide-y overflow-y-auto rounded-md border">
              {transcripts.map((transcript) => {
                const checked = selectedIdSet.has(transcript.id);
                return (
                  <label
                    key={transcript.id}
                    className="gap-xs hover:bg-background-light p-s flex cursor-pointer items-start"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={deleting}
                      onChange={(event) =>
                        setSavedIds((current) =>
                          event.target.checked
                            ? [...current, transcript.id]
                            : current.filter((id) => id !== transcript.id),
                        )
                      }
                      className="mt-0.5"
                    />
                    <span className="min-w-0">
                      <span className="text-body-sm text-text-primary block truncate">
                        {transcript.fileName}
                      </span>
                      <span className="text-caption text-text-tertiary">
                        {checked
                          ? "Will move to Home"
                          : "Will be permanently deleted"}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </section>
        ) : (
          <p className="text-body-sm text-text-secondary">
            This Study has no transcripts.
          </p>
        )}

        <div className="border-stroke-light bg-background-extra-light gap-1 rounded-md border p-3">
          <p className="text-body-sm text-text-primary">
            {selectedIds.length}{" "}
            {selectedIds.length === 1 ? "transcript" : "transcripts"} will move
            to Home
          </p>
          <p className="text-body-sm text-text-danger">
            {deleteCount} {deleteCount === 1 ? "transcript" : "transcripts"}{" "}
            will be permanently deleted
          </p>
        </div>

        {error ? (
          <p className="text-body-sm text-text-danger" role="alert">
            {error}
          </p>
        ) : null}
        <div className="gap-xs flex justify-end">
          <TSButton variant="secondary" disabled={deleting} onClick={cancel}>
            Cancel
          </TSButton>
          <TSButton
            variant="danger"
            disabled={deleting}
            onClick={() => onConfirm(selectedIds)}
          >
            {deleting ? "Deleting…" : "Delete Study"}
          </TSButton>
        </div>
      </div>
    </div>
  );
}
