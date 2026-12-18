import { Suspense } from "react";
import { SetupPageClient } from "@/components/library/setup-page-client";
import { LOCAL_USER } from "@/lib/local-user";

async function StudySourcesContent({
  params,
}: {
  params: Promise<{ studyId: string }>;
}) {
  const { studyId } = await params;
  return (
    <SetupPageClient user={LOCAL_USER} studyId={studyId} section="sources" />
  );
}

export default function StudySourcesPage({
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
      <StudySourcesContent params={params} />
    </Suspense>
  );
}
