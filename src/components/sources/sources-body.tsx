"use client";

import { Upload, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { TSButton } from "@/components/app/ts-button";
import { DeleteSourceModal } from "@/components/sources/delete-source-modal";
import { SourcePreviewModal } from "@/components/sources/source-preview-modal";
import {
  type AuditEvent,
  type ContextDocument,
  type ContextDocumentKind,
  isHomeProject,
} from "@/lib/transcript/project-models";
import {
  appendAuditEvent,
  archiveContextDocument,
  listContextDocuments,
  saveContextDocument,
} from "@/lib/transcript/project-store";
import { extensionOf } from "@/lib/transcript/file-types";
import { readTranscriptText } from "@/lib/transcript/read-transcript-text";
import { contentSha256 } from "@/lib/transcript/study-provenance";
import { cn } from "@/lib/utils";

const ACCEPTED_EXTENSIONS = new Set(["txt", "docx"]);
const ACCEPT_ATTR =
  ".txt,.docx,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

type PendingFile = {
  id: string;
  file: File;
  title: string;
  kind: ContextDocumentKind;
  extractedText: string;
  contentHash: string;
  extractionStatus: "extracting" | "complete" | "failed";
  extractionError?: string;
};

const SOURCE_KINDS: Array<{ value: ContextDocumentKind; label: string }> = [
  { value: "research_brief", label: "Research brief" },
  { value: "discussion_guide", label: "Discussion guide" },
  { value: "glossary", label: "Glossary" },
  { value: "other", label: "Other" },
];

function titleFromFileName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "").trim() || fileName;
}

function kindLabel(kind: ContextDocumentKind): string {
  return SOURCE_KINDS.find((option) => option.value === kind)?.label ?? "Other";
}

