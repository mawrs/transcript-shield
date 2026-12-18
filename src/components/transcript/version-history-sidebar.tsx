"use client";

import { Plus } from "lucide-react";
import { TSButton } from "@/components/app/ts-button";
import type { StudySetupSnapshot } from "@/lib/transcript/project-models";
import { transcriptLocationLabel } from "@/lib/transcript/project-models";
import { cn } from "@/lib/utils";

export type VersionHistoryEntry = {
  id: string;
  createdAt: string;
  label?: string;
  isCurrent?: boolean;
  studySnapshot?: StudySetupSnapshot;
};

export function formatVersionStamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  const month = date.toLocaleString("en-US", { month: "long" });
  const day = date.getDate();
  const time = date
    .toLocaleString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .replace(" ", "");
  return `${month} ${day}, ${time}`;
}

function VersionRow({
  entry,
  selected,
  onSelect,
}: {
  entry: VersionHistoryEntry;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "rounded-base px-s py-xs flex w-full items-center text-left transition-colors",
        selected
          ? "border-stroke-light bg-background-light border"
          : "border border-transparent",
      )}
    >
      <div className="gap-1px flex min-w-0 flex-1 flex-col">
        <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) truncate font-normal">
          {formatVersionStamp(entry.createdAt)}
        </p>
        {entry.label ? (
          <p className="text-caption text-text-primary tracking-(--tracking-caption) leading-(--leading-caption) font-medium">
            {entry.label}
          </p>
        ) : null}
        {entry.isCurrent ? (
          <p className="text-caption text-text-tertiary tracking-(--tracking-caption) leading-(--leading-caption) truncate font-normal">
            Current version
          </p>
        ) : null}
        {entry.studySnapshot ? (
          <p className="text-caption text-text-tertiary tracking-(--tracking-caption) leading-(--leading-caption) truncate font-normal">
            {entry.studySnapshot.version === 3
              ? `${transcriptLocationLabel(entry.studySnapshot.location)} setup`
              : "Legacy Study setup"}{" "}
            · {entry.studySnapshot.sources.length} sources ·{" "}
            {entry.studySnapshot.appliedRuleVersions.length} rules · dictionary
            v{entry.studySnapshot.dictionary.version}
          </p>
        ) : (
          <p className="text-caption text-text-tertiary tracking-(--tracking-caption) leading-(--leading-caption) truncate font-normal">
            Legacy setup snapshot
          </p>
        )}
      </div>
    </button>
  );
}

export function VersionHistorySidebar({
  versions,
  selectedId,
  onSelect,
  onCreate,
  createDisabled = false,
  error,
  className,
}: {
  versions: VersionHistoryEntry[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCreate?: () => void;
  createDisabled?: boolean;
  error?: string | null;
  className?: string;
}) {
  return (
    <aside
      className={cn(
        "border-stroke-light bg-background-white px-s py-md flex h-full min-h-0 w-[260px] shrink-0 flex-col overflow-y-auto border-l",
        className,
      )}
      aria-label="Version history"
    >
      <div className="gap-xs flex w-full flex-col">
        <div className="flex w-full items-center justify-between">
          <p className="text-body-sm text-text-tertiary tracking-(--tracking-body-sm) leading-(--leading-body-sm) min-w-0 flex-1 font-mono font-medium uppercase">
            Version history
          </p>
          <TSButton
            variant="secondary"
            size="sm"
            iconOnly
            className="text-text-brand p-xxs size-auto shrink-0 [&_svg]:size-3.5"
            aria-label="Save a new version"
            disabled={createDisabled || !onCreate}
            onClick={onCreate}
          >
            <Plus strokeWidth={1.75} />
          </TSButton>
        </div>

        {error ? (
          <p className="text-body-sm text-text-danger tracking-(--tracking-body-sm) leading-(--leading-body-sm) px-s font-normal">
            {error}
          </p>
        ) : null}

        <div className="gap-xs flex w-full flex-col">
          {versions.length === 0 ? (
            <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) px-s py-xs font-normal">
              No saved versions yet.
            </p>
          ) : (
            versions.map((entry) => (
              <VersionRow
                key={entry.id}
                entry={entry}
                selected={selectedId === entry.id}
                onSelect={() => onSelect(entry.id)}
              />
            ))
          )}
        </div>
      </div>
    </aside>
  );
}
