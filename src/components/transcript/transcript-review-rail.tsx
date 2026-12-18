"use client";

import { BookOpen, ShieldCheck, SpellCheck, X } from "lucide-react";
import type { ReactNode } from "react";
import { TSButton } from "@/components/app/ts-button";
import { cn } from "@/lib/utils";

export type TranscriptReviewTab = "privacy" | "dictionary" | "rules";

type ReviewTab = {
  id: TranscriptReviewTab;
  label: string;
  icon: typeof ShieldCheck;
  count?: number;
};

export function TranscriptReviewRail({
  open,
  drawer,
  activeTab,
  onTabChange,
  onClose,
  privacyCount,
  dictionaryCount,
  ruleReviewCount,
  setupUpdateAvailable,
  setupUpdateBusy,
  setupUpdateLabel,
  onApplySetupUpdate,
  privacy,
  dictionary,
  rules,
}: {
  open: boolean;
  drawer: boolean;
  activeTab: TranscriptReviewTab;
  onTabChange: (tab: TranscriptReviewTab) => void;
  onClose: () => void;
  privacyCount: number;
  dictionaryCount: number;
  ruleReviewCount: number;
  setupUpdateAvailable: boolean;
  setupUpdateBusy: boolean;
  setupUpdateLabel: string;
  onApplySetupUpdate?: (() => void) | null;
  privacy: ReactNode;
  dictionary: ReactNode;
  rules: ReactNode;
}) {
  const tabs: ReviewTab[] = [
    {
      id: "privacy",
      label: "Privacy",
      icon: ShieldCheck,
      count: privacyCount,
    },
    {
      id: "dictionary",
      label: "Dictionary",
      icon: SpellCheck,
      count: dictionaryCount,
    },
    {
      id: "rules",
      label: "Rules",
      icon: BookOpen,
      count: ruleReviewCount,
    },
  ];

  return (
    <>
      {open && drawer ? (
        <button
          type="button"
          className="pd-review-backdrop"
          aria-label="Close transcript review"
          onClick={onClose}
        />
      ) : null}
      <aside
        className={cn(
          "pd-review-rail border-stroke-light bg-background-white gap-md rounded-base p-md w-120 flex min-h-0 shrink-0 flex-col overflow-y-auto border",
          open && "pd-review-rail--open",
        )}
        aria-label="Transcript review"
        aria-hidden={drawer && !open}
        inert={drawer && !open}
      >
        <div className="border-stroke-light pb-s flex items-center justify-between border-b">
          <h2 className="text-body-lg text-text-primary leading-(--leading-body-lg) tracking-(--tracking-body-lg) font-normal">
            Review
          </h2>
          <button
            type="button"
            className="pd-review-close text-text-secondary hover:bg-background-light inline-flex size-8 shrink-0 items-center justify-center rounded-md"
            aria-label="Close transcript review"
            onClick={onClose}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <div
          className="border-stroke-light bg-background-extra-light gap-xxs rounded-base p-xxs grid border"
          style={{
            gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))`,
          }}
          role="tablist"
          aria-label="Review categories"
        >
          {tabs.map(({ id, label, icon: Icon, count }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => onTabChange(id)}
              className={cn(
                "gap-xxs text-caption px-xs py-xxs flex min-w-0 items-center justify-center rounded-sm",
                activeTab === id
                  ? "border-stroke-light bg-background-white text-text-primary border"
                  : "text-text-secondary hover:text-text-primary",
              )}
            >
              <Icon className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{label}</span>
              {count ? (
                <span className="text-text-warning shrink-0">{count}</span>
              ) : null}
            </button>
          ))}
        </div>

        {setupUpdateAvailable && onApplySetupUpdate ? (
          <div
            className="border-stroke-light bg-background-extra-light gap-xs rounded-base p-s flex items-center justify-between border"
            role="status"
          >
            <div className="gap-xxs flex min-w-0 flex-col">
              <p className="text-body-sm text-text-primary font-medium">
                {setupUpdateLabel}
              </p>
              <p className="text-caption text-text-secondary">
                Rules, Sources, or Dictionary changed.
              </p>
            </div>
            <TSButton
              variant="secondary"
              size="sm"
              className="shrink-0"
              disabled={setupUpdateBusy}
              onClick={onApplySetupUpdate}
            >
              {setupUpdateBusy ? "Applying…" : "Apply updates"}
            </TSButton>
          </div>
        ) : null}

        <div hidden={activeTab !== "privacy"}>{privacy}</div>
        <div hidden={activeTab !== "dictionary"}>{dictionary}</div>
        <div hidden={activeTab !== "rules"}>{rules}</div>
      </aside>
    </>
  );
}
