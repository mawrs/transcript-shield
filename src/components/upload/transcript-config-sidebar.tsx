"use client";

import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { TSButton } from "@/components/app/ts-button";
import { TSButtonGroup } from "@/components/app/ts-button-group";
import {
  isCleanupFocused,
  isDictionaryFocused,
  isSpeakerFocused,
  toggleSidebarFocus,
  type CleanupFocusCategory,
  type SidebarFocus,
} from "@/lib/transcript/sidebar-focus";
import type { ShieldSpeaker, ShieldTurn } from "@/lib/transcript/types";
import type { WorkspaceDictionaryEntry } from "@/lib/transcript/workspace-dictionary";
import { cn } from "@/lib/utils";

export type { SidebarFocus, CleanupFocusCategory };
export type ConfigSpeaker = {
  id: string;
  label: string;
  role: string;
};

const FOCUS_ROW =
  "border-stroke-light bg-background-light rounded-base px-s py-xs flex w-full border text-left transition-colors";
const FOCUS_ROW_SELECTED =
  "border-stroke-dark bg-background-light text-text-primary";
const FOCUS_ROW_IDLE = "text-text-secondary";

const SPEAKER_ROLES = [
  { value: "Moderator", label: "Moderator" },
  { value: "Participant", label: "Participant" },
] as const;

function SectionLabel({ children }: { children: string }) {
  return (
    <p className="text-body-sm text-text-tertiary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-mono font-medium uppercase">
      {children}
    </p>
  );
}

function SpeakerCard({
  speaker,
  selected,
  onSelect,
  onEdit,
}: {
  speaker: ConfigSpeaker;
  selected?: boolean;
  onSelect?: () => void;
  onEdit?: (id: string) => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect?.();
        }
      }}
      className={cn(
        FOCUS_ROW,
        "group cursor-pointer items-center justify-between",
        selected ? FOCUS_ROW_SELECTED : FOCUS_ROW_IDLE,
      )}
    >
      <div className="gap-1px flex min-w-0 flex-1 flex-col">
        <p
          className={cn(
            "text-body-sm tracking-(--tracking-body-sm) leading-(--leading-body-sm) truncate font-normal",
            selected ? "text-text-primary" : "text-text-secondary",
          )}
        >
          {speaker.label}
        </p>
        <p className="text-caption text-text-tertiary tracking-(--tracking-caption) leading-(--leading-caption) truncate font-normal">
          {speaker.role}
        </p>
      </div>
      <TSButton
        size="sm"
        variant="ghost"
        className="opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
        onClick={(event) => {
          event.stopPropagation();
          onEdit?.(speaker.id);
        }}
      >
        Edit
      </TSButton>
    </div>
  );
}

function SpeakerForm({
  initialLabel,
  initialRole,
  onSave,
  onCancel,
}: {
  initialLabel: string;
  initialRole: string;
  onSave: (label: string, role: string) => void;
  onCancel: () => void;
}) {
  const [label, setLabel] = useState(initialLabel);
  const [role, setRole] = useState(
    initialRole === "Moderator" ? "Moderator" : "Participant",
  );

  useEffect(() => {
    queueMicrotask(() => {
      setLabel(initialLabel);
      setRole(initialRole === "Moderator" ? "Moderator" : "Participant");
    });
  }, [initialLabel, initialRole]);

  return (
    <div className="border-stroke-light bg-background-white gap-s p-s flex w-full flex-col rounded-sm border">
      <div className="gap-xs flex w-full flex-col">
        <input
          type="text"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          aria-label="Speaker name"
          autoFocus
          className="border-stroke-light bg-background-white text-body-sm text-text-primary placeholder:text-text-tertiary rounded-base p-xs tracking-(--tracking-body-sm) leading-(--leading-body-sm) w-full border outline-none"
          onKeyDown={(event) => {
            if (event.key === "Enter")
              onSave(label.trim() || initialLabel, role);
            if (event.key === "Escape") onCancel();
          }}
        />
        <TSButtonGroup
          fill
          aria-label="Speaker role"
          value={role}
          onChange={setRole}
          options={SPEAKER_ROLES}
        />
      </div>
      <div className="gap-xs flex w-full">
        <TSButton
          size="base"
          variant="secondary"
          className="flex-1"
          onClick={onCancel}
        >
          Cancel
        </TSButton>
        <TSButton
          size="base"
          variant="dark"
          className="flex-1"
          onClick={() => onSave(label.trim() || initialLabel, role)}
        >
          Save
        </TSButton>
      </div>
    </div>
  );
}

function StatRow({
  label,
  value,
  selected,
  onSelect,
}: {
  label: string;
  value: string;
  selected?: boolean;
  onSelect?: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        FOCUS_ROW,
        "gap-xxs flex-col",
        selected ? FOCUS_ROW_SELECTED : FOCUS_ROW_IDLE,
      )}
    >
      <div className="gap-xs flex w-full items-center justify-between">
        <p
          className={cn(
            "text-body-sm tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal",
            selected ? "text-text-primary" : "text-text-secondary",
          )}
        >
          {label}
        </p>
        <p
          className={cn(
            "text-body-sm tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-normal",
            selected ? "text-text-primary" : "text-text-secondary",
          )}
        >
          {value}
        </p>
      </div>
    </button>
  );
}

