import { Suspense } from "react";
import { TSUploadPage } from "@/components/upload/ts-upload-page";

async function TranscriptContent({
  params,
}: {
  params: Promise<{ transcriptId: string }>;
}) {
  const { transcriptId } = await params;
  return <TSUploadPage initialTranscriptId={transcriptId} />;
}

export default function TranscriptPage({
  params,
}: {
  params: Promise<{ transcriptId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-background-soft flex h-dvh items-center justify-center">
          <p className="text-body-sm text-text-secondary">
            Loading transcript…
          </p>
        </div>
      }
    >
      <TranscriptContent params={params} />
    </Suspense>
  );
}
