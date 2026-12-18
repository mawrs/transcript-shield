"use client";

import { CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { TSButton } from "@/components/app/ts-button";
import { cn } from "@/lib/utils";

export type DictionaryReviewItem = {
  turnId: string;
  segmentId: string;
  heard: string;
  term: string;
  applied: boolean;
};

type DictionaryReviewGroup = {
  heard: string;
  term: string;
  items: DictionaryReviewItem[];
};

function reviewGroups(items: DictionaryReviewItem[]): DictionaryReviewGroup[] {
  const groups = new Map<string, DictionaryReviewGroup>();
  for (const item of items) {
    const key = `${item.heard}\0${item.term}`;
    const group = groups.get(key) ?? {
      heard: item.heard,
      term: item.term,
      items: [],
    };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (left, right) =>
      Number(right.items.some((item) => !item.applied)) -
      Number(left.items.some((item) => !item.applied)),
  );
}

export function DictionaryReview({
  items,
  dictionaryHref,
  onNavigate,
  onSetApplied,
  onApplyAll,
  onUndoAll,
  readOnly = false,
}: {
  items: DictionaryReviewItem[];
  dictionaryHref: string;
  onNavigate: (item: DictionaryReviewItem) => void;
  onSetApplied: (segmentIds: string[], applied: boolean) => void;
  onApplyAll: () => void;
  onUndoAll: () => void;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const groups = reviewGroups(items);
  const waiting = items.filter((item) => !item.applied).length;
  const ready = items.length > 0 && waiting === 0;

  return (
    <section
      id="dictionary-review"
      className="border-stroke-light rounded-base bg-background-white border"
      aria-label="Dictionary corrections"
    >
      <div className="border-stroke-light gap-xs p-md flex items-start justify-between border-b">
        <p className="text-body-sm text-text-primary font-medium">
          Dictionary corrections
        </p>
        <TSButton
          variant="secondary"
          size="sm"
          className="shrink-0"
          onClick={() => router.push(dictionaryHref)}
        >
          Manage dictionary
        </TSButton>
      </div>

      <div className="gap-xs p-md flex flex-col">
        {items.length === 0 ? (
          <p className="text-caption text-text-secondary">
            No corrections in this transcript
          </p>
        ) : (
          <div className="flex items-center justify-between">
            {ready ? (
              <span className="text-caption text-text-success-strong gap-xxs inline-flex items-center">
                <CheckCircle2 className="size-4" aria-hidden />
                All corrections applied
              </span>
            ) : (
              <p className="text-caption text-text-warning">
                {`${waiting} correction${waiting === 1 ? "" : "s"} waiting`}
              </p>
            )}
            <TSButton
              variant="secondary"
              size="sm"
              className="shrink-0"
              disabled={readOnly}
              onClick={ready ? onUndoAll : onApplyAll}
            >
              {ready ? "Undo all" : "Apply all"}
            </TSButton>
          </div>
        )}
        {groups.map((group) => {
          const appliedCount = group.items.filter(
            (item) => item.applied,
          ).length;
          const applied = appliedCount === group.items.length;
          const target =
            group.items.find((item) => !item.applied) ?? group.items[0];
          const checked = applied ? true : appliedCount === 0 ? false : "mixed";

          return (
            <div
              key={JSON.stringify([group.heard, group.term])}
              className="border-stroke-light gap-xs rounded-base p-xs flex items-center border"
            >
              <button
                type="button"
                className="gap-xxs flex min-w-0 flex-1 flex-col text-left"
                onClick={() => onNavigate(target)}
              >
                <span className="text-body-sm text-text-primary font-medium">
                  {group.heard}
                  <span className="text-text-tertiary font-normal"> → </span>
                  {group.term}
                </span>
                <span className="text-caption text-text-secondary">
                  {appliedCount === group.items.length
                    ? `${group.items.length} applied`
                    : `${group.items.length} detected`}
                </span>
              </button>
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                aria-label={`Apply ${group.term}`}
                disabled={readOnly}
                onClick={() =>
                  onSetApplied(
                    group.items.map((item) => item.segmentId),
                    !applied,
                  )
                }
                className={cn(
                  "relative h-5 w-9 shrink-0 rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                  applied
                    ? "border-stroke-brand bg-background-brand"
                    : "border-stroke-light bg-background-light",
                )}
              >
                <span
                  className={cn(
                    "bg-background-white absolute top-0.5 size-4 rounded-full transition-all",
                    applied ? "right-0.5" : "left-0.5",
                  )}
                />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
