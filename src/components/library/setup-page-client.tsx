"use client";

import type { User } from "@/lib/local-user";
import { ArrowLeft, BookOpen, FileText, SpellCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { TSInAppNav } from "@/components/app/ts-in-app-nav";
import { DefinitionsBody } from "@/components/definitions/definitions-body";
import { DictionaryBody } from "@/components/dictionary/dictionary-body";
import { SourcesBody } from "@/components/sources/sources-body";
import {
  UNSORTED_PROJECT_ID,
  type ShieldProject,
} from "@/lib/transcript/project-models";
import { getProject } from "@/lib/transcript/project-store";
import { cn } from "@/lib/utils";

type SetupSection = "rules" | "sources" | "dictionary";

export function SetupPageClient({
  user,
  section,
  studyId,
}: {
  user: User;
  section: SetupSection;
  studyId?: string;
}) {
  const router = useRouter();
  const [study, setStudy] = useState<ShieldProject | null>(
    studyId
      ? null
      : ({ id: UNSORTED_PROJECT_ID, title: "Home" } as ShieldProject),
  );
  const [loading, setLoading] = useState(Boolean(studyId));

  useEffect(() => {
    if (!studyId) return;
    let cancelled = false;
    void getProject(user.id, studyId)
      .then((project) => {
        if (cancelled) return;
        if (!project) {
          router.replace("/home?notice=study-not-found");
          return;
        }
        setStudy(project);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Could not load Study setup", error);
        router.replace("/home?notice=study-load-failed");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router, studyId, user.id]);

  if (loading || !study) {
    return (
      <div className="bg-background-soft flex h-dvh items-center justify-center">
        <p className="text-body-sm text-text-secondary">Loading setup…</p>
      </div>
    );
  }

  const base = studyId ? `/studies/${encodeURIComponent(studyId)}` : "";
  const links = [
    {
      id: "rules" as const,
      label: studyId ? "Study Rules" : "Global Rules",
      icon: BookOpen,
    },
    ...(studyId
      ? [{ id: "sources" as const, label: "Study Sources", icon: FileText }]
      : []),
    {
      id: "dictionary" as const,
      label: studyId ? "Study Dictionary" : "Global Dictionary",
      icon: SpellCheck,
    },
  ];

  return (
    <div className="bg-background-soft flex h-dvh flex-col overflow-hidden">
      <TSInAppNav variant="upload" />
      <div className="border-stroke-light bg-background-white px-md py-xs gap-s flex flex-wrap items-center border-b">
        <Link
          href={studyId ? base : "/home"}
          className="text-body-sm text-text-primary hover:text-text-brand gap-xxs mr-auto inline-flex items-center"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          {studyId ? study.title : "Home"}
        </Link>
        <nav className="gap-xxs flex items-center" aria-label="Setup sections">
          {links.map(({ id, label, icon: Icon }) => (
            <Link
              key={id}
              href={studyId ? `${base}/${id}` : `/${id}`}
              className={cn(
                "text-caption text-text-primary gap-xxs px-xs py-xxs inline-flex items-center rounded-sm",
                section === id
                  ? "bg-background-light font-medium"
                  : "hover:bg-background-extra-light",
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              {label}
            </Link>
          ))}
        </nav>
      </div>
      <main className="flex min-h-0 flex-1">
        {section === "rules" ? (
          <DefinitionsBody
            accountId={user.id}
            projectId={study.id}
            studyTitle={study.title}
            scopeMode={studyId ? "study" : "global"}
          />
        ) : section === "sources" && studyId ? (
          <SourcesBody
            accountId={user.id}
            projectId={study.id}
            studyTitle={study.title}
          />
        ) : (
          <DictionaryBody
            accountId={user.id}
            projectId={study.id}
            studyTitle={study.title}
            scopeMode={studyId ? "study" : "global"}
          />
        )}
      </main>
    </div>
  );
}
