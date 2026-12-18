"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  MinusCircle,
  XCircle,
} from "lucide-react";
import { TSButton } from "@/components/app/ts-button";
import { verificationModeLabel } from "@/lib/transcript/project-models";
import { ruleSetupPath } from "@/lib/transcript/rule-navigation";
import { scopedSetupPath } from "@/lib/transcript/workspace-navigation";
import type {
  StaticCheckResult,
  StaticCheckSpanRef,
  StaticCheckStatus,
} from "@/lib/transcript/static-checks";
import { cn } from "@/lib/utils";

const STATUS_DETAILS: Record<
  StaticCheckStatus,
  {
    label: string;
    detail?: string;
    icon: typeof CheckCircle2;
    className: string;
  }
> = {
  passed: {
    label: "Pass",
    icon: CheckCircle2,
    className:
      "border-stroke-success-subtle bg-background-success-soft text-text-success-strong",
  },
  failed: {
    label: "Fail",
    icon: XCircle,
    className:
      "border-stroke-danger-subtle bg-background-danger-soft text-text-danger",
  },
  needs_review: {
    label: "Review",
    icon: CircleAlert,
    className:
      "border-stroke-warning-subtle bg-background-warning-soft text-text-warning",
  },
  requires_media: {
    label: "Review",
    detail: "media needed",
    icon: CircleAlert,
    className:
      "border-stroke-warning-subtle bg-background-warning-soft text-text-warning",
  },
  not_applicable: {
    label: "Not applicable",
    icon: MinusCircle,
    className: "border-stroke-medium bg-background-light text-text-body-subtle",
  },
};

function StatusBadge({ status }: { status: StaticCheckStatus }) {
  const details = STATUS_DETAILS[status];
  const Icon = details.icon;

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-xs font-medium leading-4",
        details.className,
      )}
    >
      <Icon className="size-3.5" strokeWidth={2} aria-hidden />
      {details.label}
      {details.detail ? (
        <span className="font-normal">· {details.detail}</span>
      ) : null}
    </span>
  );
}

function SeverityBadge({
  severity,
}: {
  severity: StaticCheckResult["severity"];
}) {
  const critical = severity === "critical";

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-2 py-1 text-xs font-medium leading-4",
        critical
          ? "border-stroke-danger-subtle bg-background-danger-soft text-text-danger"
          : "border-stroke-medium bg-background-white text-text-body-subtle",
      )}
    >
      {critical ? "Critical" : "Advisory"}
    </span>
  );
}

function AffectedSpanNavigation({
  check,
  selectedIndex,
  onSelect,
}: {
  check: StaticCheckResult;
  selectedIndex: number;
  onSelect: (index: number, span: StaticCheckSpanRef) => void;
}) {
  if (check.spans.length === 0) return null;

  const index = Math.min(selectedIndex, check.spans.length - 1);
  const span = check.spans[index];
  const select = (nextIndex: number) => {
    const normalized = (nextIndex + check.spans.length) % check.spans.length;
    onSelect(normalized, check.spans[normalized]);
  };

  return (
    <div className="border-stroke-light bg-background-extra-light mt-3 flex items-center gap-2 rounded-md border p-2">
      <button
        type="button"
        onClick={() => select(index - 1)}
        disabled={check.spans.length === 1}
        className="border-stroke-medium bg-background-white text-text-body hover:bg-background-light inline-flex size-7 shrink-0 items-center justify-center rounded-md border transition-colors disabled:cursor-not-allowed disabled:opacity-40"
        aria-label={`Previous affected span for ${check.title}`}
      >
        <ChevronLeft className="size-4" aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => select(index)}
        className="text-text-body hover:text-text-heading min-w-0 flex-1 text-left"
        aria-label={`Go to affected span ${index + 1} of ${check.spans.length} for ${check.title}: ${span.original}`}
      >
        <span className="block text-xs font-medium leading-4">
          Affected text {index + 1} of {check.spans.length}
        </span>
        <span className="text-text-body-subtle block truncate text-xs leading-4">
          &ldquo;{span.original.trim()}&rdquo;
        </span>
      </button>
      <button
        type="button"
        onClick={() => select(index + 1)}
        disabled={check.spans.length === 1}
        className="border-stroke-medium bg-background-white text-text-body hover:bg-background-light inline-flex size-7 shrink-0 items-center justify-center rounded-md border transition-colors disabled:cursor-not-allowed disabled:opacity-40"
        aria-label={`Next affected span for ${check.title}`}
      >
        <ChevronRight className="size-4" aria-hidden />
      </button>
    </div>
  );
}