function DictionaryRow({
  entry,
  selected,
  onSelect,
  onRemove,
}: {
  entry: WorkspaceDictionaryEntry;
  selected?: boolean;
  onSelect?: () => void;
  onRemove?: (term: string) => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect?.();
        }
      }}
      className={cn(
        FOCUS_ROW,
        "group cursor-pointer items-center justify-between",
        selected ? FOCUS_ROW_SELECTED : FOCUS_ROW_IDLE,
      )}
    >
      <div className="gap-1px flex min-w-0 flex-1 flex-col">
        <p
          className={cn(
            "text-body-sm tracking-(--tracking-body-sm) leading-(--leading-body-sm) truncate font-normal",
            selected ? "text-text-primary" : "text-text-secondary",
          )}
        >
          {entry.term}
        </p>
        <p className="text-caption text-text-tertiary tracking-(--tracking-caption) leading-(--leading-caption) truncate font-normal">
          heard as “{entry.heard}”
        </p>
      </div>
      {onRemove ? (
        <button
          type="button"
          aria-label={`Remove ${entry.term}`}
          onClick={(event) => {
            event.stopPropagation();
            onRemove(entry.term);
          }}
          className="text-text-tertiary hover:bg-background-danger hover:text-text-danger inline-flex size-7 shrink-0 items-center justify-center rounded-full opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
        >
          <Trash2 className="size-3.5" strokeWidth={1.75} />
        </button>
      ) : null}
    </div>
  );
}

export function countCleanupStats(turns: ShieldTurn[]) {
  let fillers = 0;
  let meanings = 0;
  let pii = 0;
  let terms = 0;
  for (const turn of turns) {
    for (const seg of turn.segs) {
      if (seg.t === "fill") fillers += 1;
      if (seg.t === "meaning") meanings += 1;
      if (seg.t === "pii") pii += 1;
      if (seg.t === "term") terms += 1;
    }
  }
  return { fillers, meanings, pii, terms };
}

