"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { TSButton } from "@/components/app/ts-button";
import {
  PII_CATEGORIES,
  piiCategoryForKind,
  type PiiCategoryDefinition,
} from "@/lib/transcript/pii-categories";
import type { PiiCategoryId, PiiKind } from "@/lib/transcript/types";
import { cn } from "@/lib/utils";

export type PrivacyProtectionSpan = {
  turnId: string;
  segmentId: string;
  kind: PiiKind;
  original: string;
  redacted: boolean;
};

export function PrivacyProtection({
  spans,
  categoryProtection,
  onNavigateSpan,
  onSetCategoryProtection,
  onRedactAll,
  readOnly = false,
}: {
  spans: PrivacyProtectionSpan[];
  categoryProtection: Record<PiiCategoryId, boolean>;
  onNavigateSpan: (span: PrivacyProtectionSpan) => void;
  onSetCategoryProtection: (
    categoryId: PiiCategoryId,
    protectedValue: boolean,
  ) => void;
  onRedactAll: () => void;
  readOnly?: boolean;
}) {
  const categorizedSpans = spans.filter((span) =>
    piiCategoryForKind(span.kind),
  );
  const visibleCount = categorizedSpans.filter((span) => !span.redacted).length;
  const ready = visibleCount === 0;
  const [showUndetected, setShowUndetected] = useState(false);
  const categories = PII_CATEGORIES.map((category) => {
    const categorySpans = categorizedSpans.filter(
      (span) => piiCategoryForKind(span.kind) === category.id,
    );
    return { category, categorySpans, count: categorySpans.length };
  });
  const detected = categories.filter((item) => item.count > 0);
  const undetected = categories.filter((item) => item.count === 0);

  return (
    <section
      id="privacy-protection"
      className="border-stroke-light rounded-base bg-background-white border"
      aria-label="Privacy protection"
    >
      <div className="border-stroke-light gap-xs p-md flex items-start justify-between border-b">
        <div className="gap-xxs flex min-w-0 flex-col">
          <p className="text-body-sm text-text-primary font-medium">
            Personally Identifiable Information
          </p>
          {ready ? null : (
            <p className="text-caption text-text-danger">
              {`${visibleCount} hard identifier${visibleCount === 1 ? "" : "s"} visible. Turn protection back on before exporting or sharing this transcript.`}
            </p>
          )}
        </div>
        <TSButton
          variant="secondary"
          size="sm"
          className="shrink-0"
          disabled={ready || readOnly}
          onClick={onRedactAll}
        >
          Redact all
        </TSButton>
      </div>

      <div className="gap-xs p-md flex flex-col">
        {detected.map((item) => (
          <CategoryCard
            key={item.category.id}
            item={item}
            protectedValue={categoryProtection[item.category.id]}
            onNavigateSpan={onNavigateSpan}
            onSetCategoryProtection={onSetCategoryProtection}
            readOnly={readOnly}
          />
        ))}
        {undetected.length > 0 ? (
          <button
            type="button"
            className="text-caption text-text-brand gap-xxs inline-flex items-center self-start"
            aria-expanded={showUndetected}
            onClick={() => setShowUndetected((open) => !open)}
          >
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform",
                showUndetected && "rotate-180",
              )}
              aria-hidden
            />
            {showUndetected
              ? "Hide PII not detected"
              : "Show all PII not detected"}
          </button>
        ) : null}
        {showUndetected
          ? undetected.map((item) => (
              <CategoryCard
                key={item.category.id}
                item={item}
                protectedValue={categoryProtection[item.category.id]}
                onNavigateSpan={onNavigateSpan}
                onSetCategoryProtection={onSetCategoryProtection}
                readOnly={readOnly}
              />
            ))
          : null}
      </div>
    </section>
  );
}

function CategoryCard({
  item,
  protectedValue,
  onNavigateSpan,
  onSetCategoryProtection,
  readOnly,
}: {
  item: {
    category: PiiCategoryDefinition;
    categorySpans: PrivacyProtectionSpan[];
    count: number;
  };
  protectedValue: boolean;
  onNavigateSpan: (span: PrivacyProtectionSpan) => void;
  onSetCategoryProtection: (
    categoryId: PiiCategoryId,
    protectedValue: boolean,
  ) => void;
  readOnly: boolean;
}) {
  const { category, categorySpans, count } = item;
  const disabled = count === 0;

  return (
    <div className="border-stroke-light gap-xs rounded-base p-xs flex items-center border">
      <button
        type="button"
        className="gap-xxs flex min-w-0 flex-1 flex-col text-left disabled:cursor-default"
        disabled={disabled}
        onClick={() => onNavigateSpan(categorySpans[0])}
      >
        <span
          className={cn(
            "text-body-sm font-medium",
            disabled ? "text-text-tertiary" : "text-text-primary",
          )}
        >
          {category.label}
        </span>
        <span className="text-caption text-text-secondary">
          {count} detected
        </span>
      </button>
      <button
        type="button"
        role="switch"
        aria-checked={protectedValue}
        aria-label={`Protect ${category.label}`}
        disabled={disabled || readOnly}
        onClick={() => onSetCategoryProtection(category.id, !protectedValue)}
        className={cn(
          "relative h-5 w-9 shrink-0 rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-40",
          protectedValue
            ? "border-stroke-brand bg-background-brand"
            : "border-stroke-light bg-background-light",
        )}
      >
        <span
          className={cn(
            "bg-background-white absolute top-0.5 size-4 rounded-full transition-all",
            protectedValue ? "right-0.5" : "left-0.5",
          )}
        />
      </button>
    </div>
  );
}
