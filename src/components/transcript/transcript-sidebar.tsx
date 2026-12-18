"use client";

import type { ReactNode } from "react";
import { Eraser, IdCard, Waves } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { WorkspaceDictionaryEntry } from "@/lib/transcript/workspace-dictionary";

export type SidebarSpeaker = {
  id: string;
  label: string;
  role: "Moderator" | "Participant";
};

function getSpeakerInitials(label: string): string {
  return label
    .split(/\s+/)
    .reduce((value, part) => (part ? value + part[0] : value), "")
    .slice(0, 2)
    .toUpperCase();
}

export function SidebarSectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-text-body text-sm font-bold leading-4">{children}</h2>
  );
}

function ReviewIcon({ type }: { type: "waveform" | "id-card" | "eraser" }) {
  const className = "size-[22px] text-text-body";
  if (type === "waveform")
    return <Waves className={className} strokeWidth={1.75} aria-hidden />;
  if (type === "id-card")
    return <IdCard className={className} strokeWidth={1.75} aria-hidden />;
  return <Eraser className={className} strokeWidth={1.75} aria-hidden />;
}

function SpeakerRoleToggle({
  value,
  onChange,
}: {
  value: SidebarSpeaker["role"];
  onChange: (role: SidebarSpeaker["role"]) => void;
}) {
  return (
    <div className="border-stroke-medium inline-flex w-full items-stretch rounded-md border">
      {(["Moderator", "Participant"] as const).map((role, index) => (
        <button
          key={role}
          type="button"
          onClick={() => onChange(role)}
          className={cn(
            "flex-1 px-3 py-2 text-xs font-medium leading-4 transition-colors",
            index === 0 ? "rounded-l-md" : "-ml-px rounded-r-md",
            value === role
              ? "bg-background-soft text-text-heading"
              : "bg-background-white text-text-body hover:bg-background-light",
          )}
        >
          {role}
        </button>
      ))}
    </div>
  );
}

function SpeakerCard({
  speaker,
  editing,
  onEdit,
  onSave,
  onCancel,
}: {
  speaker: SidebarSpeaker;
  editing: boolean;
  onEdit: () => void;
  onSave: (label: string, role: SidebarSpeaker["role"]) => void;
  onCancel: () => void;
}) {
  const [label, setLabel] = useState(speaker.label);
  const [role, setRole] = useState(speaker.role);
  const isModerator = speaker.role === "Moderator";

  useEffect(() => {
    queueMicrotask(() => {
      setLabel(speaker.label);
      setRole(speaker.role);
    });
  }, [speaker.label, speaker.role, editing]);

  if (editing) {
    return (
      <div className="border-stroke-medium bg-background-white flex flex-col gap-3 rounded-md border p-4">
        <input
          autoFocus
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          className="border-stroke-medium bg-background-white text-text-heading focus:border-stroke-brand focus:ring-primary-100 w-full rounded-md border px-3 py-2 text-sm font-medium leading-4 outline-none focus:ring-2"
          aria-label="Speaker name"
        />
        <SpeakerRoleToggle value={role} onChange={setRole} />
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onSave(label.trim() || speaker.label, role)}
            className="text-text-brand text-xs font-medium leading-4 hover:underline"
          >
            Save
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="text-text-body text-xs font-medium leading-4 hover:underline"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onEdit}
      className="border-stroke-medium bg-background-white hover:bg-background-light flex w-full items-center justify-between rounded-md border p-4 text-left transition-colors"
    >
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span
          className={cn(
            "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-sm font-semibold",
            isModerator
              ? "border-stroke-danger bg-background-danger-soft text-text-danger border"
              : "border-stroke-medium bg-background-light text-text-body border",
          )}
        >
          {getSpeakerInitials(speaker.label)}
        </span>
        <span className="flex min-w-0 flex-col gap-1">
          <span className="text-text-heading truncate text-base font-medium leading-4">
            {speaker.label}
          </span>
          <span className="text-text-body-subtle text-xs font-medium leading-4">
            {speaker.role}
          </span>
        </span>
      </span>
      <span className="text-text-danger shrink-0 text-xs font-medium leading-4">
        Edit
      </span>
    </button>
  );
}

type ReviewItem = {
  id: string;
  title: string;
  detail: string;
  icon: "waveform" | "id-card" | "eraser";
  action?: string;
  onAction?: () => void;
};

