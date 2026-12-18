"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { TSButton } from "@/components/app/ts-button";
import type { ExportDownloadFormat } from "@/lib/transcript/export";
import {
  evaluateOutboundGuard,
  unresolvedCriticalRuleCount,
} from "@/lib/transcript/export-guards";
import type { StaticCheckResult } from "@/lib/transcript/static-checks";
import { scopedSetupPath } from "@/lib/transcript/workspace-navigation";

export type ExportDestinationId = "clipboard";

export type ExportSendResult = { ok: true } | { ok: false; error: string };

export type ExportSendOptions = {
  proceedAnyway?: boolean;
};

type ExportChoice = ExportDownloadFormat | "clipboard";

const EXPORT_CHOICES: Array<{ id: ExportChoice; label: string }> = [
  { id: "xml", label: "XML" },
  { id: "docx", label: "Word document (.docx)" },
  { id: "txt", label: "Plain text (.txt)" },
  { id: "srt", label: "SubRip captions (.srt)" },
  { id: "csv", label: "Spreadsheet (.csv)" },
  { id: "clipboard", label: "Copy XML to clipboard" },
];

export type ExportSendHandler = (
  destination: ExportDestinationId,
  options?: ExportSendOptions,
) => Promise<ExportSendResult>;

export function ExportModal({
  open,
  onCancel,
  onSend,
  onDownload,
  ruleChecks = [],
  visibleHardPii = 0,
  studyId,
}: {
  open: boolean;
  onCancel: () => void;
  onSend: ExportSendHandler;
  onDownload: (
    format: ExportDownloadFormat,
    options?: ExportSendOptions,
  ) => Promise<void>;
  ruleChecks?: StaticCheckResult[];
  visibleHardPii?: number;
  studyId?: string;
}) {
  if (!open) return null;

  return (
    <ExportModalContent
      onCancel={onCancel}
      onSend={onSend}
      onDownload={onDownload}
      ruleChecks={ruleChecks}
      visibleHardPii={visibleHardPii}
      studyId={studyId}
    />
  );
}

