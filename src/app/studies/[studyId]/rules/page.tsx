import { Suspense } from "react";
import { SetupPageClient } from "@/components/library/setup-page-client";
import { LOCAL_USER } from "@/lib/local-user";

async function StudyRulesContent({
  params,
}: {
  params: Promise<{ studyId: string }>;
}) {
  const { studyId } = await params;
  return (
    <SetupPageClient user={LOCAL_USER} studyId={studyId} section="rules" />
  );
}

export default function StudyRulesPage({
  params,
}: {
  params: Promise<{ studyId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-background-soft flex h-dvh items-center justify-center">
          <p className="text-body-sm text-text-secondary">Loading setup…</p>
        </div>
      }
    >
      <StudyRulesContent params={params} />
    </Suspense>
  );
}
