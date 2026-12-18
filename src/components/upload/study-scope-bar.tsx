"use client";

import { ArrowLeft, BookOpen, FileText, SpellCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { TSButton } from "@/components/app/ts-button";
import {
  resolveTranscriptReturnPath,
  scopedSetupPath,
} from "@/lib/transcript/workspace-navigation";
import { cn } from "@/lib/utils";

export function StudyScopeBar({
  studyTitle,
  transcriptId,
  studyId,
}: {
  studyTitle: string;
  transcriptId?: string;
  studyId?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = resolveTranscriptReturnPath(
    searchParams.get("returnTo") ??
      (transcriptId
        ? `/transcripts/${encodeURIComponent(transcriptId)}`
        : null),
  );
  const links = [
    {
      href: scopedSetupPath("sources", studyId),
      label: "Sources",
      icon: FileText,
    },
    {
      href: scopedSetupPath("dictionary", studyId),
      label: "Dictionary",
      icon: SpellCheck,
    },
    {
      href: scopedSetupPath("rules", studyId),
      label: "Rules",
      icon: BookOpen,
    },
  ];

  return (
    <div className="border-stroke-light bg-background-white px-md py-xs gap-s flex shrink-0 flex-wrap items-center border-b">
      <span className="text-caption text-text-secondary mr-auto">
        Active Study:{" "}
        <strong className="text-text-primary font-medium">{studyTitle}</strong>
      </span>
      <nav className="gap-xxs flex items-center" aria-label="Study setup">
        {links.map(({ href, label, icon: Icon }) => (
          <Link
            key={label}
            href={href}
            className={cn(
              "gap-xxs text-caption text-text-primary hover:bg-background-light px-xs py-xxs inline-flex items-center rounded-sm",
            )}
          >
            <Icon className="size-3.5" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
      {transcriptId || searchParams.get("returnTo") ? (
        <TSButton
          variant="secondary"
          size="sm"
          onClick={() => router.push(returnTo)}
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Return to transcript
        </TSButton>
      ) : null}
    </div>
  );
}
