"use client";

import { BookOpen, FileText, Plus, SpellCheck, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { TSButton } from "@/components/app/ts-button";
import { UNSORTED_PROJECT_ID } from "@/lib/transcript/project-models";
import { scopedSetupPath } from "@/lib/transcript/workspace-navigation";
import { cn } from "@/lib/utils";
import { RemoveTranscriptModal } from "./remove-transcript-modal";

export type DeviceTranscript = {
  id: string;
  fileName: string;
  wordsRedacted: number;
  readiness?: {
    visibleHardPii: number;
    remainingCleanup: number;
    unresolvedCriticalRules: number;
  };
};

function splitFileName(fileName: string) {
  const lastDot = fileName.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === fileName.length - 1) {
    return { base: fileName, ext: "" };
  }
  return {
    base: fileName.slice(0, lastDot),
    ext: fileName.slice(lastDot),
  };
}

function TranscriptItem({
  transcript,
  selected = false,
  onClick,
  onRemove,
}: {
  transcript: DeviceTranscript;
  selected?: boolean;
  onClick?: () => void;
  onRemove?: () => void;
}) {
  const { base, ext } = splitFileName(transcript.fileName);

  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={cn(
        "gap-xs rounded-base py-xs pl-s pr-xs group flex w-full items-center border text-left transition-colors",
        selected
          ? "border-stroke-light bg-background-light"
          : "bg-background-white hover:border-stroke-light border-transparent",
        onClick && "cursor-pointer",
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) flex w-full min-w-0 font-normal">
          <span className="truncate">{base}</span>
          {ext ? <span className="shrink-0">{ext}</span> : null}
        </p>
        {transcript.readiness ? (
          <p
            className={cn(
              "text-caption leading-(--leading-caption)",
              transcript.readiness.visibleHardPii > 0 ||
                transcript.readiness.unresolvedCriticalRules > 0
                ? "text-text-danger"
                : transcript.readiness.remainingCleanup > 0
                  ? "text-text-warning"
                  : "text-text-success-strong",
            )}
          >
            {transcript.readiness.visibleHardPii > 0
              ? `${transcript.readiness.visibleHardPii} privacy blocker${transcript.readiness.visibleHardPii === 1 ? "" : "s"}`
              : transcript.readiness.unresolvedCriticalRules > 0
                ? `${transcript.readiness.unresolvedCriticalRules} rule blocker${transcript.readiness.unresolvedCriticalRules === 1 ? "" : "s"}`
                : transcript.readiness.remainingCleanup > 0
                  ? `${transcript.readiness.remainingCleanup} cleanup suggestion${transcript.readiness.remainingCleanup === 1 ? "" : "s"}`
                  : "Ready"}
          </p>
        ) : null}
      </div>

      {onRemove ? (
        <button
          type="button"
          aria-label={`Remove ${transcript.fileName}`}
          className={cn(
            "text-primary-deep-violet hover:bg-background-danger hover:text-text-danger p-xxs inline-flex shrink-0 items-center rounded-full opacity-0 transition-colors focus-visible:opacity-100 group-hover:opacity-100",
            selected ? "bg-background-light" : "bg-background-white",
          )}
          onClick={(event) => {
            event.stopPropagation();
            onRemove();
          }}
        >
          <Trash2 className="size-4" strokeWidth={1.75} />
        </button>
      ) : null}
    </div>
  );
}

function SidebarNavLink({
  href,
  label,
  icon,
  active,
}: {
  href: string;
  label: string;
  icon: ReactNode;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "gap-xs p-xs text-body-sm text-text-primary tracking-(--tracking-body-sm) leading-(--leading-body-sm) flex h-9 w-full items-center rounded-sm font-normal transition-colors",
        active
          ? "bg-background-light"
          : "bg-background-white hover:bg-background-light",
      )}
    >
      <span className="inline-flex size-4 shrink-0 items-center justify-center">
        {icon}
      </span>
      <span>{label}</span>
    </Link>
  );
}