export function TranscriptConfigSidebar({
  className,
  speakers,
  personalInfoRedacted = 0,
  personalInfoTotal = 0,
  dictionaryCorrections = 0,
  dictionaryTotal = 0,
  dictionary = [],
  editingSpeakerId = null,
  focus = null,
  onFocusChange,
  onSpeakerEdit,
  onSpeakerSave,
  onSpeakerCancel,
  onAddTerm,
  onRemoveTerm,
  onToggleCleanup,
}: {
  className?: string;
  speakers: ConfigSpeaker[];
  personalInfoRedacted?: number;
  personalInfoTotal?: number;
  dictionaryCorrections?: number;
  dictionaryTotal?: number;
  dictionary?: WorkspaceDictionaryEntry[];
  editingSpeakerId?: string | null;
  focus?: SidebarFocus | null;
  onFocusChange?: (focus: SidebarFocus | null) => void;
  onSpeakerEdit?: (id: string) => void;
  onSpeakerSave?: (id: string, label: string, role: string) => void;
  onSpeakerCancel?: () => void;
  onAddTerm?: (term: string, heard?: string) => void;
  onRemoveTerm?: (term: string) => void;
  /** `true` = apply all fixes; `false` = remove all fixes */
  onToggleCleanup?: (apply: boolean) => void;
}) {
  const selectFocus = (next: SidebarFocus) => {
    onFocusChange?.(toggleSidebarFocus(focus, next));
  };
  const [termDraft, setTermDraft] = useState("");
  const [heardDraft, setHeardDraft] = useState("");
  const [addingTerm, setAddingTerm] = useState(false);
  const [addingSpeaker, setAddingSpeaker] = useState(false);

  const hasCleanupItems = personalInfoTotal > 0 || dictionaryTotal > 0;
  const allFixed =
    hasCleanupItems &&
    (personalInfoTotal === 0 || personalInfoRedacted === personalInfoTotal) &&
    (dictionaryTotal === 0 || dictionaryCorrections === dictionaryTotal);

  const resetTermDraft = () => {
    setTermDraft("");
    setHeardDraft("");
    setAddingTerm(false);
  };

  const submitTerm = () => {
    const term = termDraft.trim();
    const heard = heardDraft.trim();
    if (!term || !heard) return;
    onAddTerm?.(term, heard);
    resetTermDraft();
  };

  return (
    <aside
      className={cn(
        "border-stroke-light bg-background-white px-s py-md flex h-full min-h-0 w-[300px] shrink-0 flex-col overflow-y-auto border-l",
        className,
      )}
      aria-label="Transcript configuration"
    >
      <div className="gap-l flex w-full flex-col">
        <div className="gap-xs flex w-full flex-col">
          <SectionLabel>Speakers</SectionLabel>
          {speakers.map((speaker) => (
            <SpeakerCard
              key={speaker.id}
              speaker={speaker}
              selected={isSpeakerFocused(focus, speaker.id)}
              onSelect={() => selectFocus({ type: "speaker", id: speaker.id })}
              onEdit={(id) => {
                setAddingSpeaker(false);
                onSpeakerEdit?.(id);
              }}
            />
          ))}
          {editingSpeakerId || addingSpeaker ? (
            <SpeakerForm
              key={editingSpeakerId ?? "new-speaker"}
              initialLabel={
                addingSpeaker
                  ? `Speaker ${String.fromCharCode(65 + speakers.length)}`
                  : (speakers.find((s) => s.id === editingSpeakerId)?.label ??
                    "")
              }
              initialRole={
                addingSpeaker
                  ? "Participant"
                  : (speakers.find((s) => s.id === editingSpeakerId)?.role ??
                    "Participant")
              }
              onCancel={() => {
                setAddingSpeaker(false);
                onSpeakerCancel?.();
              }}
              onSave={(label, role) => {
                if (addingSpeaker) {
                  const used = new Set(speakers.map((s) => s.id));
                  let n = speakers.length + 1;
                  while (used.has(`S${n}`)) n += 1;
                  onSpeakerSave?.(`S${n}`, label, role);
                  setAddingSpeaker(false);
                  return;
                }
                if (editingSpeakerId) {
                  onSpeakerSave?.(editingSpeakerId, label, role);
                }
              }}
            />
          ) : (
            <TSButton
              size="base"
              variant="secondary"
              className="w-full"
              onClick={() => {
                onSpeakerCancel?.();
                setAddingSpeaker(true);
              }}
            >
              Add speaker
              <Plus className="size-4" strokeWidth={1.75} />
            </TSButton>
          )}
        </div>

        <div className="gap-xs flex w-full flex-col">
          <div className="gap-xs flex w-full items-center justify-between">
            <SectionLabel>Cleanup</SectionLabel>
            {onToggleCleanup && hasCleanupItems ? (
              <TSButton
                size="sm"
                variant={allFixed ? "dangerSoft" : "ghost"}
                onClick={() => onToggleCleanup(!allFixed)}
              >
                {allFixed ? "Remove all" : "Fix all"}
              </TSButton>
            ) : null}
          </div>
          <StatRow
            label="Personal Info"
            value={`${personalInfoRedacted} redacted`}
            selected={isCleanupFocused(focus, "pii")}
            onSelect={() => selectFocus({ type: "cleanup", category: "pii" })}
          />
          <StatRow
            label="Corrections"
            value={`${dictionaryCorrections} applied`}
            selected={isCleanupFocused(focus, "term")}
            onSelect={() => selectFocus({ type: "cleanup", category: "term" })}
          />
        </div>

        <div className="gap-xs flex w-full flex-col">
          <SectionLabel>Workspace dictionary</SectionLabel>
          <p className="text-caption text-text-tertiary leading-(--leading-caption) font-normal">
            Shared across transcripts in this browser. Listed terms always
            correct until you remove them.
          </p>
          {dictionary.length === 0 ? (
            <p className="text-body-sm text-text-secondary font-normal">
              No terms yet. Add a spelling to always correct.
            </p>
          ) : (
            dictionary.map((entry) => (
              <DictionaryRow
                key={`${entry.term}:${entry.heard}`}
                entry={entry}
                selected={isDictionaryFocused(focus, entry.term, entry.heard)}
                onSelect={() =>
                  selectFocus({
                    type: "dictionary",
                    term: entry.term,
                    heard: entry.heard,
                  })
                }
                onRemove={onRemoveTerm}
              />
            ))
          )}
          {addingTerm ? (
            <div className="border-stroke-light bg-background-white gap-s p-s flex w-full flex-col rounded-sm border">
              <div className="gap-xs flex w-full flex-col">
                <label className="gap-xxs flex w-full flex-col">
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
                      if (event.key === "Enter") submitTerm();
                      if (event.key === "Escape") resetTermDraft();
                    }}
                  />
                </label>
                <label className="gap-xxs flex w-full flex-col">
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
                      if (event.key === "Enter") submitTerm();
                      if (event.key === "Escape") resetTermDraft();
                    }}
                  />
                </label>
              </div>
              <div className="gap-xs flex w-full">
                <TSButton
                  size="base"
                  variant="secondary"
                  className="flex-1"
                  onClick={resetTermDraft}
                >
                  Cancel
                </TSButton>
                <TSButton
                  size="base"
                  variant="dark"
                  className="flex-1"
                  onClick={submitTerm}
                >
                  Add
                </TSButton>
              </div>
            </div>
          ) : (
            <TSButton
              size="base"
              variant="secondary"
              className="w-full"
              onClick={() => setAddingTerm(true)}
            >
              Add new term
              <Plus className="size-4" strokeWidth={1.75} />
            </TSButton>
          )}
        </div>
      </div>
    </aside>
  );
}

export function speakersFromSession(
  speakers: Record<string, ShieldSpeaker>,
): ConfigSpeaker[] {
  return Object.entries(speakers).map(([id, speaker]) => ({
    id,
    label: speaker.label,
    role: speaker.role,
  }));
}
