"use client";

import { Check } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { TSButton } from "@/components/app/ts-button";
import { DeleteDefinitionModal } from "@/components/definitions/delete-definition-modal";
import {
  DEFINITION_TEMPLATES,
  type DefinitionTemplate,
} from "@/lib/transcript/definition-templates";
import {
  type Definition,
  type DefinitionKind,
  type DefinitionScope,
  type DefinitionSeverity,
  type DefinitionVerificationMode,
  UNSORTED_PROJECT_ID,
  definitionApplicability,
  definitionDisplaySemantics,
  resolveDefinitionInheritance,
  verificationModeForDefinitionKind,
  verificationModeLabel,
} from "@/lib/transcript/project-models";
import {
  deleteDefinitionWithAudit,
  listDefinitions,
  saveDefinitionWithAudit,
} from "@/lib/transcript/project-store";
import { cn } from "@/lib/utils";

const fieldClassName = cn(
  "border-stroke-light bg-background-white text-body-sm text-text-primary placeholder:text-text-tertiary tracking-(--tracking-body-sm) leading-(--leading-body-sm) rounded-base w-full border px-2.5 py-xs font-normal outline-none",
  "focus-visible:border-stroke-dark",
);

type DefinitionsView = "list" | "templates";

export function DefinitionsBody({
  accountId,
  projectId,
  studyTitle,
  scopeMode = projectId === UNSORTED_PROJECT_ID ? "global" : "study",
}: {
  accountId: string;
  projectId: string;
  studyTitle: string;
  scopeMode?: "global" | "study";
}) {
  const nameId = useId();
  const descriptionId = useId();
  const severityId = useId();
  const fixedScope: Extract<DefinitionScope, "project" | "workspace"> =
    scopeMode === "global" ? "workspace" : "project";
  const [view, setView] = useState<DefinitionsView>("list");
  const [definitions, setDefinitions] = useState<Definition[]>([]);
  const [loading, setLoading] = useState(true);
  const [composerOpen, setComposerOpen] = useState(true);
  const [editingDefinition, setEditingDefinition] = useState<Definition | null>(
    null,
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [draftKind, setDraftKind] = useState<DefinitionKind>("freeform");
  const [draftSeverity, setDraftSeverity] =
    useState<DefinitionSeverity>("advisory");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Definition | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [addingTemplateId, setAddingTemplateId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void listDefinitions(accountId)
      .then((items) => {
        if (cancelled) return;
        setDefinitions(items.map(definitionDisplaySemantics));
        setComposerOpen(
          resolveDefinitionInheritance(items, projectId, "").length === 0,
        );
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Could not load definitions", err);
        setError("Could not load rules from this browser.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accountId, projectId]);

  const resetComposer = () => {
    setEditingDefinition(null);
    setTitle("");
    setDescription("");
    setDraftKind("freeform");
    setDraftSeverity("advisory");
    setError(null);
  };

  const openCreateComposer = () => {
    resetComposer();
    setView("list");
    setComposerOpen(true);
  };

  const openDefinitionsList = () => {
    resetComposer();
    setComposerOpen(false);
    setError(null);
    setView("list");
  };

  const openTemplates = () => {
    resetComposer();
    setComposerOpen(false);
    setError(null);
    setView("templates");
  };

  const openEditComposer = (definition: Definition) => {
    setEditingDefinition(definition);
    setTitle(definition.title);
    setDescription(definition.description);
    setDraftKind(definition.kind);
    setDraftSeverity(definition.severity);
    setError(null);
    setView("list");
    setComposerOpen(true);
  };

  const handleAddTemplate = async (template: DefinitionTemplate) => {
    if (visibleDefinitions.some((item) => item.kind === template.kind)) {
      return;
    }
    if (addingTemplateId) return;

    setAddingTemplateId(template.id);
    setError(null);
    const now = new Date().toISOString();
    const definition: Definition = {
      id: crypto.randomUUID(),
      version: 1,
      title: template.title,
      description: template.description,
      scope: fixedScope,
      scopeId: fixedScope === "project" ? projectId : null,
      kind: template.kind,
      verificationMode: template.verificationMode,
      severity: template.severity,
      source: "manual",
      examples: [],
      createdAt: now,
      updatedAt: now,
    };

    try {
      await saveDefinitionWithAudit(accountId, definition, {
        id: crypto.randomUUID(),
        projectId,
        action: "definition.created",
        actor: { type: "user" },
        target: { definitionId: definition.id },
        after: {
          title: definition.title,
          scope: definition.scope,
          kind: definition.kind,
          version: definition.version,
          source: "template",
          verificationMode: definition.verificationMode,
          severity: definition.severity,
        },
        createdAt: now,
      });
      setDefinitions((current) =>
        [...current, definition].sort((a, b) => a.title.localeCompare(b.title)),
      );
    } catch (err) {
      console.error("Could not add template rule", err);
      setError("Could not add that template in this browser.");
    } finally {
      setAddingTemplateId(null);
    }
  };

  const handleCancel = () => {
    resetComposer();
    setComposerOpen(false);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteDefinitionWithAudit(accountId, pendingDelete.id, {
        id: crypto.randomUUID(),
        projectId,
        action: "definition.deleted",
        actor: { type: "user" },
        target: { definitionId: pendingDelete.id },
        before: {
          title: pendingDelete.title,
          scope: pendingDelete.scope,
          version: pendingDelete.version,
        },
        createdAt: new Date().toISOString(),
      });
      setDefinitions((current) =>
        current.filter((item) => item.id !== pendingDelete.id),
      );
      if (editingDefinition?.id === pendingDelete.id) {
        resetComposer();
        setComposerOpen(false);
      }
      setPendingDelete(null);
    } catch (err) {
      console.error("Could not delete definition", err);
      setError("Could not delete that rule in this browser.");
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSave = async () => {
    const nextTitle = title.trim();
    const nextDescription = description.trim();
    if (!nextTitle) {
      setError("Name is required.");
      return;
    }
    if (!nextDescription) {
      setError("Describe what has to be true about the transcript.");
      return;
    }

    setSaving(true);
    setError(null);
    const now = new Date().toISOString();

    try {
      if (editingDefinition) {
        const updated: Definition = {
          ...editingDefinition,
          version: editingDefinition.version + 1,
          title: nextTitle,
          description: nextDescription,
          scope: fixedScope,
          scopeId: fixedScope === "project" ? projectId : null,
          verificationMode: verificationModeForDefinitionKind(
            editingDefinition.kind,
          ),
          severity: draftSeverity,
          updatedAt: now,
        };
        await saveDefinitionWithAudit(accountId, updated, {
          id: crypto.randomUUID(),
          projectId,
          action: "definition.updated",
          actor: { type: "user" },
          target: { definitionId: updated.id },
          before: {
            title: editingDefinition.title,
            description: editingDefinition.description,
            scope: editingDefinition.scope,
            scopeId: editingDefinition.scopeId,
            verificationMode: editingDefinition.verificationMode,
            severity: editingDefinition.severity,
            rationale: editingDefinition.rationale,
            version: editingDefinition.version,
          },
          after: {
            title: updated.title,
            description: updated.description,
            scope: updated.scope,
            scopeId: updated.scopeId,
            verificationMode: updated.verificationMode,
            severity: updated.severity,
            rationale: updated.rationale,
            version: updated.version,
          },
          createdAt: now,
        });
        setDefinitions((current) =>
          [...current, updated].sort((a, b) => a.title.localeCompare(b.title)),
        );
      } else {
        const definition: Definition = {
          id: crypto.randomUUID(),
          version: 1,
          title: nextTitle,
          description: nextDescription,
          scope: fixedScope,
          scopeId: fixedScope === "project" ? projectId : null,
          kind: draftKind,
          verificationMode: verificationModeForDefinitionKind(draftKind),
          severity: draftSeverity,
          source: "manual",
          examples: [],
          createdAt: now,
          updatedAt: now,
        };
        await saveDefinitionWithAudit(accountId, definition, {
          id: crypto.randomUUID(),
          projectId,
          action: "definition.created",
          actor: { type: "user" },
          target: { definitionId: definition.id },
          after: {
            title: definition.title,
            scope: definition.scope,
            kind: definition.kind,
            verificationMode: definition.verificationMode,
            severity: definition.severity,
            rationale: definition.rationale,
            version: definition.version,
          },
          createdAt: now,
        });
        setDefinitions((current) =>
          [...current, definition].sort((a, b) =>
            a.title.localeCompare(b.title),
          ),
        );
      }
      resetComposer();
      setComposerOpen(false);
    } catch (err) {
      console.error("Could not save definition", err);
      setError("Could not save that rule in this browser.");
    } finally {
      setSaving(false);
    }
  };

  const visibleDefinitions = resolveDefinitionInheritance(
    definitions,
    projectId,
    "",
  );
  const isEditing = editingDefinition !== null;
  const draftVerificationMode: DefinitionVerificationMode =
    verificationModeForDefinitionKind(draftKind);

  return (
    <div className="bg-background-extra-light px-xxl py-l flex min-h-0 flex-1 flex-col items-center overflow-y-auto">
      <div className="gap-l flex w-full max-w-[1100px] flex-1 flex-col">
        {view === "templates" ? (
          <header className="border-stroke-light pb-s flex items-start justify-between border-b">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <h1 className="text-subheading text-text-primary tracking-(--tracking-body-sm) leading-(--leading-subheading) font-normal">
                Rule templates
              </h1>
              <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
                Start with a ready-made rule, then customize later
              </p>
            </div>
            <div className="gap-xxs flex shrink-0 items-center">
              <TSButton
                variant="dark"
                size="sm"
                className="bg-primary-deep-violet hover:bg-primary-deep-violet/90"
                onClick={openDefinitionsList}
              >
                Back to my rules
              </TSButton>
            </div>
          </header>
        ) : (
          <header className="border-stroke-light pb-s flex items-start justify-between border-b">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <h1 className="text-subheading text-text-primary tracking-(--tracking-body-sm) leading-(--leading-subheading) font-normal">
                Rules
              </h1>
              <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
                {scopeMode === "global"
                  ? "Rules used only by transcripts on Home"
                  : `Rules used only by transcripts in ${studyTitle}`}
              </p>
            </div>
            <div className="gap-xxs flex shrink-0 items-center">
              <TSButton variant="secondary" size="sm" onClick={openTemplates}>
                Rule templates
              </TSButton>
              <TSButton
                variant="dark"
                size="sm"
                className="bg-primary-deep-violet hover:bg-primary-deep-violet/90"
                onClick={openCreateComposer}
              >
                New rule
              </TSButton>
            </div>
          </header>
        )}

        {view === "templates" ? (
          <div className="gap-xs flex w-full flex-col">
            {error ? (
              <p className="text-body-sm text-text-danger tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
                {error}
              </p>
            ) : null}
            {DEFINITION_TEMPLATES.map((template) => {
              const isAdded = visibleDefinitions.some(
                (item) => item.kind === template.kind,
              );
              const isAdding = addingTemplateId === template.id;
              return (
                <article
                  key={template.id}
                  className="border-stroke-light bg-background-white px-md py-s rounded-base group flex w-full items-center justify-between border"
                >
                  <div className="flex min-w-0 max-w-[600px] flex-1 flex-col gap-px">
                    <h2 className="text-body text-text-primary tracking-(--tracking-body) leading-(--leading-body) truncate font-normal">
                      {template.title}
                    </h2>
                    <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
                      {template.description}
                    </p>
                    <p className="text-caption text-text-tertiary tracking-(--tracking-caption) leading-(--leading-caption) font-normal">
                      {template.severity === "critical"
                        ? "Critical"
                        : "Advisory"}
                      {" · "}
                      {verificationModeLabel(template.verificationMode)}
                    </p>
                  </div>
                  {isAdded ? (
                    <div className="text-caption text-text-success tracking-(--tracking-caption) leading-(--leading-caption) gap-xxs px-xs py-xxs flex shrink-0 items-center justify-center rounded-sm font-normal">
                      <Check
                        className="size-3.5"
                        strokeWidth={2.5}
                        aria-hidden
                      />
                      Rule added
                    </div>
                  ) : (
                    <TSButton
                      variant="ghost"
                      size="sm"
                      className="hidden shrink-0 group-focus-within:inline-flex group-hover:inline-flex"
                      disabled={isAdding || addingTemplateId !== null}
                      onClick={() => void handleAddTemplate(template)}
                    >
                      Add to my rules
                    </TSButton>
                  )}
                </article>
              );
            })}
          </div>
        ) : null}

        {view === "list" && loading ? (
          <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
            Loading rules…
          </p>
        ) : null}

        {view === "list" && !loading && composerOpen ? (
          <section className="border-stroke-light bg-background-white gap-md rounded-base p-md flex w-full flex-col items-end border">
            <div className="gap-xs flex w-full flex-col">
              <h2 className="text-body-lg text-text-primary tracking-(--tracking-body-lg) leading-(--leading-body-lg) font-normal">
                {isEditing ? "Edit this rule" : "Add a rule"}
              </h2>
              <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) max-w-[404px] font-normal">
                Write it so a person could answer yes or no about a transcript.
              </p>
            </div>

            <label className="sr-only" htmlFor={nameId}>
              Name
            </label>
            <input
              id={nameId}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Name"
              className={fieldClassName}
              autoComplete="off"
            />

            <label className="sr-only" htmlFor={descriptionId}>
              What has to be true about the transcript
            </label>
            <textarea
              id={descriptionId}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What has to be true about the transcript"
              className={cn(fieldClassName, "h-[204px] resize-none p-3.5")}
            />

            <div className="gap-xs grid w-full grid-cols-1 md:grid-cols-2">
              <div className="gap-xxs flex flex-col">
                <label
                  className="text-caption text-text-secondary tracking-(--tracking-caption) leading-(--leading-caption)"
                  htmlFor={severityId}
                >
                  Severity
                </label>
                <select
                  id={severityId}
                  value={draftSeverity}
                  onChange={(event) =>
                    setDraftSeverity(event.target.value as DefinitionSeverity)
                  }
                  className={fieldClassName}
                >
                  <option value="advisory">
                    Advisory — does not block export
                  </option>
                  <option value="critical">
                    Critical — can stop export until resolved
                  </option>
                </select>
              </div>
              <div className="gap-xxs flex flex-col">
                <span className="text-caption text-text-secondary tracking-(--tracking-caption) leading-(--leading-caption)">
                  Verification
                </span>
                <div
                  className={cn(
                    fieldClassName,
                    "bg-background-light text-text-secondary",
                  )}
                >
                  {verificationModeLabel(draftVerificationMode)}
                </div>
              </div>
            </div>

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
                onClick={() => void handleSave()}
                disabled={saving}
              >
                {isEditing ? "Save rule" : "Add rule"}
              </TSButton>
            </div>
          </section>
        ) : null}

        {view === "list" && !loading && !composerOpen ? (
          visibleDefinitions.length === 0 ? (
            <div className="gap-l flex w-full flex-col items-center">
              <div className="gap-l flex flex-col items-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- local SVG illustration from Figma */}
                <img
                  src="/illustrations/definitions-empty-book.svg"
                  alt=""
                  width={264}
                  height={190}
                  className="h-[190px] w-[264px]"
                />
                <div className="gap-xxs flex items-start">
                  <TSButton
                    variant="brand"
                    size="base"
                    onClick={openCreateComposer}
                  >
                    Add your first rule
                  </TSButton>
                  <TSButton
                    variant="secondary"
                    size="base"
                    onClick={openTemplates}
                  >
                    Search templates
                  </TSButton>
                </div>
              </div>
            </div>
          ) : (
            <div className="gap-xs flex w-full flex-col">
              {error ? (
                <p className="text-body-sm text-text-danger tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
                  {error}
                </p>
              ) : null}
              <ul className="border-stroke-light bg-background-white flex w-full flex-col overflow-visible rounded-md border">
                {visibleDefinitions.map((definition) => (
                  <li
                    key={`${definition.id}:${definition.version}`}
                    className="border-stroke-light hover:bg-background-light gap-s px-s py-xs group flex w-full items-center justify-between border-b first:rounded-t-md last:rounded-b-md last:border-b-0"
                  >
                    <div className="flex min-w-0 max-w-[600px] flex-1 flex-col gap-px">
                      <h2 className="text-body text-text-primary tracking-(--tracking-body) leading-(--leading-body) truncate font-normal">
                        {definition.title}
                      </h2>
                      <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
                        {definition.description}
                      </p>
                      <p className="text-caption text-text-tertiary tracking-(--tracking-caption) leading-(--leading-caption) font-normal">
                        {definition.scope === "workspace"
                          ? "Workspace default"
                          : "Study rule"}
                        {" · "}
                        {definition.severity === "critical"
                          ? "Critical"
                          : "Advisory"}
                        {" · "}
                        {verificationModeLabel(definition.verificationMode)}
                      </p>
                      <p className="text-caption text-text-tertiary tracking-(--tracking-caption) leading-(--leading-caption) font-normal">
                        {definitionApplicability(definition)}
                      </p>
                    </div>
                    <div className="gap-xxs hidden shrink-0 items-center group-focus-within:flex group-hover:flex">
                      <TSButton
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditComposer(definition)}
                      >
                        Edit rule
                      </TSButton>
                      <TSButton
                        variant="ghost"
                        size="sm"
                        className="text-text-danger hover:bg-background-danger hover:text-text-danger"
                        onClick={() => setPendingDelete(definition)}
                      >
                        Delete
                      </TSButton>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )
        ) : null}
      </div>

      <DeleteDefinitionModal
        open={pendingDelete !== null}
        title={pendingDelete?.title ?? ""}
        description={pendingDelete?.description ?? ""}
        confirming={deleting}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
