import { Suspense } from "react";
import { UploadWorkspaceClient } from "@/components/upload/upload-workspace-client";

export function TSUploadPage({
  initialTranscriptId,
}: {
  initialTranscriptId?: string;
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-background-soft flex h-dvh items-center justify-center">
          <p className="text-body-sm text-text-secondary">Loading workspace…</p>
        </div>
      }
    >
      <UploadWorkspaceClient initialTranscriptId={initialTranscriptId} />
    </Suspense>
  );
}
