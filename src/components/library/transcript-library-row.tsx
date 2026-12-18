"use client";

import {
  CheckCircle2,
  EllipsisVertical,
  FileText,
  FolderInput,
  ShieldAlert,
  Trash2,
  Video,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type TranscriptLibraryItem = {
  id: string;
  fileName: string;
  updatedAt?: string;
  source?: "device" | "zoom";
  readiness?: {
    visibleHardPii: number;
    remainingCleanup: number;
  };
};

function formatUpdatedAt(value?: string): string {
  if (!value) return "Recently updated";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently updated";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function TranscriptLibraryRow({
  transcript,
  onOpen,
  onMove,
  onDelete,
}: {
  transcript: TranscriptLibraryItem;
  onOpen: () => void;
  onMove: () => void;
  onDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const privacyReady = (transcript.readiness?.visibleHardPii ?? 0) === 0;

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <div className="border-stroke-light hover:bg-background-light group relative flex min-h-16 items-center gap-3 border-b px-3 py-2 transition-colors first:rounded-t-md last:rounded-b-md last:border-b-0">
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
        onClick={onOpen}
      >
        <span className="bg-background-light text-text-secondary inline-flex size-9 shrink-0 items-center justify-center rounded-md">
          {transcript.source === "zoom" ? (
            <Video className="size-4" aria-hidden />
          ) : (
            <FileText className="size-4" aria-hidden />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="text-body-sm text-text-primary block truncate font-normal">
            {transcript.fileName}
          </span>
          <span className="text-caption text-text-tertiary mt-0.5 flex flex-wrap items-center gap-2">
            <span>{transcript.source === "zoom" ? "Zoom" : "Device"}</span>
            <span aria-hidden>·</span>
            <span>{formatUpdatedAt(transcript.updatedAt)}</span>
          </span>
        </span>
        <span
          className={cn(
            "text-caption hidden shrink-0 items-center gap-1 sm:inline-flex",
            privacyReady ? "text-text-success-strong" : "text-text-danger",
          )}
        >
          {privacyReady ? (
            <CheckCircle2 className="size-3.5" aria-hidden />
          ) : (
            <ShieldAlert className="size-3.5" aria-hidden />
          )}
          {privacyReady
            ? "Privacy protected"
            : `${transcript.readiness?.visibleHardPii ?? 0} exposed`}
        </span>
      </button>

      <div ref={menuRef} className="relative shrink-0">
        <button
          type="button"
          className={cn(
            "text-text-secondary hover:bg-background-light inline-flex size-9 items-center justify-center rounded-md opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100",
            menuOpen && "bg-background-light opacity-100",
          )}
          aria-label={`Actions for ${transcript.fileName}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <EllipsisVertical className="size-4" aria-hidden />
        </button>
        {menuOpen ? (
          <div
            role="menu"
            className="border-stroke-light bg-background-white shadow-base absolute right-0 top-10 z-30 min-w-44 rounded-md border p-1"
          >
            <button
              type="button"
              role="menuitem"
              className="text-body-sm text-text-primary hover:bg-background-light flex w-full items-center gap-2 rounded-sm px-3 py-2 text-left"
              onClick={() => {
                setMenuOpen(false);
                onMove();
              }}
            >
              <FolderInput className="size-4" aria-hidden />
              Move transcript
            </button>
            <button
              type="button"
              role="menuitem"
              className="text-body-sm text-text-danger hover:bg-background-danger flex w-full items-center gap-2 rounded-sm px-3 py-2 text-left"
              onClick={() => {
                setMenuOpen(false);
                onDelete();
              }}
            >
              <Trash2 className="size-4" aria-hidden />
              Delete transcript
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
