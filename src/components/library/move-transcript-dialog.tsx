"use client";

import { Folder, House } from "lucide-react";
import { useId, useState } from "react";
import { TSButton } from "@/components/app/ts-button";
import {
  UNSORTED_PROJECT_ID,
  type ShieldProject,
} from "@/lib/transcript/project-models";
import { cn } from "@/lib/utils";

export function MoveTranscriptDialog({
  open,
  transcriptTitle,
  currentProjectId,
  currentLocation,
  studies,
  moving = false,
  error,
  onCancel,
  onMove,
}: {
  open: boolean;
  transcriptTitle: string;
  currentProjectId: string;
  currentLocation: string;
  studies: ShieldProject[];
  moving?: boolean;
  error?: string | null;
  onCancel: () => void;
  onMove: (projectId: string) => void;
}) {
  const headingId = useId();
  const [destinationId, setDestinationId] = useState("");

  if (!open) return null;

  const destinations = [
    ...(currentProjectId === UNSORTED_PROJECT_ID
      ? []
      : [{ id: UNSORTED_PROJECT_ID, title: "Home" }]),
    ...studies
      .filter(
        (study) =>
          study.id !== UNSORTED_PROJECT_ID && study.id !== currentProjectId,
      )
      .map(({ id, title }) => ({ id, title })),
  ];

  return (
    <div className="p-md fixed inset-0 z-50 flex items-center justify-center">
      <button
        type="button"
        className="absolute inset-0 bg-black/30"
        aria-label="Close move dialog"
        onClick={onCancel}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="border-stroke-light bg-background-white shadow-base gap-md rounded-base p-md relative z-10 flex max-h-[80vh] w-full max-w-lg flex-col border"
      >
        <div className="gap-xxs flex flex-col">
          <h2 id={headingId} className="text-subheading text-text-primary">
            Move “{transcriptTitle}”
          </h2>
          <p className="text-body-sm text-text-secondary">
            Current location:{" "}
            <strong className="text-text-primary font-medium">
              {currentLocation}
            </strong>
          </p>
          <p className="text-caption text-text-tertiary">
            Cleaned text and history stay with the transcript. The destination
            setup replaces its current Rules, Sources, and Dictionary.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label="Move destination"
          className="gap-xs flex min-h-0 flex-col overflow-y-auto"
        >
          {destinations.map((destination) => {
            const selected = destinationId === destination.id;
            const Icon =
              destination.id === UNSORTED_PROJECT_ID ? House : Folder;
            return (
              <button
                key={destination.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={cn(
                  "border-stroke-light gap-s rounded-base p-s flex items-center border text-left",
                  selected
                    ? "border-stroke-brand bg-background-brand-soft"
                    : "hover:border-stroke-dark",
                )}
                onClick={() => setDestinationId(destination.id)}
              >
                <Icon className="text-text-brand size-4 shrink-0" aria-hidden />
                <span className="text-body-sm text-text-primary">
                  {destination.title}
                </span>
              </button>
            );
          })}
          {destinations.length === 0 ? (
            <p className="text-body-sm text-text-secondary">
              Create another Study before moving this transcript.
            </p>
          ) : null}
        </div>

        {error ? (
          <p className="text-body-sm text-text-danger" role="alert">
            {error}
          </p>
        ) : null}
        <div className="gap-xs flex justify-end">
          <TSButton variant="secondary" disabled={moving} onClick={onCancel}>
            Cancel
          </TSButton>
          <TSButton
            disabled={moving || !destinationId}
            onClick={() => onMove(destinationId)}
          >
            {moving ? "Moving…" : "Move"}
          </TSButton>
        </div>
      </div>
    </div>
  );
}
