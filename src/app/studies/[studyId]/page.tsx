import { Suspense } from "react";
import { StudyLibraryClient } from "@/components/library/study-library-client";
import { LOCAL_USER } from "@/lib/local-user";

async function StudyContent({
  params,
}: {
  params: Promise<{ studyId: string }>;
}) {
  const { studyId } = await params;
  return <StudyLibraryClient user={LOCAL_USER} studyId={studyId} />;
}

export default function StudyPage({
  params,
}: {
  params: Promise<{ studyId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-background-soft flex h-dvh items-center justify-center">
          <p className="text-body-sm text-text-secondary">Loading Study…</p>
        </div>
      }
    >
      <StudyContent params={params} />
    </Suspense>
  );
}