export function RulesChecklist({
  checks,
  onNavigateSpan,
  studyId,
}: {
  checks: StaticCheckResult[];
  onNavigateSpan: (span: StaticCheckSpanRef) => void;
  studyId?: string;
}) {
  const router = useRouter();
  const [selectedIndexes, setSelectedIndexes] = useState<
    Record<string, number>
  >({});
  const [announcement, setAnnouncement] = useState("");
  const headingId = useId();
  const passed = checks.filter((check) => check.status === "passed").length;
  const failed = checks.filter((check) => check.status === "failed").length;
  const review = checks.filter(
    (check) =>
      check.status === "needs_review" || check.status === "requires_media",
  ).length;
  const notApplicable = checks.filter(
    (check) => check.status === "not_applicable",
  ).length;

  return (
    <section
      id="study-rules"
      className="border-stroke-light bg-background-white rounded-base border"
      aria-labelledby={headingId}
    >
      <div className="border-stroke-light gap-xs p-md flex items-start justify-between border-b">
        <h2
          id={headingId}
          className="text-body-sm text-text-primary font-medium"
        >
          Rules checklist
        </h2>
        <TSButton
          variant="secondary"
          size="sm"
          className="shrink-0"
          onClick={() => router.push(scopedSetupPath("rules", studyId))}
        >
          View study rules
        </TSButton>
      </div>

      {checks.length === 0 ? (
        <p className="text-caption text-text-secondary p-md">
          No rules are applied to this transcript.
        </p>
      ) : (
        <>
          <p className="text-caption text-text-secondary px-md pt-md">
            {checks.length} {checks.length === 1 ? "rule" : "rules"} · {passed}{" "}
            pass · {failed} fail · {review} review
            {notApplicable > 0 ? ` · ${notApplicable} not applicable` : ""}
          </p>
          <ul className="divide-stroke-light divide-y">
            {checks.map((check) => {
              const checkKey = `${check.definitionId}:${check.definitionVersion}`;
              return (
                <li key={checkKey} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h3 className="text-text-heading min-w-0 flex-1 text-sm font-medium leading-5">
                      {check.title}
                    </h3>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <SeverityBadge severity={check.severity} />
                      <StatusBadge status={check.status} />
                    </div>
                  </div>
                  <p className="text-text-body mt-2 text-sm leading-5">
                    {check.summary}
                  </p>
                  <p className="text-text-body-subtle mt-1 text-xs leading-4">
                    {verificationModeLabel(check.verificationMode)}
                    {" · "}
                    {check.applicability}
                  </p>
                  <AffectedSpanNavigation
                    check={check}
                    selectedIndex={selectedIndexes[checkKey] ?? 0}
                    onSelect={(index, span) => {
                      setSelectedIndexes((current) => ({
                        ...current,
                        [checkKey]: index,
                      }));
                      setAnnouncement(
                        `${check.title}: affected text ${index + 1} of ${check.spans.length}`,
                      );
                      onNavigateSpan(span);
                    }}
                  />
                  {check.status === "failed" ||
                  check.status === "needs_review" ||
                  check.status === "requires_media" ? (
                    <div className="mt-2 flex justify-end">
                      <TSButton
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          router.push(
                            scopedSetupPath(
                              ruleSetupPath(check.kind) === "/dictionary"
                                ? "dictionary"
                                : "rules",
                              studyId,
                            ),
                          )
                        }
                      >
                        {ruleSetupPath(check.kind) === "/dictionary"
                          ? "Open Dictionary"
                          : "Open Rules"}
                      </TSButton>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}
