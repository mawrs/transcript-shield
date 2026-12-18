"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { TSButton } from "@/components/app/ts-button";
import type { ManualCleanupTag } from "@/lib/transcript/manual-cleanup";
import { cn } from "@/lib/utils";

const CATEGORY_OPTIONS: { value: ManualCleanupTag; label: string }[] = [
  { value: "replace", label: "Replace text" },
  { value: "remove", label: "Remove text" },
  { value: "sensitive", label: "Sensitive non-PII" },
  { value: "pii", label: "Personal information" },
  { value: "term", label: "Transcription correction" },
];

function defaultPlaceholderForTag(tag: ManualCleanupTag) {
  if (tag === "sensitive") return "[sensitive]";
  if (tag === "pii") return "[personal info]";
  return "";
}

export function HighlightCleanupPopover({
  title,
  category,
  description,
  matchedText,
  initialPlaceholder = "",
  applied = false,
  allowCategorySelect = false,
  initialTag = "sensitive",
  onReveal,
  onApply,
}: {
  title: string;
  category: string;
  description: string;
  matchedText: string;
  initialPlaceholder?: string;
  applied?: boolean;
  allowCategorySelect?: boolean;
  initialTag?: ManualCleanupTag;
  onReveal: () => void;
  onApply: (
    tag: ManualCleanupTag,
    placeholder: string,
    scope: "here" | "everywhere",
  ) => void;
}) {
  const [tag, setTag] = useState<ManualCleanupTag>(initialTag);
  const [placeholder, setPlaceholder] = useState(initialPlaceholder);
  const requiresPlaceholder = tag === "term" || tag === "replace";
  const canApply =
    tag === "remove" || !requiresPlaceholder || placeholder.trim().length > 0;
  const badgeLabel = allowCategorySelect
    ? (CATEGORY_OPTIONS.find((option) => option.value === tag)?.label ??
      category)
    : category;

  return (
    <div className="border-stroke-light bg-background-white gap-s rounded-base shadow-base p-s flex w-full flex-col border">
      <div className="flex w-full items-center justify-between gap-2">
        <p className="text-body-sm text-text-tertiary tracking-(--tracking-body-sm) leading-(--leading-body-sm) min-w-0 flex-1 font-mono font-medium uppercase">
          {title}
        </p>
        <span className="border-stroke-light bg-background-light text-text-primary px-xxs inline-flex shrink-0 items-center justify-center rounded-sm border py-px text-xs font-medium leading-4">
          {badgeLabel}
        </span>
      </div>

      <p className="text-caption text-text-secondary tracking-(--tracking-caption) leading-(--leading-caption) font-normal">
        {description}
      </p>

      {allowCategorySelect ? (
        <label className="text-caption text-text-secondary flex flex-col gap-1 font-normal">
          Category
          <span className="relative w-full">
            <select
              value={tag}
              onChange={(event) => {
                const nextTag = event.target.value as ManualCleanupTag;
                setTag(nextTag);
                setPlaceholder(defaultPlaceholderForTag(nextTag));
              }}
              className="border-stroke-light bg-background-white text-body-sm text-text-primary tracking-(--tracking-body-sm) leading-(--leading-body-sm) rounded-base py-xs w-full appearance-none border pl-2.5 pr-9 font-normal outline-none"
            >
              {CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden
              className="text-text-primary pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2"
              strokeWidth={1.5}
            />
          </span>
        </label>
      ) : null}

      <div className="gap-s flex w-full flex-col">
        <div className="text-caption text-text-secondary flex flex-col gap-1 font-normal">
          <span>Matched Text</span>
          <div className="border-stroke-light bg-background-extra-light text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) rounded-base py-xs w-full border px-2.5 font-normal">
            {matchedText}
          </div>
        </div>

        {tag === "remove" ? (
          <p className="text-caption text-text-secondary tracking-(--tracking-caption) leading-(--leading-caption)">
            The matched text will be removed without a replacement.
          </p>
        ) : (
          <label className="text-caption text-text-secondary flex flex-col gap-1 font-normal">
            Placeholder
            <input
              value={placeholder}
              onChange={(event) => setPlaceholder(event.target.value)}
              placeholder={
                tag === "filler" || tag === "meaning"
                  ? "Leave blank to remove"
                  : "Enter replacement"
              }
              className="border-stroke-light bg-background-white text-body-sm text-text-primary placeholder:text-text-tertiary tracking-(--tracking-body-sm) leading-(--leading-body-sm) rounded-base py-xs w-full border px-2.5 font-normal outline-none"
            />
          </label>
        )}
      </div>

      <div className="gap-xxs flex w-full flex-col">
        <TSButton
          variant="secondary"
          size="base"
          className="w-full"
          onClick={onReveal}
          disabled={!applied && !allowCategorySelect}
        >
          {allowCategorySelect && !applied ? "Cancel" : "Reveal in text"}
        </TSButton>
        <div className="gap-xxs flex w-full items-stretch">
          <TSButton
            variant="dark"
            size="base"
            className={cn("min-w-0 flex-1")}
            disabled={!canApply}
            onClick={() => onApply(tag, placeholder, "here")}
          >
            Apply here
          </TSButton>
          <TSButton
            variant="dark"
            size="base"
            className={cn("min-w-0 flex-1")}
            disabled={!canApply}
            onClick={() => onApply(tag, placeholder, "everywhere")}
          >
            Apply everywhere
          </TSButton>
        </div>
      </div>
    </div>
  );
}