function isAcceptedSourceFile(file: File): boolean {
  return ACCEPTED_EXTENSIONS.has(extensionOf(file.name));
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function wordCount(text: string): number {
  const matches = text.trim().match(/\S+/g);
  return matches?.length ?? 0;
}

function formatWordCount(count: number): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? "word" : "words"}`;
}

function formatAddedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Added recently";
  return `Added ${date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })}`;
}

export function SourcesBody({
  accountId,
  projectId,
  studyTitle,
}: {
  accountId: string;
  projectId: string;
  studyTitle: string;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropzoneLabelId = useId();
  const [sources, setSources] = useState<ContextDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [composerOpen, setComposerOpen] = useState(true);
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busySourceId, setBusySourceId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ContextDocument | null>(
    null,
  );
  const [previewSource, setPreviewSource] = useState<ContextDocument | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  const [editingSourceId, setEditingSourceId] = useState<string | null>(null);
  const [sourceTitleDraft, setSourceTitleDraft] = useState("");
  const [sourceKindDraft, setSourceKindDraft] =
    useState<ContextDocumentKind>("other");
  const [error, setError] = useState<string | null>(null);
  const hasStudyScope = !isHomeProject(projectId);

  const recordAuditEvent = async (event: AuditEvent) => {
    try {
      await appendAuditEvent(accountId, event);
    } catch (auditError) {
      console.error("Could not update source activity history", auditError);
      setError(
        "The source was updated, but activity history could not be recorded.",
      );
    }
  };

  useEffect(() => {
    setPendingFiles([]);
    if (!hasStudyScope) {
      setSources([]);
      setComposerOpen(false);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void listContextDocuments(accountId, projectId)
      .then((items) => {
        if (cancelled) return;
        setSources(
          items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        );
        setComposerOpen(items.length === 0);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Could not load sources", err);
        setError("Could not load sources from this browser.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accountId, hasStudyScope, projectId]);

  const openFilePicker = () => {
    if (saving || !hasStudyScope) return;
    fileInputRef.current?.click();
  };

  const openComposer = () => {
    if (saving || !hasStudyScope) return;
    setPendingFiles([]);
    setError(null);
    setComposerOpen(true);
  };

  const addFiles = async (fileList: FileList | File[] | null) => {
    if (saving || !hasStudyScope || !fileList) return;
    const selected = Array.from(fileList);
    const accepted = selected.filter(isAcceptedSourceFile);
    const rejected = selected.length - accepted.length;

    if (accepted.length > 0) {
      const pending = accepted.map((file) => ({
        id: `${file.name}-${file.size}-${file.lastModified}-${crypto.randomUUID()}`,
        file,
        title: titleFromFileName(file.name),
        kind: "other" as const,
        extractedText: "",
        contentHash: "",
        extractionStatus: "extracting" as const,
      }));
      setPendingFiles((current) => [...current, ...pending]);
      await Promise.all(
        pending.map(async (entry) => {
          try {
            const extractedText = await readTranscriptText(entry.file);
            if (!extractedText.trim()) {
              throw new Error("No text could be extracted.");
            }
            const contentHash = await contentSha256(extractedText);
            setPendingFiles((current) =>
              current.map((item) =>
                item.id === entry.id
                  ? {
                      ...item,
                      extractedText,
                      contentHash,
                      extractionStatus: "complete",
                    }
                  : item,
              ),
            );
          } catch (extractionError) {
            setPendingFiles((current) =>
              current.map((item) =>
                item.id === entry.id
                  ? {
                      ...item,
                      extractionStatus: "failed",
                      extractionError:
                        extractionError instanceof Error
                          ? extractionError.message
                          : "Text extraction failed.",
                    }
                  : item,
              ),
            );
          }
        }),
      );
    }

    if (rejected > 0) {
      setError(
        rejected === 1
          ? "One file was skipped. Only .txt or .docx files are allowed."
          : `${rejected} files were skipped. Only .txt or .docx files are allowed.`,
      );
    } else {
      setError(null);
    }
  };

  const removePendingFile = (id: string) => {
    setPendingFiles((current) => current.filter((entry) => entry.id !== id));
  };

  const handleCancel = () => {
    setPendingFiles([]);
    setError(null);
    setComposerOpen(false);
  };

  const handleAddSources = async () => {
    if (!hasStudyScope) {
      setError("Open a Study before adding source documents.");
      return;
    }
    const ready = pendingFiles.filter(
      (entry) =>
        entry.extractionStatus === "complete" &&
        entry.title.trim() &&
        entry.contentHash,
    );
    if (ready.length !== pendingFiles.length || ready.length === 0) {
      setError(
        "Confirm a title and wait for every source preview to be ready.",
      );
      return;
    }

    setSaving(true);
    setError(null);
    const created: ContextDocument[] = [];
    const completedIds = new Set<string>();
    try {
      for (const entry of ready) {
        const now = new Date().toISOString();
        const document: ContextDocument = {
          id: crypto.randomUUID(),
          projectId,
          fileName: entry.file.name,
          title: entry.title.trim(),
          kind: entry.kind,
          mimeType: entry.file.type || "application/octet-stream",
          extractedText: entry.extractedText,
          contentHash: entry.contentHash,
          extractionStatus: "complete",
          included: true,
          createdAt: now,
          updatedAt: now,
        };
        await saveContextDocument(accountId, document);
        created.push(document);
        completedIds.add(entry.id);
        await recordAuditEvent({
          id: crypto.randomUUID(),
          projectId,
          action: "source.added",
          actor: { type: "user", id: accountId },
          target: { sourceId: document.id },
          after: {
            title: document.title,
            kind: document.kind,
            contentHash: document.contentHash,
            extractionStatus: document.extractionStatus,
          },
          createdAt: now,
        });
      }
      setSources((current) => [...created, ...current]);
      setPendingFiles([]);
      setComposerOpen(false);
    } catch (err) {
      console.error("Could not save sources", err);
      if (created.length > 0) {
        setSources((current) => [...created, ...current]);
        setPendingFiles((current) =>
          current.filter((entry) => !completedIds.has(entry.id)),
        );
      }
      setError(
        err instanceof Error
          ? err.message
          : "Could not add those sources in this browser.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleIncluded = async (source: ContextDocument) => {
    if (busySourceId) return;
    setBusySourceId(source.id);
    setError(null);
    const updated: ContextDocument = {
      ...source,
      included: !source.included,
      updatedAt: new Date().toISOString(),
    };
    try {
      await saveContextDocument(accountId, updated);
      setSources((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      setPreviewSource((current) =>
        current?.id === updated.id ? updated : current,
      );
      await recordAuditEvent({
        id: crypto.randomUUID(),
        projectId,
        action: "source.toggled",
        actor: { type: "user", id: accountId },
        target: { sourceId: source.id },
        before: { included: source.included },
        after: { included: updated.included },
        createdAt: updated.updatedAt,
      });
    } catch (err) {
      console.error("Could not update source", err);
      setError("Could not update that source in this browser.");
    } finally {
      setBusySourceId(null);
    }
  };

  const handleUpdateSource = async (source: ContextDocument) => {
    const title = sourceTitleDraft.trim();
    if (!title || busySourceId) {
      setError("Add a source title.");
      return;
    }
    setBusySourceId(source.id);
    const updated = {
      ...source,
      title,
      kind: sourceKindDraft,
      updatedAt: new Date().toISOString(),
    };
    try {
      await saveContextDocument(accountId, updated);
      setSources((current) =>
        current.map((item) => (item.id === source.id ? updated : item)),
      );
      setEditingSourceId(null);
      await recordAuditEvent({
        id: crypto.randomUUID(),
        projectId,
        action: "source.updated",
        actor: { type: "user", id: accountId },
        target: { sourceId: source.id },
        before: { title: source.title, kind: source.kind },
        after: { title: updated.title, kind: updated.kind },
        createdAt: updated.updatedAt,
      });
    } catch (updateError) {
      console.error("Could not update source", updateError);
      setError("Could not update that source in this browser.");
    } finally {
      setBusySourceId(null);
    }
  };

  const handleDeleteSource = async () => {
    if (!pendingDelete || deleting) return;
    const source = pendingDelete;
    setDeleting(true);
    setError(null);
    try {
      await archiveContextDocument(accountId, source.id);
      setSources((current) => current.filter((item) => item.id !== source.id));
      setPendingDelete(null);
      await recordAuditEvent({
        id: crypto.randomUUID(),
        projectId,
        action: "source.removed",
        actor: { type: "user", id: accountId },
        target: { sourceId: source.id },
        before: {
          title: source.title,
          kind: source.kind,
          contentHash: source.contentHash,
        },
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error("Could not delete source", err);
      setError("Could not delete that source in this browser.");
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="bg-background-light px-xxl py-l flex min-h-0 flex-1 flex-col items-center overflow-y-auto">
      <div className="gap-l flex w-full max-w-[1100px] flex-1 flex-col">
        <header className="border-stroke-light pb-s flex items-start justify-between border-b">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h1 className="text-subheading text-text-primary tracking-(--tracking-body-sm) leading-(--leading-subheading) font-normal">
              Sources
            </h1>
            <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
              Context used by transcripts in {studyTitle}
            </p>
          </div>
          <TSButton
            variant="dark"
            size="sm"
            className="bg-primary-deep-violet hover:bg-primary-deep-violet/90"
            onClick={openComposer}
            disabled={saving || !hasStudyScope}
          >
            Add new source
          </TSButton>
        </header>

        {!loading && !hasStudyScope ? (
          <p className="text-body-sm text-text-secondary">
            Sources are managed inside a Study. Open a Study to add or manage
            source documents.
          </p>
        ) : null}

        {loading ? (
          <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
            Loading sources…
          </p>
        ) : null}

        {!loading && hasStudyScope && composerOpen ? (
          <section className="border-stroke-light bg-background-white gap-md rounded-base p-md flex w-full flex-col items-end border">
            <div className="gap-xs flex w-full flex-col">
              <h2 className="text-body-lg text-text-primary tracking-(--tracking-body-lg) leading-(--leading-body-lg) font-normal">
                Add a new source
              </h2>
              <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) max-w-[404px] font-normal">
                Upload context documents for {studyTitle}
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPT_ATTR}
              multiple
              disabled={saving}
              className="hidden"
              onChange={(event) => {
                void addFiles(event.target.files);
                event.target.value = "";
              }}
            />

            <button
              type="button"
              aria-labelledby={dropzoneLabelId}
              disabled={saving}
              className={cn(
                "border-stroke-light bg-background-white text-text-secondary hover:border-stroke-dark hover:text-text-primary rounded-base flex h-[228px] w-full cursor-pointer flex-col items-center justify-center border border-dashed transition-colors",
                isDragging && "border-stroke-dark text-text-primary",
                saving && "pointer-events-none opacity-60",
              )}
              onClick={openFilePicker}
              onDragEnter={(event) => {
                event.preventDefault();
                if (saving) return;
                setIsDragging(true);
              }}
              onDragOver={(event) => {
                event.preventDefault();
                if (saving) return;
                setIsDragging(true);
              }}
              onDragLeave={(event) => {
                event.preventDefault();
                setIsDragging(false);
              }}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragging(false);
                if (saving) return;
                void addFiles(event.dataTransfer.files);
              }}
            >
              <div className="gap-s flex w-[290px] flex-col items-center">
                <div className="gap-xs flex w-full flex-col items-center">
                  <Upload className="size-6" strokeWidth={1.75} aria-hidden />
                  <div className="gap-xxs flex w-full flex-col items-center">
                    <p
                      id={dropzoneLabelId}
                      className="text-caption text-text-secondary tracking-(--tracking-caption) leading-(--leading-caption) text-center font-normal"
                    >
                      Drop source files here, or click to browse
                    </p>
                    <p className="text-caption text-text-secondary tracking-(--tracking-caption) leading-(--leading-caption) text-center font-normal">
                      .txt or .docx — add several at once
                    </p>
                  </div>
                </div>
              </div>
            </button>

            {pendingFiles.length > 0 ? (
              <div className="gap-xs flex w-full flex-col">
                {pendingFiles.map((entry) => (
                  <div
                    key={entry.id}
                    className="border-stroke-light bg-background-light gap-s rounded-base p-s flex w-full flex-col border"
                  >
                    <div className="gap-s flex w-full items-center justify-between">
                      <p className="text-body text-text-secondary tracking-(--tracking-body) leading-(--leading-body) min-w-0 flex-1 truncate font-normal">
                        {entry.file.name}
                      </p>
                      <p className="text-caption text-text-tertiary tracking-(--tracking-caption) leading-(--leading-caption) whitespace-nowrap font-normal">
                        {formatFileSize(entry.file.size)}
                      </p>
                      <TSButton
                        variant="ghost"
                        iconOnly
                        className="text-text-tertiary size-4"
                        aria-label={`Remove ${entry.file.name}`}
                        onClick={() => removePendingFile(entry.id)}
                        disabled={saving}
                      >
                        <X className="size-4" strokeWidth={1.75} />
                      </TSButton>
                    </div>
                    <div className="gap-s grid w-full sm:grid-cols-2">
                      <label className="gap-xxs flex flex-col">
                        <span className="text-caption text-text-primary">
                          Source title
                        </span>
                        <input
                          value={entry.title}
                          disabled={saving}
                          onChange={(event) =>
                            setPendingFiles((current) =>
                              current.map((item) =>
                                item.id === entry.id
                                  ? { ...item, title: event.target.value }
                                  : item,
                              ),
                            )
                          }
                          className="border-stroke-light bg-background-white text-body-sm text-text-primary rounded-base p-xs w-full border outline-none"
                        />
                      </label>
                      <label className="gap-xxs flex flex-col">
                        <span className="text-caption text-text-primary">
                          Source type
                        </span>
                        <select
                          value={entry.kind}
                          disabled={saving}
                          onChange={(event) =>
                            setPendingFiles((current) =>
                              current.map((item) =>
                                item.id === entry.id
                                  ? {
                                      ...item,
                                      kind: event.target
                                        .value as ContextDocumentKind,
                                    }
                                  : item,
                              ),
                            )
                          }
                          className="border-stroke-light bg-background-white text-body-sm text-text-primary rounded-base p-xs w-full border outline-none"
                        >
                          {SOURCE_KINDS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="border-stroke-light bg-background-white rounded-base p-xs max-h-40 w-full overflow-y-auto border">
                      {entry.extractionStatus === "extracting" ? (
                        <p className="text-caption text-text-secondary">
                          Extracting preview…
                        </p>
                      ) : entry.extractionStatus === "failed" ? (
                        <p className="text-caption text-text-danger">
                          {entry.extractionError}
                        </p>
                      ) : (
                        <pre className="text-caption text-text-secondary whitespace-pre-wrap font-sans">
                          {entry.extractedText}
                        </pre>
                      )}
                    </div>
                    {entry.contentHash ? (
                      <p className="text-caption text-text-tertiary w-full font-mono">
                        SHA-256 {entry.contentHash}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            {error ? (
              <p className="text-body-sm text-text-danger tracking-(--tracking-body-sm) leading-(--leading-body-sm) w-full text-left font-normal">
                {error}
              </p>
            ) : null}

            <div className="flex items-center gap-[9px]">
              <TSButton
                variant="secondary"
                size="base"
                onClick={handleCancel}
                disabled={saving}
              >
                Cancel
              </TSButton>
              <TSButton
                variant="brand"
                size="base"
                onClick={() => void handleAddSources()}
                disabled={
                  saving ||
                  pendingFiles.length === 0 ||
                  pendingFiles.some(
                    (entry) => entry.extractionStatus !== "complete",
                  )
                }
              >
                {pendingFiles.length === 1 ? "Add source" : "Add sources"}
              </TSButton>
            </div>
          </section>
        ) : null}

        {!loading && hasStudyScope && !composerOpen ? (
          sources.length === 0 ? (
            <div className="gap-l flex w-full flex-col items-center">
              <div className="gap-l flex flex-col items-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- local SVG illustration from Figma */}
                <img
                  src="/illustrations/sources-empty-folder.svg"
                  alt=""
                  width={224}
                  height={232}
                  className="h-[232px] w-[224px]"
                />
                <TSButton variant="brand" size="base" onClick={openComposer}>
                  Add your first source
                </TSButton>
              </div>
            </div>
          ) : (
            <div className="gap-xs flex w-full flex-col">
              {error ? (
                <p className="text-body-sm text-text-danger tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
                  {error}
                </p>
              ) : null}
              {sources.map((source) => (
                <article
                  key={source.id}
                  className="border-stroke-light bg-background-white hover:border-stroke-dark px-md py-s rounded-base group flex w-full items-center justify-between border text-left transition-colors"
                >
                  {editingSourceId === source.id ? (
                    <div
                      className="gap-s flex w-full items-end"
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
                      <label className="gap-xxs flex min-w-0 flex-1 flex-col">
                        <span className="text-caption text-text-primary">
                          Source title
                        </span>
                        <input
                          value={sourceTitleDraft}
                          onChange={(event) =>
                            setSourceTitleDraft(event.target.value)
                          }
                          className="border-stroke-light text-body-sm rounded-base p-xs border outline-none"
                        />
                      </label>
                      <label className="gap-xxs flex min-w-0 flex-1 flex-col">
                        <span className="text-caption text-text-primary">
                          Source type
                        </span>
                        <select
                          value={sourceKindDraft}
                          onChange={(event) =>
                            setSourceKindDraft(
                              event.target.value as ContextDocumentKind,
                            )
                          }
                          className="border-stroke-light text-body-sm rounded-base p-xs border outline-none"
                        >
                          {SOURCE_KINDS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <TSButton
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingSourceId(null)}
                        disabled={busySourceId !== null}
                      >
                        Cancel
                      </TSButton>
                      <TSButton
                        size="sm"
                        variant="dark"
                        onClick={() => void handleUpdateSource(source)}
                        disabled={busySourceId !== null}
                      >
                        Save
                      </TSButton>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setPreviewSource(source)}
                        className="flex min-w-0 max-w-[447px] flex-1 flex-col gap-px text-left"
                      >
                        <h2 className="text-body text-text-primary tracking-(--tracking-body) leading-(--leading-body) truncate font-normal">
                          {source.title}
                        </h2>
                        <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) gap-xs flex items-center font-normal">
                          <span>{kindLabel(source.kind)}</span>
                          <span aria-hidden>·</span>
                          <span>
                            {formatWordCount(wordCount(source.extractedText))}
                          </span>
                          <span aria-hidden>·</span>
                          <span>{formatAddedDate(source.createdAt)}</span>
                        </p>
                        <p className="text-caption text-text-tertiary truncate font-mono">
                          {source.extractionStatus} · SHA-256{" "}
                          {source.contentHash}
                        </p>
                      </button>
                      <span
                        className={cn(
                          "text-caption rounded-base shrink-0 border px-1.5 py-0.5 text-center font-medium leading-4 group-focus-within:hidden group-hover:hidden",
                          source.included
                            ? "bg-background-success-soft border-stroke-success-subtle text-text-success-strong"
                            : "text-text-heading border-gray-200 bg-gray-50",
                        )}
                      >
                        {source.included ? "Active" : "Inactive"}
                      </span>
                      <div
                        className="gap-xxs hidden shrink-0 items-center group-focus-within:flex group-hover:flex"
                        onClick={(event) => event.stopPropagation()}
                        onKeyDown={(event) => event.stopPropagation()}
                      >
                        <TSButton
                          variant="ghost"
                          size="sm"
                          disabled={busySourceId !== null}
                          onClick={() => {
                            setEditingSourceId(source.id);
                            setSourceTitleDraft(source.title);
                            setSourceKindDraft(source.kind);
                          }}
                        >
                          Edit
                        </TSButton>
                        <TSButton
                          variant="ghost"
                          size="sm"
                          disabled={busySourceId !== null}
                          onClick={() => void handleToggleIncluded(source)}
                        >
                          {source.included ? "Disable source" : "Enable source"}
                        </TSButton>
                        <TSButton
                          variant="ghost"
                          size="sm"
                          className="text-text-danger hover:bg-background-danger hover:text-text-danger"
                          disabled={busySourceId !== null || deleting}
                          onClick={() => setPendingDelete(source)}
                        >
                          Delete
                        </TSButton>
                      </div>
                    </>
                  )}
                </article>
              ))}
            </div>
          )
        ) : null}
      </div>

      <SourcePreviewModal
        open={previewSource !== null}
        fileName={previewSource?.title ?? ""}
        text={previewSource?.extractedText ?? ""}
        included={previewSource?.included ?? false}
        kindLabel={previewSource ? kindLabel(previewSource.kind) : ""}
        contentHash={previewSource?.contentHash ?? ""}
        extractionStatus={previewSource?.extractionStatus ?? "complete"}
        wordCountLabel={formatWordCount(
          wordCount(previewSource?.extractedText ?? ""),
        )}
        onClose={() => setPreviewSource(null)}
      />

      <DeleteSourceModal
        open={pendingDelete !== null}
        fileName={pendingDelete?.title ?? ""}
        confirming={deleting}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
        onConfirm={() => void handleDeleteSource()}
      />
    </div>
  );
}
