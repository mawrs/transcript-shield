"use client";

import { SidebarSectionTitle } from "@/components/transcript/transcript-sidebar";
import { cn } from "@/lib/utils";

function Bone({ className }: { className?: string }) {
  return (
    <div
      className={cn("bg-background-soft animate-pulse rounded-md", className)}
    />
  );
}

function SidebarCardSkeleton() {
  return (
    <div className="border-stroke-medium bg-background-white flex items-center justify-between rounded-md border p-4">
      <div className="flex flex-1 items-center gap-2">
        <Bone className="size-8 shrink-0" />
        <div className="flex flex-1 flex-col gap-2">
          <Bone className="h-4 w-24" />
          <Bone className="h-3 w-16" />
        </div>
      </div>
      <Bone className="h-3 w-8" />
    </div>
  );
}

function ReviewCardSkeleton({ withAction = false }: { withAction?: boolean }) {
  return (
    <div className="border-stroke-medium bg-background-white flex items-center justify-between rounded-md border p-4">
      <div className="flex items-center gap-2">
        <Bone className="size-8 shrink-0" />
        <div className="flex flex-col gap-2">
          <Bone className="h-4 w-28" />
          <Bone className="h-3 w-32" />
        </div>
      </div>
      {withAction ? <Bone className="h-7 w-16 rounded-md" /> : null}
    </div>
  );
}

function DictionaryCardSkeleton() {
  return (
    <div className="border-stroke-medium bg-background-white flex items-center rounded-md border p-4">
      <div className="flex items-center gap-2">
        <Bone className="h-5 w-9 shrink-0 rounded-full" />
        <div className="flex flex-col gap-2">
          <Bone className="h-4 w-20" />
          <Bone className="h-3 w-24" />
        </div>
      </div>
    </div>
  );
}

export function TranscriptSidebarSkeleton({
  className,
  compact = false,
  open = false,
}: {
  className?: string;
  compact?: boolean;
  open?: boolean;
}) {
  return (
    <aside
      className={cn(
        "border-stroke-medium bg-background-white flex w-80 shrink-0 flex-col overflow-y-auto border-r p-6",
        compact &&
          "fixed inset-y-0 left-0 z-40 -translate-x-full shadow-lg transition-transform duration-200",
        compact && open && "translate-x-0",
        className,
      )}
      aria-label="Loading transcript tools"
      aria-busy="true"
    >
      <div className="flex flex-col gap-8">
        <section className="flex flex-col gap-4">
          <SidebarSectionTitle>Speakers</SidebarSectionTitle>
          <div className="flex flex-col gap-2">
            <SidebarCardSkeleton />
            <SidebarCardSkeleton />
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <SidebarSectionTitle>Ready to export</SidebarSectionTitle>
          <div className="flex flex-col gap-2">
            <ReviewCardSkeleton withAction />
            <ReviewCardSkeleton />
            <ReviewCardSkeleton />
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <SidebarSectionTitle>Workspace dictionary</SidebarSectionTitle>
            <p className="text-text-body-subtle text-xs font-medium leading-4">
              Terms here correct automatically in every interview this workspace
              runs.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <DictionaryCardSkeleton />
            <DictionaryCardSkeleton />
            <DictionaryCardSkeleton />
            <DictionaryCardSkeleton />
          </div>
        </section>
      </div>
    </aside>
  );
}
