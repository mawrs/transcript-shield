"use client";

import { Download, FileCheck2 } from "lucide-react";
import { useState } from "react";
import { TSButton } from "@/components/app/ts-button";
import type {
  AuditEvent,
  StudySetupSnapshot,
} from "@/lib/transcript/project-models";
import { transcriptLocationLabel } from "@/lib/transcript/project-models";
import { cn } from "@/lib/utils";

const ACTION_LABELS: Record<AuditEvent["action"], string> = {
  "project.created": "Project created",
  "project.updated": "Project updated",
  "study.deleted": "Study deleted",
  "transcript.imported": "Transcript imported",
  "transcript.updated": "Transcript updated",
  "transcript.moved": "Transcript moved",
  "transcript.finalized": "Transcript finalized",
  "segment.toggled": "Cleanup changed",
  "speaker.updated": "Speaker updated",
  "dictionary.added": "Dictionary term added",
  "dictionary.updated": "Dictionary term updated",
  "dictionary.removed": "Dictionary term removed",
  "dictionary.toggled": "Dictionary term toggled",
  "source.added": "Source added",
  "source.updated": "Source updated",
  "source.removed": "Source removed",
  "source.toggled": "Source toggled",
  "definition.created": "Rule created",
  "definition.updated": "Rule updated",
  "definition.deleted": "Rule deleted",
  "static.suggested": "Check suggested",
  "export.downloaded": "Export downloaded",
  "export.copied": "Export copied",
  "audit.receipt.downloaded": "Audit receipt downloaded",
  "setup.migrated": "Setup changed",
  "version.created": "Version created",
};

function formatAuditStamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function metadataString(event: AuditEvent, key: string): string | null {
  const value = event.metadata?.[key];
  return typeof value === "string" ? value : null;
}

function eventStudySnapshot(event: AuditEvent): StudySetupSnapshot | null {
  const value = event.metadata?.provenance;
  if (!value || typeof value !== "object" || !("version" in value)) return null;
  return value as StudySetupSnapshot;
}

function moveDetail(event: AuditEvent): string | null {
  const source = metadataString(event, "sourceLabel");
  const destination = metadataString(event, "destinationLabel");
  if (source && destination) return `Moved from ${source} to ${destination}`;
  const move = event.metadata?.move;
  if (!move || typeof move !== "object") return null;
  const value = move as {
    source?: Parameters<typeof transcriptLocationLabel>[0];
    destination?: Parameters<typeof transcriptLocationLabel>[0];
  };
  if (!value.source || !value.destination) return null;
  return `Moved from ${transcriptLocationLabel(value.source)} to ${transcriptLocationLabel(value.destination)}`;
}

function AuditEventRow({ event }: { event: AuditEvent }) {
  const format = metadataString(event, "format");
  const fingerprint = metadataString(event, "payloadSha256");
  const actor = event.actor.name ?? event.actor.type;
  const studySnapshot = eventStudySnapshot(event);
  const movement = moveDetail(event);

  return (
    <li className="border-stroke-light gap-xs rounded-base p-s flex flex-col border">
      <div className="gap-xxs flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-body-sm text-text-primary leading-(--leading-body-sm) font-medium">
            {ACTION_LABELS[event.action] ?? event.action}
          </p>
          <p className="text-caption text-text-tertiary leading-(--leading-caption) truncate">
            {formatAuditStamp(event.createdAt)} · {actor}
          </p>
        </div>
        {format ? (
          <span className="bg-background-light text-text-secondary rounded-sm px-1.5 py-0.5 font-mono text-[10px] uppercase">
            {format}
          </span>
        ) : null}
      </div>
      {fingerprint ? (
        <div className="gap-1px flex flex-col">
          <span className="text-caption text-text-tertiary leading-(--leading-caption)">
            SHA-256 fingerprint
          </span>
          <code className="bg-background-light text-text-secondary p-xxs break-all rounded-sm font-mono text-[10px] leading-4">
            {fingerprint}
          </code>
        </div>
      ) : null}
      {movement ? (
        <p className="text-caption text-text-secondary">{movement}</p>
      ) : null}
      {studySnapshot ? (
        <p className="text-caption text-text-tertiary leading-(--leading-caption)">
          {studySnapshot.version === 3
            ? `${transcriptLocationLabel(studySnapshot.location)} setup`
            : "Legacy Study setup"}{" "}
          · {studySnapshot.sources.length} sources ·{" "}
          {studySnapshot.appliedRuleVersions.length} rules · dictionary v
          {studySnapshot.dictionary.version}
        </p>
      ) : null}
    </li>
  );
}

export function AuditTrailSidebar({
  events,
  loading = false,
  error,
  onDownloadReceipt,
  className,
}: {
  events: AuditEvent[];
  loading?: boolean;
  error?: string | null;
  onDownloadReceipt: () => Promise<void>;
  className?: string;
}) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const newestFirst = [...events].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      await onDownloadReceipt();
    } catch (downloadFailure) {
      console.error("Could not download audit receipt", downloadFailure);
      setDownloadError(
        "The audit receipt could not be created. Please try again.",
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <aside
      className={cn(
        "border-stroke-light bg-background-white px-s py-md gap-md flex h-full min-h-0 w-[360px] shrink-0 flex-col border-l",
        className,
      )}
      aria-label="Audit trail"
    >
      <div className="gap-xs flex flex-col">
        <div className="gap-xs flex items-start justify-between">
          <div className="gap-1px flex min-w-0 flex-col">
            <p className="text-body-sm text-text-tertiary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-mono font-medium uppercase">
              Audit trail
            </p>
            <p className="text-caption text-text-secondary leading-(--leading-caption)">
              A timestamped record of this transcript’s activity and export
              fingerprints.
            </p>
          </div>
          <FileCheck2
            className="text-text-brand mt-0.5 size-5 shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </div>
        <TSButton
          variant="secondary"
          size="base"
          className="w-full"
          disabled={loading || downloading}
          onClick={() => void handleDownload()}
        >
          <Download className="size-3.5" strokeWidth={1.75} />
          {downloading ? "Preparing receipt…" : "Download audit receipt"}
        </TSButton>
      </div>

      {error || downloadError ? (
        <p role="alert" className="text-body-sm text-text-danger">
          {error ?? downloadError}
        </p>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <p className="text-body-sm text-text-secondary">Loading events…</p>
        ) : newestFirst.length === 0 ? (
          <p className="text-body-sm text-text-secondary">
            No activity has been recorded for this transcript yet.
          </p>
        ) : (
          <ol className="gap-xs flex flex-col">
            {newestFirst.map((event) => (
              <AuditEventRow key={event.id} event={event} />
            ))}
          </ol>
        )}
      </div>
    </aside>
  );
}
