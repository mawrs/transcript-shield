"use client";

import { useState } from "react";
import { TSButton } from "@/components/app/ts-button";
import type { ManualCleanupTag } from "@/lib/transcript/manual-cleanup";

const TAGS: { value: ManualCleanupTag; label: string }[] = [
  { value: "replace", label: "Replace text" },
  { value: "remove", label: "Remove text" },
  { value: "sensitive", label: "Sensitive non-PII" },
  { value: "pii", label: "Personal information" },
  { value: "term", label: "Transcription correction" },
];

function defaultReplacement(tag: ManualCleanupTag) {
  if (tag === "sensitive") return "[sensitive]";
  if (tag === "pii") return "[personal info]";
  return "";
}

export function ManualCleanupPopover({
  original,
  turnCount = 1,
  initialTag = "sensitive",
  initialReplacement,
  title = "Create cleanup",
  onApply,
}: {
  original: string;
  turnCount?: number;
  initialTag?: ManualCleanupTag;
  initialReplacement?: string;
  title?: string;
  onApply: (tag: ManualCleanupTag, replacement: string) => void;
}) {
  const [tag, setTag] = useState<ManualCleanupTag>(initialTag);
  const [replacement, setReplacement] = useState(
    initialReplacement ?? defaultReplacement(initialTag),
  );
  const requiresReplacement = tag === "term" || tag === "replace";
  const canApply = !requiresReplacement || replacement.trim().length > 0;

  return (
    <div className="border-stroke-light bg-background-white gap-s rounded-base shadow-base p-s flex w-full flex-col border">
      <div className="flex flex-col gap-1">
        <p className="text-body-sm text-text-tertiary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-mono font-medium uppercase">
          {title}
        </p>
        <p className="text-caption text-text-secondary tracking-(--tracking-caption) leading-(--leading-caption) line-clamp-3 italic">
          &ldquo;{original}&rdquo;
        </p>
        {turnCount > 1 ? (
          <p className="text-caption text-text-brand tracking-(--tracking-caption) leading-(--leading-caption) font-medium">
            {turnCount} speaker turns selected
          </p>
        ) : null}
      </div>

      <label className="text-caption text-text-secondary flex flex-col gap-1 font-medium">
        Cleanup tag
        <select
          value={tag}
          onChange={(event) => {
            const nextTag = event.target.value as ManualCleanupTag;
            setTag(nextTag);
            setReplacement(defaultReplacement(nextTag));
          }}
          className="border-stroke-medium bg-background-white text-text-heading focus:border-stroke-brand focus:ring-primary-100 w-full rounded-md border px-3 py-2 text-sm outline-none focus:ring-2"
        >
          {TAGS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      {tag === "remove" ? (
        <p className="text-caption text-text-secondary tracking-(--tracking-caption) leading-(--leading-caption)">
          The selected text will be removed without a replacement.
        </p>
      ) : (
        <label className="text-caption text-text-secondary flex flex-col gap-1 font-medium">
          Replacement text
          <input
            value={replacement}
            onChange={(event) => setReplacement(event.target.value)}
            placeholder="Enter replacement"
            className="border-stroke-medium bg-background-white text-text-heading focus:border-stroke-brand focus:ring-primary-100 w-full rounded-md border px-3 py-2 text-sm outline-none focus:ring-2"
          />
        </label>
      )}

      <TSButton
        variant="dark"
        size="base"
        className="w-full"
        disabled={!canApply}
        onClick={() => onApply(tag, replacement)}
      >
        Apply cleanup
      </TSButton>
    </div>
  );
}

export function ManualCleanupReviewPopover({
  label,
  original,
  replacement,
  onUndo,
}: {
  label: string;
  original: string;
  replacement?: string;
  onUndo: () => void;
}) {
  return (
    <div className="border-stroke-light bg-background-white gap-s rounded-base shadow-base p-s flex w-full flex-col border">
      <div className="flex flex-col gap-1">
        <p className="text-body-sm text-text-tertiary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-mono font-medium uppercase">
          {label}
        </p>
        <p className="text-caption text-text-secondary tracking-(--tracking-caption) leading-(--leading-caption)">
          {replacement ? (
            <>
              &ldquo;{original}&rdquo; → &ldquo;{replacement}&rdquo;
            </>
          ) : (
            <>Removed &ldquo;{original}&rdquo;</>
          )}
        </p>
      </div>
      <p className="text-caption text-text-secondary tracking-(--tracking-caption) leading-(--leading-caption)">
        Undo restores the text and cleanup state from before this action.
      </p>
      <TSButton
        variant="dangerSoft"
        size="base"
        className="w-full"
        onClick={onUndo}
      >
        Undo cleanup
      </TSButton>
    </div>
  );
}
