"use client";

import { useCallback, useState } from "react";
import {
  processUploadedFile,
  type UploadProcessResult,
} from "@/lib/transcript/process-upload";
import { UNSORTED_PROJECT_ID } from "@/lib/transcript/project-models";

export type TranscriptUploadState = {
  uploadFile: (
    file: File | undefined | null,
  ) => Promise<UploadProcessResult | null>;
  busy: boolean;
  error: string | null;
  progressMessage: string | null;
  clearError: () => void;
};

export function useTranscriptUpload(
  accountId: string | null,
  studyId: string = UNSORTED_PROJECT_ID,
): TranscriptUploadState {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progressMessage, setProgressMessage] = useState<string | null>(null);

  const uploadFile = useCallback(
    async (file: File | undefined | null) => {
      if (!file) return null;
      setError(null);
      if (!accountId) {
        const result = {
          ok: false as const,
          error: "Sign in before importing a transcript.",
        };
        setError(result.error);
        return result;
      }
      setBusy(true);
      setProgressMessage("Preparing upload…");

      const result = await processUploadedFile(
        file,
        accountId,
        studyId,
        setProgressMessage,
      );

      setBusy(false);
      setProgressMessage(null);

      if (!result.ok) {
        setError(result.error);
        return result;
      }

      return result;
    },
    [accountId, studyId],
  );

  return {
    uploadFile,
    busy,
    error,
    progressMessage,
    clearError: () => setError(null),
  };
}
