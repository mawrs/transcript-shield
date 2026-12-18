import { BookOpen, FileText, SpellCheck } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type SetupItem = {
  label: string;
  description: string;
  href: string;
  count: number;
  icon: typeof BookOpen;
};

export function SetupSummaryRail({
  title,
  studyId,
  ruleCount,
  sourceCount,
  dictionaryCount,
}: {
  title: string;
  studyId?: string;
  ruleCount: number;
  sourceCount?: number;
  dictionaryCount: number;
}) {
  const base = studyId ? `/studies/${encodeURIComponent(studyId)}` : "";
  const items: SetupItem[] = [
    {
      label: studyId ? "Study Rules" : "Global Rules",
      description: studyId
        ? "Checks used only by transcripts in this Study."
        : "Checks used by transcripts that remain on Home.",
      href: studyId ? `${base}/rules` : "/rules",
      count: ruleCount,
      icon: BookOpen,
    },
    ...(studyId
      ? [
          {
            label: "Study Sources",
            description: "Briefs, guides, and context for this Study.",
            href: `${base}/sources`,
            count: sourceCount ?? 0,
            icon: FileText,
          },
        ]
      : []),
    {
      label: studyId ? "Study Dictionary" : "Global Dictionary",
      description: studyId
        ? "Approved spellings used only in this Study."
        : "Approved spellings used by transcripts on Home.",
      href: studyId ? `${base}/dictionary` : "/dictionary",
      count: dictionaryCount,
      icon: SpellCheck,
    },
  ];

  return (
    <aside
      className={cn(
        "bg-background-white gap-md p-md flex w-full flex-col",
        studyId
          ? "border-stroke-light border-t xl:w-[340px] xl:shrink-0 xl:border-l xl:border-t-0"
          : "border-stroke-light rounded-base min-h-0 overflow-y-auto border xl:w-[340px] xl:shrink-0",
      )}
    >
      {studyId ? (
        <div className="gap-xxs flex flex-col">
          <p className="text-caption text-text-tertiary font-mono uppercase">
            Study setup
          </p>
          <h2 className="text-subheading text-text-primary">{title}</h2>
          <p className="text-body-sm text-text-secondary">
            Only transcripts in this Study use this setup.
          </p>
        </div>
      ) : (
        <h2 className="text-subheading text-text-primary">Global rules</h2>
      )}
      <nav
        className="gap-xs flex flex-col"
        aria-label={studyId ? `${title} setup` : "Global rules"}
      >
        {items.map(({ label, description, href, count, icon: Icon }) => (
          <Link
            key={label}
            href={href}
            className="border-stroke-light hover:border-stroke-dark gap-s rounded-base p-s flex border"
          >
            <span className="bg-background-light text-text-brand inline-flex size-8 shrink-0 items-center justify-center rounded-md">
              <Icon className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="text-body-sm text-text-primary gap-xs flex items-center justify-between font-normal">
                {label}
                <span className="text-caption text-text-tertiary font-normal">
                  {count}
                </span>
              </span>
              <span className="text-caption text-text-secondary mt-xxs block">
                {description}
              </span>
            </span>
          </Link>
        ))}
      </nav>
    </aside>
  );
}
