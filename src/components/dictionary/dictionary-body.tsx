"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { TSButton } from "@/components/app/ts-button";
import {
  loadWorkspaceDictionary,
  loadStudyDictionary,
  saveWorkspaceDictionary,
  saveStudyDictionary,
} from "@/lib/transcript/dictionary-store";
import {
  suggestDictionaryTermsFromSources,
  type DictionarySuggestion,
} from "@/lib/transcript/dictionary-suggestions";
import {
  UNSORTED_PROJECT_ID,
  type AuditAction,
} from "@/lib/transcript/project-models";
import {
  appendAuditEvent,
  listContextDocuments,
} from "@/lib/transcript/project-store";
import {
  dictionaryEntryKey,
  type WorkspaceDictionaryEntry,
} from "@/lib/transcript/workspace-dictionary";

export function DictionaryBody({
  accountId,
  projectId,
  studyTitle,
  scopeMode = projectId === UNSORTED_PROJECT_ID ? "global" : "study",
  onDictionaryChange,
}: {
  accountId: string;
  projectId: string;
  studyTitle: string;
  scopeMode?: "global" | "study";
  onDictionaryChange?: (
    entries: WorkspaceDictionaryEntry[],
  ) => Promise<void> | void;
}) {
  const [entries, setEntries] = useState<WorkspaceDictionaryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [heardDraft, setHeardDraft] = useState("");
  const [termDraft, setTermDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<DictionarySuggestion[]>([]);
  const [suggestionsLoaded, setSuggestionsLoaded] = useState(false);
  const [suggestionsBusy, setSuggestionsBusy] = useState(false);
  const [persisting, setPersisting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setEntries(
        scopeMode === "global"
          ? loadWorkspaceDictionary(accountId)
          : loadStudyDictionary(accountId, projectId),
      );
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [accountId, projectId, scopeMode]);

  const persist = async (
    next: WorkspaceDictionaryEntry[],
    action: AuditAction,
    before: WorkspaceDictionaryEntry | undefined,
    after: WorkspaceDictionaryEntry | undefined,
  ) => {
    setPersisting(true);
    setError(null);
    setEntries(next);
    if (scopeMode === "global") {
      saveWorkspaceDictionary(accountId, next);
    } else {
      saveStudyDictionary(accountId, projectId, next);
    }
    try {
      await appendAuditEvent(accountId, {
        id: crypto.randomUUID(),
        projectId,
        action,
        actor: { type: "user", id: accountId },
        target: {
          dictionaryEntryKey: dictionaryEntryKey(after ?? before!),
        },
        before,
        after,
        createdAt: new Date().toISOString(),
      });
      await onDictionaryChange?.(next);
    } catch (persistError) {
      console.error("Could not complete dictionary update", persistError);
      setError(
        "The dictionary was saved, but the active transcript could not be refreshed.",
      );
    } finally {
      setPersisting(false);
    }
  };

  const resetDraft = () => {
    setHeardDraft("");
    setTermDraft("");
    setAdding(false);
    setError(null);
  };

  const submitTerm = async () => {
    const term = termDraft.trim();
    const heard = heardDraft.trim().toLowerCase();
    if (!term || !heard) {
      setError("Add both the heard spelling and the correct spelling.");
      return;
    }
    if (
      entries.some(
        (entry) =>
          entry.term.toLowerCase() === term.toLowerCase() ||
          entry.heard.toLowerCase() === heard,
      )
    ) {
      setError("That term or heard spelling is already in the dictionary.");
      return;
    }
    const entry = { term, heard, enabled: true };
    await persist([...entries, entry], "dictionary.added", undefined, entry);
    resetDraft();
  };

  const removeTerm = async (entry: WorkspaceDictionaryEntry) => {
    const key = dictionaryEntryKey(entry);
    await persist(
      entries.filter((item) => dictionaryEntryKey(item) !== key),
      "dictionary.removed",
      entry,
      undefined,
    );
  };

  const toggleTerm = async (entry: WorkspaceDictionaryEntry) => {
    const updated = { ...entry, enabled: !entry.enabled };
    await persist(
      entries.map((item) =>
        dictionaryEntryKey(item) === dictionaryEntryKey(entry) ? updated : item,
      ),
      "dictionary.toggled",
      entry,
      updated,
    );
  };

  const saveEdit = async (entry: WorkspaceDictionaryEntry) => {
    const term = termDraft.trim();
    const heard = heardDraft.trim();
    const key = dictionaryEntryKey(entry);
    if (!term || !heard) {
      setError("Add both the heard spelling and the correct spelling.");
      return;
    }
    const updated = { ...entry, term, heard };
    if (
      entries.some(
        (item) =>
          dictionaryEntryKey(item) !== key &&
          (item.term.toLowerCase() === term.toLowerCase() ||
            item.heard.toLowerCase() === heard.toLowerCase()),
      )
    ) {
      setError("That term or heard spelling is already in the dictionary.");
      return;
    }
    await persist(
      entries.map((item) =>
        dictionaryEntryKey(item) === key ? updated : item,
      ),
      "dictionary.updated",
      entry,
      updated,
    );
    resetDraft();
    setEditingKey(null);
  };

  const loadSuggestions = async () => {
    setSuggestionsBusy(true);
    setError(null);
    try {
      const sources = await listContextDocuments(accountId, projectId);
      const existing = new Set(entries.map(dictionaryEntryKey));
      setSuggestions(
        suggestDictionaryTermsFromSources(sources).filter(
          (suggestion) =>
            !existing.has(dictionaryEntryKey({ ...suggestion, enabled: true })),
        ),
      );
      setSuggestionsLoaded(true);
    } catch (suggestionError) {
      console.error("Could not suggest dictionary terms", suggestionError);
      setError("Suggestions could not be created from these sources.");
    } finally {
      setSuggestionsBusy(false);
    }
  };

  const acceptSuggestion = async (suggestion: DictionarySuggestion) => {
    const entry = {
      term: suggestion.term.trim(),
      heard: suggestion.heard.trim(),
      enabled: true,
    };
    if (!entry.term || !entry.heard) return;
    if (
      entries.some(
        (item) =>
          item.term.toLowerCase() === entry.term.toLowerCase() ||
          item.heard.toLowerCase() === entry.heard.toLowerCase(),
      )
    ) {
      setError("That term or heard spelling is already in the dictionary.");
      return;
    }
    await persist([...entries, entry], "dictionary.added", undefined, entry);
    setSuggestions((current) =>
      current.filter((item) => item.id !== suggestion.id),
    );
  };

  return (
    <div className="bg-background-extra-light px-xxl py-l flex min-h-0 flex-1 flex-col items-center overflow-y-auto">
      <div className="gap-l flex w-full max-w-[1100px] flex-1 flex-col">
        <header className="border-stroke-light pb-s flex items-start justify-between border-b">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h1 className="text-subheading text-text-primary tracking-(--tracking-body-sm) leading-(--leading-subheading) font-normal">
              Dictionary
            </h1>
            <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
              {scopeMode === "global"
                ? "Terms used only by transcripts that remain on Home."
                : `Terms used only by transcripts in ${studyTitle}.`}
            </p>
          </div>
          <div className="gap-xs flex items-center">
            {scopeMode === "study" ? (
              <TSButton
                variant="secondary"
                size="sm"
                onClick={() => void loadSuggestions()}
                disabled={suggestionsBusy || persisting || loading}
              >
                {suggestionsBusy
                  ? "Reviewing sources…"
                  : "Suggest terms from Sources"}
              </TSButton>
            ) : null}
            <TSButton
              variant="dark"
              size="sm"
              className="bg-primary-deep-violet hover:bg-primary-deep-violet/90"
              onClick={() => {
                setError(null);
                setEditingKey(null);
                setAdding(true);
              }}
              disabled={adding || persisting || loading}
            >
              Add new term
              <Plus className="size-3.5" strokeWidth={1.75} />
            </TSButton>
          </div>
        </header>

        {suggestionsLoaded ? (
          <section className="border-stroke-light bg-background-white gap-s rounded-base p-md flex w-full flex-col border">
            <div className="gap-xxs flex flex-col">
              <h2 className="text-body-lg text-text-primary">
                Suggestions to review
              </h2>
              <p className="text-body-sm text-text-secondary">
                Only explicit mappings and labeled product names are suggested.
                Nothing is added until you accept it.
              </p>
            </div>
            {suggestions.length === 0 ? (
              <p className="text-body-sm text-text-secondary">
                No conservative suggestions found.
              </p>
            ) : (
              <ul className="gap-xs flex flex-col">
                {suggestions.map((suggestion) => (
                  <li
                    key={suggestion.id}
                    className="border-stroke-light bg-background-light gap-s rounded-base p-s flex flex-col border"
                  >
                    <div className="gap-s grid sm:grid-cols-2">
                      <label className="gap-xxs flex flex-col">
                        <span className="text-caption text-text-primary">
                          Heard as
                        </span>
                        <input
                          value={suggestion.heard}
                          onChange={(event) =>
                            setSuggestions((current) =>
                              current.map((item) =>
                                item.id === suggestion.id
                                  ? { ...item, heard: event.target.value }
                                  : item,
                              ),
                            )
                          }
                          className="border-stroke-light bg-background-white text-body-sm text-text-primary rounded-base p-xs border outline-none"
                        />
                      </label>
                      <label className="gap-xxs flex flex-col">
                        <span className="text-caption text-text-primary">
                          Correctly spelled as
                        </span>
                        <input
                          value={suggestion.term}
                          onChange={(event) =>
                            setSuggestions((current) =>
                              current.map((item) =>
                                item.id === suggestion.id
                                  ? { ...item, term: event.target.value }
                                  : item,
                              ),
                            )
                          }
                          className="border-stroke-light bg-background-white text-body-sm text-text-primary rounded-base p-xs border outline-none"
                        />
                      </label>
                    </div>
                    <div className="gap-xs flex items-center justify-between">
                      <p className="text-caption text-text-tertiary">
                        {suggestion.reason === "explicit_mapping"
                          ? "Explicit mapping"
                          : "Labeled product name"}{" "}
                        in {suggestion.sourceTitle}
                      </p>
                      <div className="gap-xs flex">
                        <TSButton
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            setSuggestions((current) =>
                              current.filter(
                                (item) => item.id !== suggestion.id,
                              ),
                            )
                          }
                          disabled={persisting}
                        >
                          Reject
                        </TSButton>
                        <TSButton
                          size="sm"
                          variant="dark"
                          onClick={() => void acceptSuggestion(suggestion)}
                          disabled={persisting}
                        >
                          Accept
                        </TSButton>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}

        {adding ? (
          <section className="border-stroke-light bg-background-white gap-md rounded-base p-md flex w-full flex-col border">
            <div className="gap-xs flex w-full flex-col">
              <h2 className="text-body-lg text-text-primary tracking-(--tracking-body-lg) leading-(--leading-body-lg) font-normal">
                Add a new term
              </h2>
              <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
                Map a misheard spelling to the correct term for future
                transcripts.
              </p>
            </div>
            <div className="gap-s flex w-full flex-col sm:flex-row">
              <label className="gap-xxs flex min-w-0 flex-1 flex-col">
                <span className="text-caption text-text-primary tracking-(--tracking-caption) leading-(--leading-caption) font-normal">
                  Heard as
                </span>
                <input
                  type="text"
                  value={heardDraft}
                  onChange={(event) => setHeardDraft(event.target.value)}
                  placeholder="e.g. facebuck"
                  autoFocus
                  className="border-stroke-light bg-background-white text-body-sm text-text-primary placeholder:text-text-tertiary rounded-base p-xs tracking-(--tracking-body-sm) leading-(--leading-body-sm) w-full border outline-none"
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void submitTerm();
                    if (event.key === "Escape") resetDraft();
                  }}
                />
              </label>
              <label className="gap-xxs flex min-w-0 flex-1 flex-col">
                <span className="text-caption text-text-primary tracking-(--tracking-caption) leading-(--leading-caption) font-normal">
                  Correctly spelled as
                </span>
                <input
                  type="text"
                  value={termDraft}
                  onChange={(event) => setTermDraft(event.target.value)}
                  placeholder="e.g. Facebook"
                  className="border-stroke-light bg-background-white text-body-sm text-text-primary placeholder:text-text-tertiary rounded-base p-xs tracking-(--tracking-body-sm) leading-(--leading-body-sm) w-full border outline-none"
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void submitTerm();
                    if (event.key === "Escape") resetDraft();
                  }}
                />
              </label>
            </div>
            {error ? (
              <p className="text-body-sm text-text-danger tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
                {error}
              </p>
            ) : null}
            <div className="gap-xs flex w-full justify-end">
              <TSButton size="base" variant="secondary" onClick={resetDraft}>
                Cancel
              </TSButton>
              <TSButton
                size="base"
                variant="dark"
                onClick={() => void submitTerm()}
                disabled={persisting}
              >
                Add
              </TSButton>
            </div>
          </section>
        ) : null}

        {loading ? (
          <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
            Loading dictionary…
          </p>
        ) : null}

        {!loading && entries.length === 0 && !adding ? (
          <p className="text-body-sm text-text-secondary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal">
            No terms yet. Add a spelling to always correct.
          </p>
        ) : null}

        {!loading && entries.length > 0 ? (
          <ul className="border-stroke-light bg-background-white flex w-full flex-col overflow-visible rounded-md border">
            {entries.map((entry) => (
              <li
                key={dictionaryEntryKey(entry)}
                className="border-stroke-light hover:bg-background-light gap-s px-s py-xs group flex w-full items-center justify-between border-b first:rounded-t-md last:rounded-b-md last:border-b-0"
              >
                {editingKey === dictionaryEntryKey(entry) ? (
                  <>
                    <div className="gap-s grid min-w-0 flex-1 sm:grid-cols-2">
                      <input
                        aria-label="Heard as"
                        value={heardDraft}
                        onChange={(event) => setHeardDraft(event.target.value)}
                        className="border-stroke-light text-body-sm rounded-base p-xs border outline-none"
                      />
                      <input
                        aria-label="Correctly spelled as"
                        value={termDraft}
                        onChange={(event) => setTermDraft(event.target.value)}
                        className="border-stroke-light text-body-sm rounded-base p-xs border outline-none"
                      />
                    </div>
                    <div className="gap-xs flex shrink-0">
                      <TSButton
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          resetDraft();
                          setEditingKey(null);
                        }}
                      >
                        Cancel
                      </TSButton>
                      <TSButton
                        size="sm"
                        variant="dark"
                        onClick={() => void saveEdit(entry)}
                        disabled={persisting}
                      >
                        Save
                      </TSButton>
                    </div>
                  </>
                ) : (
                  <>
                    <div
                      className={`gap-1px flex min-w-0 flex-1 flex-col ${
                        entry.enabled ? "" : "opacity-50"
                      }`}
                    >
                      <p className="text-body-sm text-text-primary tracking-(--tracking-body-sm) leading-(--leading-body-sm) truncate font-normal">
                        {entry.term}
                      </p>
                      <p className="text-caption text-text-tertiary tracking-(--tracking-caption) leading-(--leading-caption) truncate font-normal">
                        heard as “{entry.heard}”
                      </p>
                    </div>
                    <div className="gap-xxs flex shrink-0 items-center">
                      <TSButton
                        size="sm"
                        variant="ghost"
                        onClick={() => void toggleTerm(entry)}
                        disabled={persisting}
                      >
                        {entry.enabled ? "Disable" : "Enable"}
                      </TSButton>
                      <button
                        type="button"
                        aria-label={`Edit ${entry.term}`}
                        onClick={() => {
                          setAdding(false);
                          setEditingKey(dictionaryEntryKey(entry));
                          setHeardDraft(entry.heard);
                          setTermDraft(entry.term);
                          setError(null);
                        }}
                        disabled={persisting}
                        className="text-text-tertiary hover:bg-background-light inline-flex size-7 items-center justify-center rounded-full"
                      >
                        <Pencil className="size-3.5" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${entry.term}`}
                        onClick={() => void removeTerm(entry)}
                        disabled={persisting}
                        className="text-text-tertiary hover:bg-background-danger hover:text-text-danger inline-flex size-7 items-center justify-center rounded-full"
                      >
                        <Trash2 className="size-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
