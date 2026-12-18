"use client";

import { EllipsisVertical, Folder, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export function StudyCard({
  id,
  title,
  transcriptCount,
  onRename,
  onDelete,
}: {
  id: string;
  title: string;
  transcriptCount: number;
  onRename: () => void;
  onDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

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
    <article className="border-stroke-light bg-background-white hover:border-stroke-dark group relative flex min-w-0 items-center gap-3 rounded-md border px-3 py-3 transition-colors">
      <Link
        href={`/studies/${encodeURIComponent(id)}`}
        className="flex min-w-0 flex-1 items-center gap-3"
      >
        <span className="bg-background-light text-text-brand inline-flex size-9 shrink-0 items-center justify-center rounded-md">
          <Folder className="size-4" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="text-body-sm text-text-primary block truncate font-normal">
            {title}
          </span>
          <span className="text-caption text-text-tertiary mt-0.5 block">
            {transcriptCount}{" "}
            {transcriptCount === 1 ? "transcript" : "transcripts"}
          </span>
        </span>
      </Link>

      <div ref={menuRef} className="relative shrink-0">
        <button
          type="button"
          className={cn(
            "text-text-secondary hover:bg-background-light inline-flex size-9 items-center justify-center rounded-md opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100",
            menuOpen && "bg-background-light opacity-100",
          )}
          aria-label={`Actions for ${title}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <EllipsisVertical className="size-4" aria-hidden />
        </button>
        {menuOpen ? (
          <div
            role="menu"
            className="border-stroke-light bg-background-white shadow-base absolute right-0 top-10 z-30 min-w-36 rounded-md border p-1"
          >
            <button
              type="button"
              role="menuitem"
              className="text-body-sm text-text-primary hover:bg-background-light flex w-full items-center gap-2 rounded-sm px-3 py-2 text-left"
              onClick={() => {
                setMenuOpen(false);
                onRename();
              }}
            >
              <Pencil className="size-4" aria-hidden />
              Rename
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
              Delete Study
            </button>
          </div>
        ) : null}
      </div>
    </article>
  );
}
