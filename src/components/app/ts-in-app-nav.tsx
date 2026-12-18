"use client";

import {
  ArrowLeft,
  ChevronDown,
  Download,
  FileCheck2,
  FolderInput,
  History,
  Menu,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { TSButton } from "@/components/app/ts-button";
import {
  TranscriptLocationBreadcrumb,
  type LocationBreadcrumbItem,
} from "@/components/app/transcript-location-breadcrumb";

function OverflowMenuItem({
  icon,
  children,
  disabled = false,
  onClick,
}: {
  icon: ReactNode;
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      className="text-body-sm text-text-primary hover:bg-background-light disabled:text-text-tertiary gap-xs p-xs flex h-9 w-full items-center rounded-sm text-left font-normal disabled:hover:bg-transparent"
      onClick={onClick}
    >
      {icon}
      <span className="whitespace-nowrap">{children}</span>
    </button>
  );
}

function TranscriptOverflowMenu({
  onVersionHistory,
  onAuditTrail,
  onMoveTranscript,
}: {
  onVersionHistory?: () => void;
  onAuditTrail?: () => void;
  onMoveTranscript?: () => void;
}) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  const hasItems = Boolean(
    onVersionHistory || onAuditTrail || onMoveTranscript,
  );

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      setMenuStyle({
        position: "fixed",
        top: rect.bottom + 4,
        left: Math.max(0, rect.right - 220),
        width: 220,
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
      close();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };

    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [close, open]);

  if (!hasItems) return null;

  return (
    <div className="relative inline-flex">
      <TSButton
        ref={triggerRef}
        variant="secondary"
        size="sm"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        More
        <ChevronDown className="size-3.5" strokeWidth={1.75} aria-hidden />
      </TSButton>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label="More transcript actions"
              style={menuStyle}
              className="border-stroke-light bg-background-white shadow-base gap-xxs rounded-base p-xs flex flex-col border"
            >
              {onVersionHistory ? (
                <OverflowMenuItem
                  icon={
                    <History className="size-4 shrink-0" strokeWidth={1.75} />
                  }
                  onClick={() => {
                    close();
                    onVersionHistory();
                  }}
                >
                  Version History
                </OverflowMenuItem>
              ) : null}
              {onAuditTrail ? (
                <OverflowMenuItem
                  icon={
                    <FileCheck2
                      className="size-4 shrink-0"
                      strokeWidth={1.75}
                    />
                  }
                  onClick={() => {
                    close();
                    onAuditTrail();
                  }}
                >
                  Audit Trail
                </OverflowMenuItem>
              ) : null}
              {onMoveTranscript ? (
                <OverflowMenuItem
                  icon={
                    <FolderInput
                      className="size-4 shrink-0"
                      strokeWidth={1.75}
                    />
                  }
                  onClick={() => {
                    close();
                    onMoveTranscript();
                  }}
                >
                  Move transcript
                </OverflowMenuItem>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function TSInAppBrand() {
  return (
    <Link href="/home" className="flex shrink-0 items-center gap-[4.2px]">
      {/* eslint-disable-next-line @next/next/no-img-element -- static brand mark */}
      <img
        src="/logo%20icon%20only.svg"
        alt="Transcript Shield"
        className="size-6 shrink-0 xl:hidden"
        width={24}
        height={24}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- static brand wordmark */}
      <img
        src="/logo%20black.svg"
        alt="Transcript Shield"
        className="hidden h-[18px] w-auto shrink-0 xl:block"
        width={124}
        height={18}
      />
    </Link>
  );
}

export function TSInAppNav({
  variant = "upload",
  fileName,
  onExport,
  onMoveTranscript,
  showMenuButton = false,
  menuOpen = false,
  onMenuToggle,
  showConfigButton = false,
  configOpen = false,
  onConfigToggle,
  versionHistoryOpen = false,
  onVersionHistoryOpenChange,
  auditTrailOpen = false,
  onAuditTrailOpenChange,
  showRestoreVersion = false,
  onRestoreVersion,
  versionHistoryLabel,
  location,
}: {
  variant?: "upload" | "clean";
  fileName?: string | null;
  location?: {
    folders: LocationBreadcrumbItem[];
    folderId: string;
    folderLabel: string;
    onFolderSelect: (id: string) => void;
    transcripts: LocationBreadcrumbItem[];
    transcriptId?: string;
    transcriptLabel: string;
    onTranscriptSelect: (id: string) => void;
  };
  onExport?: () => void;
  onMoveTranscript?: () => void;
  showMenuButton?: boolean;
  menuOpen?: boolean;
  onMenuToggle?: () => void;
  showConfigButton?: boolean;
  configOpen?: boolean;
  onConfigToggle?: () => void;
  versionHistoryOpen?: boolean;
  onVersionHistoryOpenChange?: (open: boolean) => void;
  auditTrailOpen?: boolean;
  onAuditTrailOpenChange?: (open: boolean) => void;
  /** Figma Nav Bar `2767:20169` — shown while browsing version history. */
  showRestoreVersion?: boolean;
  onRestoreVersion?: () => void;
  versionHistoryLabel?: string;
}) {
  const showTranscriptActions = variant === "clean";
  const restoreVisible = showRestoreVersion;

  return (
    <header className="border-stroke-light bg-background-white h-[60px] w-full shrink-0 border-b">
      <div className="px-md py-s flex h-full items-center justify-between">
        <div className="gap-s flex min-w-0 items-center">
          {showMenuButton && !versionHistoryOpen && !auditTrailOpen ? (
            <button
              type="button"
              className="text-text-primary hover:bg-background-light inline-flex size-10 shrink-0 items-center justify-center rounded-md transition-colors xl:hidden"
              onClick={onMenuToggle}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close sidebar" : "Open sidebar"}
            >
              {menuOpen ? (
                <X className="size-5" strokeWidth={2} />
              ) : (
                <Menu className="size-5" strokeWidth={2} />
              )}
            </button>
          ) : null}

          {versionHistoryOpen || auditTrailOpen ? (
            <button
              type="button"
              className="text-text-primary gap-xxs hover:text-text-brand text-body-sm inline-flex items-center font-normal transition-colors"
              onClick={() => {
                onVersionHistoryOpenChange?.(false);
                onAuditTrailOpenChange?.(false);
              }}
              aria-label="Back to current transcript"
            >
              <ArrowLeft className="size-3.5" strokeWidth={1.75} />
              <span>
                {versionHistoryOpen ? versionHistoryLabel : "Audit trail"}
              </span>
            </button>
          ) : (
            <TSInAppBrand />
          )}

          {restoreVisible ? (
            <TSButton
              variant="brand"
              size="sm"
              onClick={() => onRestoreVersion?.()}
            >
              Restore this version
            </TSButton>
          ) : null}

          {!versionHistoryOpen && !auditTrailOpen && location ? (
            <TranscriptLocationBreadcrumb {...location} />
          ) : showTranscriptActions &&
            fileName &&
            !versionHistoryOpen &&
            !auditTrailOpen ? (
            <div className="border-stroke-light bg-background-light gap-xxs rounded-base px-xs py-xxs hidden max-w-[220px] items-center justify-center border sm:flex sm:max-w-xs">
              <p className="text-text-primary text-caption leading-(--leading-body) truncate text-center">
                {fileName}
              </p>
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {showTranscriptActions && !versionHistoryOpen && !auditTrailOpen ? (
            <div className="gap-xs flex items-center">
              <TranscriptOverflowMenu
                onVersionHistory={
                  onVersionHistoryOpenChange
                    ? () => onVersionHistoryOpenChange(true)
                    : undefined
                }
                onAuditTrail={
                  onAuditTrailOpenChange
                    ? () => onAuditTrailOpenChange(true)
                    : undefined
                }
                onMoveTranscript={onMoveTranscript}
              />

              {showConfigButton ? (
                <TSButton
                  variant="secondary"
                  size="base"
                  className="xl:hidden"
                  onClick={onConfigToggle}
                  aria-expanded={configOpen}
                  aria-label={configOpen ? "Close details" : "Open details"}
                >
                  Details
                </TSButton>
              ) : null}

              {onExport ? (
                <TSButton variant="brand" size="sm" onClick={onExport}>
                  <Download className="size-3.5" strokeWidth={1.75} />
                  Export
                </TSButton>
              ) : null}
            </div>
          ) : null}

        </div>
      </div>
    </header>
  );
}
