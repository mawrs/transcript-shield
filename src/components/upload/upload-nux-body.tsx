"use client";

import { Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { TSButton } from "@/components/app/ts-button";
import type { TranscriptUploadState } from "@/hooks/use-transcript-upload";
import { UPLOAD_ACCEPT } from "@/lib/transcript/file-types";
import {
  PLAYGROUND_DEMO_SPEAKERS,
  PLAYGROUND_DEMO_TITLE,
  PLAYGROUND_DEMO_TURNS,
} from "@/lib/transcript/playground-demo-data";
import { cn } from "@/lib/utils";

type NuxStep = "intro" | "import";

export type UploadNuxStep = NuxStep;

type PendingFile = {
  id: string;
  file: File;
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function turnPlainText(turn: (typeof PLAYGROUND_DEMO_TURNS)[number]): string {
  return turn.segs.map((seg) => ("v" in seg ? String(seg.v) : "")).join("");
}

function buildSampleInterviewFile(): File {
  const body = PLAYGROUND_DEMO_TURNS.map((turn) => {
    const speaker = PLAYGROUND_DEMO_SPEAKERS[turn.sp]?.label ?? turn.sp;
    return `${speaker}: ${turnPlainText(turn)}`;
  }).join("\n\n");
  const content = `${PLAYGROUND_DEMO_TITLE}\n\n${body}\n`;
  return new File([content], "sample-interview.txt", { type: "text/plain" });
}

export function UploadNuxBody({
  upload,
  className,
  step: controlledStep,
  onStepChange,
  onTranscriptQueued,
  onUploadComplete,
}: {
  upload: TranscriptUploadState;
  className?: string;
  step?: NuxStep;
  onStepChange?: (step: NuxStep) => void;
  onTranscriptQueued?: (fileName: string) => void;
  onUploadComplete?: (sessionId: string, fileName: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uncontrolledStep, setUncontrolledStep] = useState<NuxStep>("intro");
  const stepBase = controlledStep ?? uncontrolledStep;
  const setStep = (next: NuxStep) => {
    onStepChange?.(next);
    if (controlledStep === undefined) setUncontrolledStep(next);
  };
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const { uploadFile, busy, error, clearError } = upload;
  // Keep import step visible when validation fails.
  const step: NuxStep = error ? "import" : stepBase;

  const addFiles = (list: FileList | File[] | null) => {
    if (!list) return;
    clearError();
    const next = Array.from(list).map((file) => ({
      id: `${file.name}-${file.size}-${file.lastModified}-${crypto.randomUUID()}`,
      file,
    }));
    setPendingFiles((current) => [...current, ...next]);
    setStep("import");
  };

  const removeFile = (id: string) => {
    setPendingFiles((current) => current.filter((entry) => entry.id !== id));
  };

  const openFilePicker = () => {
    clearError();
    inputRef.current?.click();
  };

  const handleImport = async () => {
    if (!pendingFiles.length) return;
    const files = pendingFiles.map((entry) => entry.file);
    let lastOk: { sessionId: string; fileName: string } | null = null;
    for (const file of files) {
      onTranscriptQueued?.(file.name);
      const result = await uploadFile(file);
      if (result?.ok) {
        lastOk = { sessionId: result.sessionId, fileName: file.name };
      }
    }
    setPendingFiles([]);
    if (lastOk) onUploadComplete?.(lastOk.sessionId, lastOk.fileName);
  };

  const handleSample = async () => {
    clearError();
    const sample = buildSampleInterviewFile();
    onTranscriptQueued?.(sample.name);
    const result = await uploadFile(sample);
    if (result?.ok) onUploadComplete?.(result.sessionId, sample.name);
  };

  const importLabel =
    pendingFiles.length === 0
      ? "Import transcripts"
      : pendingFiles.length === 1
        ? "Import 1 transcript"
        : `Import ${pendingFiles.length} transcripts`;

  return (
    <div
      className={cn(
        "bg-background-light p-xxxl flex min-h-0 flex-1 flex-col items-center overflow-y-auto",
        className,
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={UPLOAD_ACCEPT}
        multiple
        className="hidden"
        onChange={(event) => {
          addFiles(event.target.files);
          event.target.value = "";
        }}
      />

      <div className="gap-s flex w-full max-w-xl flex-col items-stretch">
        {step === "intro" ? (
          <section className="border-stroke-light bg-background-white gap-md rounded-base p-md flex w-full flex-col items-center border">
            <h1 className="text-heading-sm text-text-primary tracking-(--tracking-heading-sm) leading-(--leading-heading-sm) text-center font-normal">
              Your transcripts stay on this machine
            </h1>
            <p className="text-text-secondary tracking-(--tracking-body) leading-(--leading-body) text-center text-base font-normal">
              Import an interview and Transcript Shield will scan it for names,
              contact details, and terms you flag, entire in this browser. You
              approve every redaction before anything is masked.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-[9px]">
              <TSButton
                variant="brand"
                onClick={() => {
                  clearError();
                  setStep("import");
                }}
              >
                Import your first transcript
              </TSButton>
              <TSButton
                variant="secondary"
                onClick={() => void handleSample()}
                disabled={busy}
              >
                Try with sample interview
              </TSButton>
            </div>
          </section>
        ) : (
          <section className="border-stroke-light bg-background-white rounded-base flex w-full flex-col items-end gap-7 border p-7 shadow-[0px_1px_0.25px_rgba(29,41,61,0.02)]">
            <div className="gap-xs flex w-full flex-col items-start">
              <div className="gap-s flex w-full items-start justify-between">
                <h1 className="text-heading-sm text-text-primary tracking-(--tracking-heading-sm) leading-(--leading-heading-sm) min-w-0 flex-1 font-normal">
                  Import transcripts
                </h1>
                <TSButton
                  variant="ghost"
                  iconOnly
                  className="size-6 shrink-0"
                  aria-label="Close import"
                  onClick={() => {
                    clearError();
                    setPendingFiles([]);
                    setStep("intro");
                  }}
                >
                  <X className="size-4" strokeWidth={1.75} />
                </TSButton>
              </div>
              <p className="text-text-secondary tracking-(--tracking-body) leading-(--leading-body) max-w-[404px] text-base font-normal">
                Files open directly in your browser and are scanned on this
                device. Nothing is uploaded to the cloud.
              </p>
            </div>

            <button
              type="button"
              className={cn(
                "border-stroke-light bg-background-white text-text-secondary hover:border-stroke-dark hover:text-text-primary rounded-base flex h-[228px] w-full cursor-pointer flex-col items-center justify-center border border-dashed transition-colors",
                isDragging && "border-stroke-dark text-text-primary",
              )}
              onClick={openFilePicker}
              onDragEnter={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(event) => {
                event.preventDefault();
                setIsDragging(false);
              }}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragging(false);
                addFiles(event.dataTransfer.files);
              }}
            >
              <div className="gap-xs flex w-[290px] flex-col items-center">
                <Upload className="size-6" strokeWidth={1.75} aria-hidden />
                <div className="gap-xxs flex w-full flex-col items-center">
                  <p className="text-caption tracking-(--tracking-caption) leading-(--leading-caption) text-center font-normal">
                    Drop transcript files here, or click to browser
                  </p>
                  <p className="text-caption tracking-(--tracking-caption) leading-(--leading-caption) text-center font-normal">
                    .txt, .docx, .srt, .vtt -- import several at once
                  </p>
                </div>
              </div>
            </button>

            {pendingFiles.length > 0 ? (
              <div className="gap-xs flex w-full flex-col">
                {pendingFiles.map((entry) => (
                  <div
                    key={entry.id}
                    className="border-stroke-light bg-background-light rounded-base p-s flex w-full items-center justify-between border"
                  >
                    <p className="text-text-secondary tracking-(--tracking-body) leading-(--leading-body) min-w-0 flex-1 truncate text-base font-normal">
                      {entry.file.name}
                    </p>
                    <div className="gap-s flex shrink-0 items-center">
                      <p className="text-caption text-text-tertiary tracking-(--tracking-caption) leading-(--leading-caption) whitespace-nowrap font-normal">
                        {formatFileSize(entry.file.size)}
                      </p>
                      <TSButton
                        variant="ghost"
                        iconOnly
                        className="text-text-tertiary size-4"
                        aria-label={`Remove ${entry.file.name}`}
                        onClick={() => removeFile(entry.id)}
                      >
                        <X className="size-4" strokeWidth={1.75} />
                      </TSButton>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {error ? (
              <p className="text-caption text-text-danger w-full text-left font-normal">
                {error}
              </p>
            ) : null}

            <div className="gap-xs flex items-center">
              <TSButton
                variant="secondary"
                onClick={() => {
                  clearError();
                  setPendingFiles([]);
                  setStep("intro");
                }}
                disabled={busy}
              >
                Cancel
              </TSButton>
              <TSButton
                variant="brand"
                disabled={pendingFiles.length === 0 || busy}
                onClick={() => void handleImport()}
              >
                {busy ? "Importing…" : importLabel}
              </TSButton>
            </div>
          </section>
        )}

        {step === "intro" ? (
          <div className="border-stroke-success bg-background-success rounded-base p-s flex w-full flex-col border">
            <p className="text-caption text-text-success tracking-(--tracking-caption) leading-(--leading-caption) font-normal">
              Skeptical? Open your browser’s network tab while you work and
              watch no transcript data leave the page. We built it so you don’t
              have to take our word for it.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