function ExportModalContent({
  onCancel,
  onSend,
  onDownload,
  ruleChecks,
  visibleHardPii,
  studyId,
}: {
  onCancel: () => void;
  onSend: ExportSendHandler;
  onDownload: (
    format: ExportDownloadFormat,
    options?: ExportSendOptions,
  ) => Promise<void>;
  ruleChecks: StaticCheckResult[];
  visibleHardPii: number;
  studyId?: string;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const errorId = useId();
  const proceedId = useId();
  const backRef = useRef<HTMLButtonElement>(null);
  const actionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [choice, setChoice] = useState<ExportChoice>("xml");
  const [completed, setCompleted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proceedAnyway, setProceedAnyway] = useState(false);

  const unresolvedCriticalRules = unresolvedCriticalRuleCount(ruleChecks);
  const guard = evaluateOutboundGuard({
    action: choice,
    visibleHardPii,
    ruleChecks,
    proceedAnyway,
  });
  const showExportWarning = visibleHardPii > 0 || unresolvedCriticalRules > 0;

  useEffect(() => {
    backRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) onCancel();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onCancel, pending]);

  useEffect(
    () => () => {
      if (actionTimerRef.current) clearTimeout(actionTimerRef.current);
    },
    [],
  );

  const finishAndClose = () => {
    setCompleted(true);
    setError(null);
    if (actionTimerRef.current) clearTimeout(actionTimerRef.current);
    actionTimerRef.current = setTimeout(() => {
      actionTimerRef.current = null;
      setCompleted(false);
      onCancel();
    }, 1200);
  };

  const handleConfirm = async () => {
    if (pending || completed) return;

    if (choice !== "clipboard") {
      if (guard.blocked) {
        setError(guard.reason);
        return;
      }
      setPending(true);
      setError(null);
      try {
        await onDownload(choice, { proceedAnyway });
        finishAndClose();
      } catch {
        setError(
          "The export could not be audited and downloaded. Please try again.",
        );
      } finally {
        setPending(false);
      }
      return;
    }

    if (guard.blocked) {
      setError(guard.reason);
      return;
    }

    setPending(true);
    setError(null);
    try {
      const result = await onSend("clipboard", { proceedAnyway });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      finishAndClose();
    } catch {
      setError(
        "Could not copy to clipboard. Check browser permissions and try again.",
      );
    } finally {
      setPending(false);
    }
  };

  const primaryLabel = (() => {
    if (completed) {
      return choice === "clipboard" ? "Copied" : "Downloaded";
    }
    if (pending) return choice === "clipboard" ? "Copying…" : "Preparing…";
    if (choice !== "clipboard") {
      return `Download ${EXPORT_CHOICES.find((item) => item.id === choice)?.label ?? choice}`;
    }
    return "Copy to clipboard";
  })();

  return (
    <div className="p-md fixed inset-0 z-50 flex items-center justify-center">
      <button
        type="button"
        className="absolute inset-0 bg-black/20"
        aria-label="Close dialog"
        onClick={() => {
          if (!pending) onCancel();
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={error ? `${descriptionId} ${errorId}` : descriptionId}
        className="border-stroke-light bg-background-white gap-md rounded-base shadow-base p-md relative z-10 flex w-full max-w-[461px] flex-col items-stretch border"
      >
        <div className="gap-xs flex w-full flex-col items-start">
          <h2
            id={titleId}
            className="text-subheading text-text-primary tracking-(--tracking-body-sm) leading-(--leading-subheading) w-full font-normal"
          >
            Export options
          </h2>
          <p
            id={descriptionId}
            className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) w-full font-normal"
          >
            Every format uses the same privacy and Study Rule checks.
          </p>
        </div>

        <label className="gap-xxs flex w-full flex-col">
          <span className="text-caption text-text-secondary">Format</span>
          <select
            value={choice}
            disabled={completed || pending}
            onChange={(event) => {
              setChoice(event.target.value as ExportChoice);
              setError(null);
              setProceedAnyway(false);
            }}
            className="border-stroke-light bg-background-white text-body-sm text-text-primary rounded-base p-xs w-full border outline-none"
          >
            {EXPORT_CHOICES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        {showExportWarning ? (
          <div className="gap-xs flex w-full flex-col items-start">
            {visibleHardPii > 0 ? (
              <a
                href="#privacy-protection"
                onClick={onCancel}
                className="text-body-sm text-text-danger tracking-(--tracking-body-sm) leading-(--leading-body-sm) w-full font-normal underline"
              >
                {visibleHardPii === 1
                  ? "1 hard identifier is visible. Protect it before exporting."
                  : `${visibleHardPii} hard identifiers are visible. Protect them before exporting.`}
              </a>
            ) : null}
            {unresolvedCriticalRules > 0 ? (
              <Link
                href={scopedSetupPath("rules", studyId)}
                className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) w-full font-normal underline"
              >
                {unresolvedCriticalRules === 1
                  ? "1 critical rule still needs attention."
                  : `${unresolvedCriticalRules} critical rules still need attention.`}
              </Link>
            ) : null}
            {unresolvedCriticalRules > 0 ? (
              <label
                htmlFor={proceedId}
                className="gap-xs text-body-sm text-text-primary tracking-(--tracking-body-sm) leading-(--leading-body-sm) flex w-full items-start font-normal"
              >
                <input
                  id={proceedId}
                  type="checkbox"
                  checked={proceedAnyway}
                  disabled={completed || pending}
                  onChange={(event) => {
                    setProceedAnyway(event.target.checked);
                    setError(null);
                  }}
                  className="border-stroke-base mt-0.5 size-4 shrink-0 rounded-sm"
                />
                <span>
                  I understand the unresolved rule warnings and want to export
                  anyway
                </span>
              </label>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p
            id={errorId}
            role="alert"
            aria-live="assertive"
            className="text-body-sm text-text-danger tracking-(--tracking-body-sm) leading-(--leading-body-sm) w-full font-normal"
          >
            {error}
          </p>
        ) : null}

        <div className="flex w-full items-center justify-end gap-[9px]">
          <TSButton
            ref={backRef}
            variant="secondary"
            onClick={onCancel}
            disabled={completed || pending}
          >
            Back to review
          </TSButton>
          <TSButton
            variant="dark"
            onClick={() => {
              void handleConfirm();
            }}
            disabled={completed || pending || guard.blocked}
          >
            {primaryLabel}
          </TSButton>
        </div>
      </div>
    </div>
  );
}