export function UploadPlaceholderSidebar({
  className,
  compact = false,
  open = false,
  transcripts = [],
  selectedFileName,
  onImportClick,
  onTranscriptClick,
  onTranscriptRemove,
  activeStudyId,
  showLibraryLinks = true,
}: {
  className?: string;
  compact?: boolean;
  open?: boolean;
  transcripts?: DeviceTranscript[];
  selectedFileName?: string | null;
  onImportClick?: () => void;
  onTranscriptClick?: (transcript: DeviceTranscript) => void;
  onTranscriptRemove?: (transcript: DeviceTranscript) => void;
  activeStudyId?: string;
  showLibraryLinks?: boolean;
}) {
  const pathname = usePathname();
  const hasTranscripts = transcripts.length > 0;
  const [pendingRemove, setPendingRemove] = useState<DeviceTranscript | null>(
    null,
  );
  const isHome = activeStudyId === UNSORTED_PROJECT_ID;

  return (
    <>
      <aside
        className={cn(
          "border-stroke-light bg-background-white px-s py-md flex h-full min-h-0 w-[260px] shrink-0 flex-col justify-between overflow-y-auto border-r",
          compact &&
            "fixed inset-y-0 left-0 z-40 -translate-x-full shadow-lg transition-transform duration-200",
          compact && open && "translate-x-0",
          className,
        )}
        aria-label="Study library"
      >
        <div className="gap-md flex w-full flex-col">
          <section className="gap-xs flex w-full flex-col">
            <div className="flex w-full items-center justify-between">
              <p className="text-body-sm text-text-tertiary tracking-(--tracking-body-sm) leading-(--leading-body-sm) min-w-0 flex-1 font-mono font-medium uppercase">
                On this device
              </p>
              <TSButton
                variant="secondary"
                iconOnly
                className="text-text-brand p-xxs size-auto shrink-0 [&_svg]:size-3.5"
                aria-label="Import transcripts"
                onClick={onImportClick}
              >
                <Plus strokeWidth={1.75} />
              </TSButton>
            </div>

            {hasTranscripts ? (
              <div className="gap-xxs flex w-full flex-col">
                {transcripts.map((transcript) => (
                  <TranscriptItem
                    key={transcript.id}
                    transcript={transcript}
                    selected={selectedFileName === transcript.fileName}
                    onClick={
                      onTranscriptClick
                        ? () => onTranscriptClick(transcript)
                        : undefined
                    }
                    onRemove={
                      onTranscriptRemove
                        ? () => setPendingRemove(transcript)
                        : undefined
                    }
                  />
                ))}
              </div>
            ) : (
              <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
                Transcripts you upload will appear here. They live in this
                browser, not on a server.
              </p>
            )}
          </section>
        </div>

        {showLibraryLinks ? (
          <nav
            className="border-stroke-light pt-s flex w-full flex-col gap-px border-t"
            aria-label="Library"
          >
            <SidebarNavLink
              href={scopedSetupPath(
                "rules",
                isHome ? undefined : activeStudyId,
              )}
              label={isHome ? "Global Rules" : "Study Rules"}
              active={
                pathname ===
                  scopedSetupPath(
                    "rules",
                    isHome ? undefined : activeStudyId,
                  ) ||
                (isHome && pathname === "/definitions")
              }
              icon={<BookOpen className="size-4" strokeWidth={1.75} />}
            />
            {!isHome ? (
              <SidebarNavLink
                href={scopedSetupPath("sources", activeStudyId)}
                label="Study Sources"
                active={pathname === scopedSetupPath("sources", activeStudyId)}
                icon={<FileText className="size-4" strokeWidth={1.75} />}
              />
            ) : null}
            <SidebarNavLink
              href={scopedSetupPath(
                "dictionary",
                isHome ? undefined : activeStudyId,
              )}
              label={isHome ? "Global Dictionary" : "Study Dictionary"}
              active={
                pathname ===
                scopedSetupPath(
                  "dictionary",
                  isHome ? undefined : activeStudyId,
                )
              }
              icon={<SpellCheck className="size-4" strokeWidth={1.75} />}
            />
          </nav>
        ) : null}
      </aside>

      <RemoveTranscriptModal
        open={pendingRemove !== null}
        fileName={pendingRemove?.fileName ?? ""}
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove) onTranscriptRemove?.(pendingRemove);
          setPendingRemove(null);
        }}
      />
    </>
  );
}
