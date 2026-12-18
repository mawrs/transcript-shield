"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import {
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { UNSORTED_PROJECT_ID } from "@/lib/transcript/project-models";
import { cn } from "@/lib/utils";

export type LocationBreadcrumbReadiness = {
  visibleHardPii: number;
  remainingCleanup: number;
  unresolvedCriticalRules: number;
};

export type LocationBreadcrumbItem = {
  id: string;
  label: string;
  readiness?: LocationBreadcrumbReadiness;
};

function readinessHint(readiness?: LocationBreadcrumbReadiness) {
  if (!readiness) return null;
  if (readiness.visibleHardPii > 0) {
    return {
      text: `${readiness.visibleHardPii} privacy`,
      className: "text-text-danger",
    };
  }
  if (readiness.unresolvedCriticalRules > 0) {
    return {
      text: `${readiness.unresolvedCriticalRules} rules`,
      className: "text-text-danger",
    };
  }
  if (readiness.remainingCleanup > 0) {
    return {
      text: `${readiness.remainingCleanup} cleanup`,
      className: "text-text-warning",
    };
  }
  return { text: "Ready", className: "text-text-success-strong" };
}

function SearchCombobox({
  ariaLabel,
  value,
  items,
  selectedId,
  open,
  onOpenChange,
  searchPlaceholder,
  emptyLabel,
  onSelect,
}: {
  ariaLabel: string;
  value: string;
  items: LocationBreadcrumbItem[];
  selectedId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  searchPlaceholder: string;
  emptyLabel: string;
  onSelect: (id: string) => void;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((item) => item.label.toLowerCase().includes(needle));
  }, [items, query]);

  const highlightedIndex =
    filtered.length === 0 ? 0 : Math.min(highlight, filtered.length - 1);
  const closeMenu = useEffectEvent(() => onOpenChange(false));

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      setMenuStyle({
        position: "fixed",
        top: rect.bottom + 4,
        left: rect.left,
        width: Math.max(rect.width, 280),
        zIndex: 60,
      });
    };

    updatePosition();

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu();
    };

    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listId : undefined}
        onClick={() => {
          if (open) {
            onOpenChange(false);
            return;
          }
          setQuery("");
          setHighlight(0);
          onOpenChange(true);
        }}
        className="border-stroke-light bg-background-light gap-xxs rounded-base px-xs py-xxs hover:border-stroke-dark flex min-w-0 max-w-52 items-center border"
      >
        <span className="text-text-primary text-caption leading-(--leading-body) truncate">
          {value || "Select"}
        </span>
        <ChevronDown
          className="text-text-tertiary size-3 shrink-0"
          strokeWidth={1.75}
          aria-hidden
        />
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              style={menuStyle}
              className="border-stroke-light bg-background-white shadow-base gap-xxs rounded-base p-xxs flex flex-col border"
            >
              <input
                autoFocus
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setHighlight(0);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    onOpenChange(false);
                    return;
                  }
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setHighlight((current) =>
                      filtered.length === 0
                        ? 0
                        : Math.min(current + 1, filtered.length - 1),
                    );
                    return;
                  }
                  if (event.key === "ArrowUp") {
                    event.preventDefault();
                    setHighlight((current) => Math.max(current - 1, 0));
                    return;
                  }
                  if (event.key === "Enter") {
                    event.preventDefault();
                    const item = filtered[highlightedIndex];
                    if (!item) return;
                    onSelect(item.id);
                    onOpenChange(false);
                  }
                }}
                placeholder={searchPlaceholder}
                className="border-stroke-light bg-background-white text-body-sm text-text-primary placeholder:text-text-tertiary p-xs focus-visible:border-stroke-dark w-full rounded-sm border outline-none"
              />
              <ul
                id={listId}
                role="listbox"
                aria-label={ariaLabel}
                className="max-h-60 overflow-y-auto"
              >
                {filtered.length === 0 ? (
                  <li className="text-caption text-text-secondary p-xs">
                    {emptyLabel}
                  </li>
                ) : (
                  filtered.map((item, index) => {
                    const hint = readinessHint(item.readiness);
                    return (
                      <li
                        key={item.id}
                        role="option"
                        aria-selected={item.id === selectedId}
                      >
                        <button
                          type="button"
                          className={cn(
                            "gap-xs p-xs flex w-full items-center rounded-sm text-left",
                            index === highlightedIndex || item.id === selectedId
                              ? "bg-background-light"
                              : "hover:bg-background-light",
                          )}
                          onMouseEnter={() => setHighlight(index)}
                          onClick={() => {
                            onSelect(item.id);
                            onOpenChange(false);
                          }}
                        >
                          <span className="text-body-sm text-text-primary min-w-0 flex-1 truncate">
                            {item.label}
                          </span>
                          {hint ? (
                            <span
                              className={cn(
                                "text-caption leading-(--leading-caption) shrink-0",
                                hint.className,
                              )}
                            >
                              {hint.text}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export function TranscriptLocationBreadcrumb({
  folders,
  folderId,
  folderLabel,
  onFolderSelect,
  transcripts,
  transcriptId,
  transcriptLabel,
  onTranscriptSelect,
}: {
  folders: LocationBreadcrumbItem[];
  folderId: string;
  folderLabel: string;
  onFolderSelect: (id: string) => void;
  transcripts: LocationBreadcrumbItem[];
  transcriptId?: string;
  transcriptLabel: string;
  onTranscriptSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState<"folder" | "transcript" | null>(null);
  const folderItems = useMemo(() => {
    const home = folders.filter((folder) => folder.id === UNSORTED_PROJECT_ID);
    const studies = folders
      .filter((folder) => folder.id !== UNSORTED_PROJECT_ID)
      .slice()
      .sort((a, b) => a.label.localeCompare(b.label));
    return [...home, ...studies];
  }, [folders]);

  return (
    <div className="gap-xxs hidden min-w-0 items-center sm:flex">
      <SearchCombobox
        ariaLabel="Folder"
        value={folderLabel}
        items={folderItems}
        selectedId={folderId}
        open={open === "folder"}
        onOpenChange={(next) => setOpen(next ? "folder" : null)}
        searchPlaceholder="Search folders"
        emptyLabel="No matching folders"
        onSelect={onFolderSelect}
      />
      <ChevronRight
        className="text-text-tertiary size-3 shrink-0"
        strokeWidth={1.75}
        aria-hidden
      />
      <SearchCombobox
        ariaLabel="Transcript"
        value={transcriptLabel}
        items={transcripts}
        selectedId={transcriptId}
        open={open === "transcript"}
        onOpenChange={(next) => setOpen(next ? "transcript" : null)}
        searchPlaceholder="Search transcripts"
        emptyLabel="No matching transcripts"
        onSelect={onTranscriptSelect}
      />
    </div>
  );
}
