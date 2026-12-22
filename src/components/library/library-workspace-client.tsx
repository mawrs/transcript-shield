"use client";

import type { User } from "@/lib/local-user";
import { ArrowLeft, FolderPlus, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { TSButton } from "@/components/app/ts-button";
import { TSInAppNav } from "@/components/app/ts-in-app-nav";
import { RemoveTranscriptModal } from "@/components/upload/remove-transcript-modal";
import { useTranscriptUpload } from "@/hooks/use-transcript-upload";
import { cn } from "@/lib/utils";
import {
  UNSORTED_PROJECT_ID,
} from "@/lib/transcript/project-models";
import { UPLOAD_ACCEPT } from "@/lib/transcript/file-types";
import {
  createProject,
  renameProject,
} from "@/lib/transcript/project-store";
import { buildSampleInterviewFile } from "@/lib/transcript/sample-interview";
import { DeleteStudyDialog } from "./delete-study-dialog";
import {
  deleteLibraryStudy,
  deleteLibraryTranscript,
  moveLibraryTranscript,
} from "./library-workspace-lifecycle";
import { MoveTranscriptDialog } from "./move-transcript-dialog";
import { SetupSummaryRail } from "./setup-summary-rail";
import { StudyCard } from "./study-card";
import { StudyNameDialog } from "./study-name-dialog";
import {
  TranscriptLibraryRow,
  type TranscriptLibraryItem,
} from "./transcript-library-row";
import { useLibraryData } from "./use-library-data";

const UPLOAD_TYPES_LABEL = new Intl.ListFormat("en", {
  type: "disjunction",
}).format(UPLOAD_ACCEPT.split(","));

const HOME_NOTICES: Record<string, string> = {
  "study-not-found": "That Study was not found. Nothing was changed.",
  "study-load-failed": "That Study could not be loaded. Try opening it again.",
  "transcript-not-found": "That transcript was not found. Nothing was changed.",
  "sources-require-study": "Sources can only be added inside a Study.",
};

export function LibraryWorkspaceClient({
  user,
  studyId,
}: {
  user: User;
  studyId?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = studyId ?? UNSORTED_PROJECT_ID;
  const isHome = !studyId;
  const library = useLibraryData(user.id, studyId);
  const upload = useTranscriptUpload(user.id, projectId);
  const uploadFile = upload.uploadFile;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [studyDialog, setStudyDialog] = useState<
    { mode: "create" } | { mode: "rename"; id: string; title: string } | null
  >(null);
  const [studySaving, setStudySaving] = useState(false);
  const [pendingMove, setPendingMove] = useState<TranscriptLibraryItem | null>(
    null,
  );
  const [pendingDelete, setPendingDelete] =
    useState<TranscriptLibraryItem | null>(null);
  const [pendingStudyDelete, setPendingStudyDelete] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const incomingNotice = (() => {
    if (!isHome) return null;
    const code = searchParams.get("notice");
    return code && HOME_NOTICES[code] ? HOME_NOTICES[code] : null;
  })();
  const [routeNotice, setRouteNotice] = useState<string | null>(incomingNotice);
  const [seenIncomingNotice, setSeenIncomingNotice] = useState(incomingNotice);
  if (incomingNotice !== seenIncomingNotice) {
    setSeenIncomingNotice(incomingNotice);
    if (incomingNotice) setRouteNotice(incomingNotice);
  }

  const openFilePicker = () => fileInputRef.current?.click();

  const importFiles = async (list: ArrayLike<File> | null) => {
    if (!list?.length) return;
    setError(null);
    let lastSessionId: string | null = null;
    let lastError: string | null = null;
    for (const file of Array.from(list)) {
      const result = await uploadFile(file);
      if (result?.ok) lastSessionId = result.sessionId;
      else lastError = result?.error ?? lastError;
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!lastSessionId) {
      setError(lastError ?? "Could not import that transcript.");
      return;
    }
    await library.refresh();
    router.push(`/transcripts/${encodeURIComponent(lastSessionId)}`);
  };

  useEffect(() => {
    if (!library.loading && studyId && !library.activeStudy) {
      router.replace("/home?notice=study-not-found");
    }
  }, [library.activeStudy, library.loading, router, studyId]);

  useEffect(() => {
    if (!incomingNotice) return;
    router.replace("/home");
  }, [incomingNotice, router]);

  const saveStudyName = async (title: string) => {
    if (!studyDialog) return;
    setStudySaving(true);
    setError(null);
    try {
      if (studyDialog.mode === "create") {
        const study = await createProject(user.id, title);
        flushSync(() => setStudyDialog(null));
        router.push(`/studies/${encodeURIComponent(study.id)}`);
        return;
      }
      await renameProject(user.id, studyDialog.id, title);
      setStudyDialog(null);
      await library.refresh();
    } catch {
      setError("Could not save that Study.");
    } finally {
      setStudySaving(false);
    }
  };

  const currentTitle = isHome
    ? "Home"
    : (library.activeStudy?.title ?? "Study");

  return (
    <div className="bg-background-soft flex h-dvh flex-col overflow-hidden">
      <TSInAppNav variant="upload" />
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col xl:flex-row",
          isHome && "bg-background-extra-light gap-xs p-xs",
        )}
      >
        <main
          className={cn(
            "p-l min-w-0 flex-1 overflow-y-auto",
            isHome
              ? "border-stroke-light bg-background-white rounded-base min-h-0 border"
              : "bg-background-white",
          )}
        >
          <div className="gap-l mx-auto flex w-full max-w-6xl flex-col">
            <header className="border-stroke-light gap-s flex flex-wrap items-start justify-between border-b pb-4">
              <div className="gap-xxs flex min-w-0 flex-col">
                {isHome ? (
                  <p className="text-caption text-text-tertiary font-mono uppercase">
                    Library
                  </p>
                ) : (
                  <Link
                    href="/home"
                    className="text-caption text-text-secondary hover:text-text-brand gap-xxs inline-flex items-center"
                  >
                    <ArrowLeft className="size-3.5" aria-hidden />
                    Home
                  </Link>
                )}
                <h1 className="text-heading-sm text-text-primary">
                  {currentTitle}
                </h1>
                <p className="text-body-sm text-text-secondary">
                  {isHome
                    ? "Studies and transcripts that have not been filed into a Study."
                    : "Transcripts and setup used only by this Study."}
                </p>
              </div>
              <div className="gap-xs flex flex-wrap items-center">
                {isHome ? (
                  <TSButton
                    variant="secondary"
                    onClick={() => setStudyDialog({ mode: "create" })}
                  >
                    <FolderPlus className="size-4" aria-hidden />
                    New study
                  </TSButton>
                ) : null}
                <div className="group relative inline-flex">
                  <TSButton
                    disabled={upload.busy}
                    onClick={openFilePicker}
                    aria-describedby="upload-types-tooltip"
                  >
                    <Upload className="size-4" aria-hidden />
                    {upload.busy ? "Importing…" : "New transcript"}
                  </TSButton>
                  {!upload.busy ? (
                    <div
                      id="upload-types-tooltip"
                      role="tooltip"
                      className="pointer-events-none absolute left-1/2 top-full z-30 mt-1.5 flex -translate-x-1/2 flex-col items-center opacity-0 transition-opacity group-hover:opacity-100 group-has-[:focus-visible]:opacity-100"
                    >
                      <div
                        className="h-0 w-0 border-x-[7px] border-b-[8px] border-x-transparent border-b-[var(--color-background-dark,#061b31)]"
                        aria-hidden
                      />
                      <div className="bg-background-dark text-text-white rounded-base px-xs py-xs text-caption leading-(--leading-body) tracking-(--tracking-caption) -mt-px whitespace-nowrap text-center font-normal">
                        {UPLOAD_TYPES_LABEL}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </header>

            {error || library.error || upload.error ? (
              <p className="text-body-sm text-text-danger" role="alert">
                {error ?? library.error ?? upload.error}
              </p>
            ) : null}

            {routeNotice ? (
              <p className="text-body-sm text-text-secondary" role="status">
                {routeNotice}
              </p>
            ) : null}

            {isHome ? (
              <section className="gap-s flex flex-col">
                <div className="border-stroke-light pb-xs flex items-center justify-between border-b">
                  <h2 className="text-body-lg text-text-primary">Studies</h2>
                  <span className="text-body-sm text-text-secondary">
                    {library.studies.length === 1
                      ? "1 study"
                      : `${library.studies.length} studies`}
                  </span>
                </div>
                {library.studies.length ? (
                  <div className="gap-s grid sm:grid-cols-2 lg:grid-cols-3">
                    {library.studies.map((study) => (
                      <StudyCard
                        key={study.id}
                        id={study.id}
                        title={study.title}
                        transcriptCount={
                          library.transcriptsByStudy[study.id]?.length ?? 0
                        }
                        onRename={() =>
                          setStudyDialog({
                            mode: "rename",
                            id: study.id,
                            title: study.title,
                          })
                        }
                        onDelete={() =>
                          setPendingStudyDelete({
                            id: study.id,
                            title: study.title,
                          })
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <div className="border-stroke-light bg-background-white gap-xs rounded-base p-l flex flex-col items-center border text-center">
                    <p className="text-body text-text-primary font-medium">
                      No Studies yet
                    </p>
                    <p className="text-body-sm text-text-secondary">
                      Create a Study to group transcripts with dedicated Rules,
                      Sources, and Dictionary terms.
                    </p>
                    <TSButton
                      size="base"
                      onClick={() => setStudyDialog({ mode: "create" })}
                    >
                      New study
                    </TSButton>
                  </div>
                )}
              </section>
            ) : null}

            <section className="gap-s flex flex-col">
              <div className="border-stroke-light pb-xs flex items-center justify-between border-b">
                <h2 className="text-body-lg text-text-primary">
                  {isHome ? "Transcripts not in a study" : "Transcripts"}
                </h2>
                <span className="text-body-sm text-text-secondary">
                  {library.transcripts.length === 1
                    ? "1 transcript"
                    : `${library.transcripts.length} transcripts`}
                </span>
              </div>
              {library.loading ? (
                <p className="text-body-sm text-text-secondary">
                  Loading transcripts…
                </p>
              ) : library.transcripts.length ? (
                <div className="border-stroke-light bg-background-white flex flex-col overflow-visible rounded-md border">
                  {library.transcripts.map((transcript) => (
                    <TranscriptLibraryRow
                      key={transcript.id}
                      transcript={transcript}
                      onOpen={() =>
                        router.push(
                          `/transcripts/${encodeURIComponent(transcript.id)}`,
                        )
                      }
                      onMove={() => setPendingMove(transcript)}
                      onDelete={() => setPendingDelete(transcript)}
                    />
                  ))}
                </div>
              ) : (
                <div className="border-stroke-light bg-background-white gap-xs rounded-base p-l flex flex-col items-center border text-center">
                  <p className="text-body text-text-primary font-medium">
                    {isHome ? "No transcripts on Home" : "This Study is empty"}
                  </p>
                  <p className="text-body-sm text-text-secondary max-w-md">
                    {isHome
                      ? "New uploads appear here until you move them into a Study."
                      : "Upload a transcript here to apply this Study’s Rules, Sources, and Dictionary."}
                  </p>
                  <div className="gap-xs flex flex-wrap justify-center">
                    <TSButton
                      size="base"
                      disabled={upload.busy}
                      onClick={openFilePicker}
                    >
                      {upload.busy ? "Importing…" : "New transcript"}
                    </TSButton>
                    {isHome ? (
                      <TSButton
                        variant="secondary"
                        size="base"
                        disabled={upload.busy}
                        onClick={() =>
                          void importFiles([buildSampleInterviewFile()])
                        }
                      >
                        Try a sample interview
                      </TSButton>
                    ) : null}
                  </div>
                </div>
              )}
            </section>
          </div>
        </main>

        <SetupSummaryRail
          title={currentTitle}
          studyId={studyId}
          ruleCount={library.ruleCount}
          sourceCount={library.sourceCount}
          dictionaryCount={library.dictionaryCount}
        />
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={UPLOAD_ACCEPT}
        multiple
        className="hidden"
        onChange={(event) => {
          void importFiles(event.target.files);
        }}
      />

      <StudyNameDialog
        key={
          studyDialog?.mode === "rename"
            ? `study-name:rename:${studyDialog.id}`
            : `study-name:${studyDialog?.mode ?? "closed"}`
        }
        open={studyDialog !== null}
        mode={studyDialog?.mode ?? "create"}
        initialTitle={studyDialog?.mode === "rename" ? studyDialog.title : ""}
        saving={studySaving}
        error={error}
        onCancel={() => setStudyDialog(null)}
        onSave={(title) => void saveStudyName(title)}
      />

      <MoveTranscriptDialog
        key={`move:${pendingMove?.id ?? "closed"}`}
        open={pendingMove !== null}
        transcriptTitle={pendingMove?.fileName ?? ""}
        currentProjectId={projectId}
        currentLocation={currentTitle}
        studies={library.studies}
        moving={busy}
        error={error}
        onCancel={() => setPendingMove(null)}
        onMove={(destinationId) => {
          if (!pendingMove) return;
          setBusy(true);
          setError(null);
          void moveLibraryTranscript({
            accountId: user.id,
            transcriptId: pendingMove.id,
            destinationProjectId: destinationId,
            user,
          })
            .then(async () => {
              setPendingMove(null);
              await library.refresh();
            })
            .catch(() => setError("Could not move that transcript."))
            .finally(() => setBusy(false));
        }}
      />

      <RemoveTranscriptModal
        open={pendingDelete !== null}
        fileName={pendingDelete?.fileName ?? ""}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return;
          setBusy(true);
          void deleteLibraryTranscript(user.id, pendingDelete.id)
            .then(async () => {
              setPendingDelete(null);
              await library.refresh();
            })
            .catch(() => setError("Could not delete that transcript."))
            .finally(() => setBusy(false));
        }}
      />

      <DeleteStudyDialog
        key={`delete-study:${pendingStudyDelete?.id ?? "closed"}`}
        open={pendingStudyDelete !== null}
        studyTitle={pendingStudyDelete?.title ?? ""}
        transcripts={
          pendingStudyDelete
            ? (library.transcriptsByStudy[pendingStudyDelete.id] ?? [])
            : []
        }
        deleting={busy}
        error={error}
        onCancel={() => setPendingStudyDelete(null)}
        onConfirm={(moveToHomeTranscriptIds) => {
          if (!pendingStudyDelete) return;
          setBusy(true);
          void deleteLibraryStudy({
            accountId: user.id,
            studyId: pendingStudyDelete.id,
            moveToHomeTranscriptIds,
            user,
          })
            .then(async () => {
              setPendingStudyDelete(null);
              if (studyId === pendingStudyDelete.id) router.push("/home");
              else await library.refresh();
            })
            .catch(() => setError("Could not delete that Study."))
            .finally(() => setBusy(false));
        }}
      />
    </div>
  );
}