export function TranscriptSidebar({
  className,
  compact = false,
  open = false,
  speakers,
  editingSpeakerId = null,
  onSpeakerEdit,
  onSpeakerSave,
  onSpeakerCancel,
  reviewItems,
  dictionary,
  dimmed = false,
  footer,
}: {
  className?: string;
  compact?: boolean;
  open?: boolean;
  speakers: SidebarSpeaker[];
  editingSpeakerId?: string | null;
  onSpeakerEdit?: (id: string) => void;
  onSpeakerSave?: (
    id: string,
    label: string,
    role: SidebarSpeaker["role"],
  ) => void;
  onSpeakerCancel?: () => void;
  reviewItems: ReviewItem[];
  dictionary: WorkspaceDictionaryEntry[];
  dimmed?: boolean;
  footer?: ReactNode;
}) {
  return (
    <aside
      className={cn(
        "border-stroke-medium bg-background-white flex w-80 shrink-0 flex-col overflow-y-auto border-r p-6",
        compact &&
          "fixed inset-y-0 left-0 z-40 -translate-x-full shadow-lg transition-transform duration-200",
        compact && open && "translate-x-0",
        className,
      )}
      aria-label="Transcript tools"
    >
      <div className="flex flex-col gap-8">
        <section className="flex flex-col gap-4">
          <SidebarSectionTitle>Speakers</SidebarSectionTitle>
          <div className="flex flex-col gap-2">
            {speakers.map((speaker) => (
              <SpeakerCard
                key={speaker.id}
                speaker={speaker}
                editing={editingSpeakerId === speaker.id}
                onEdit={() => onSpeakerEdit?.(speaker.id)}
                onSave={(label, role) =>
                  onSpeakerSave?.(speaker.id, label, role)
                }
                onCancel={() => onSpeakerCancel?.()}
              />
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <SidebarSectionTitle>Ready to export</SidebarSectionTitle>
          <div className="flex flex-col gap-2">
            {reviewItems.map((item) => (
              <div
                key={item.id}
                className={cn(
                  "border-stroke-medium bg-background-white flex items-center justify-between rounded-md border p-4",
                  dimmed && "opacity-70",
                )}
              >
                <div className="flex items-center gap-2">
                  <span className="border-stroke-medium bg-background-light inline-flex size-8 items-center justify-center rounded-md border">
                    <ReviewIcon type={item.icon} />
                  </span>
                  <span className="flex flex-col gap-1">
                    <span className="text-text-heading text-base font-medium leading-4">
                      {item.title}
                    </span>
                    <span className="text-text-body-subtle text-xs font-medium leading-4">
                      {item.detail}
                    </span>
                  </span>
                </div>
                {item.action && item.onAction ? (
                  <button
                    type="button"
                    onClick={item.onAction}
                    className="border-stroke-medium bg-background-soft text-text-body hover:bg-background-light rounded-md border px-3 py-1.5 text-xs font-medium leading-4 transition-colors"
                  >
                    {item.action}
                  </button>
                ) : item.action ? (
                  <span className="border-stroke-medium bg-background-soft text-text-body rounded-md border px-3 py-1.5 text-xs font-medium leading-4">
                    {item.action}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
          {footer}
        </section>

        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <SidebarSectionTitle>Workspace dictionary</SidebarSectionTitle>
            <p className="text-text-body-subtle text-xs font-medium leading-4">
              Terms here correct automatically in every interview this workspace
              runs.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            {dictionary.map((entry) => (
              <div
                key={entry.term}
                className={cn(
                  "border-stroke-medium bg-background-white flex items-center rounded-md border p-4",
                  dimmed && "opacity-70",
                )}
              >
                <span className="flex flex-col gap-1">
                  <span className="text-text-heading text-base font-bold leading-4">
                    {entry.term}
                  </span>
                  <span className="text-text-body-subtle text-xs font-medium leading-4">
                    heard &ldquo;{entry.heard}&rdquo;
                  </span>
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </aside>
  );
}

export function fillerDetail(removed: number, total: number): string {
  if (total === 0) return "No filler words found";
  return `${removed} of ${total} removed`;
}

export function piiDetail(redacted: number, total: number): string {
  if (total === 0) return "No personal info found";
  return `${redacted} of ${total} redacted`;
}

export function correctionsDetail(applied: number, total: number): string {
  if (total === 0) return "No corrections found";
  return `${applied} of ${total} applied`;
}
