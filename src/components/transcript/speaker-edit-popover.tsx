"use client";

import { useState } from "react";
import { TSButton } from "@/components/app/ts-button";

export function SpeakerEditPopover({
  initialLabel,
  initialRole,
  onSave,
}: {
  initialLabel: string;
  initialRole: string;
  onSave: (label: string, role: string) => void;
}) {
  const [label, setLabel] = useState(initialLabel);
  const [role, setRole] = useState(initialRole);
  const canSave = label.trim().length > 0 && role.trim().length > 0;

  return (
    <div className="border-stroke-light bg-background-white gap-s rounded-base shadow-base p-s flex w-full flex-col border">
      <div className="flex flex-col gap-1">
        <p className="text-body-sm text-text-tertiary tracking-(--tracking-body-sm) leading-(--leading-body-sm) font-mono font-medium uppercase">
          Edit speaker
        </p>
        <p className="text-caption text-text-secondary tracking-(--tracking-caption) leading-(--leading-caption)">
          Update the display name and role for this speaker.
        </p>
      </div>

      <label className="text-caption text-text-secondary flex flex-col gap-1 font-medium">
        Speaker name
        <input
          autoFocus
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && canSave) {
              onSave(label.trim(), role.trim());
            }
          }}
          className="border-stroke-medium bg-background-white text-text-heading focus:border-stroke-brand focus:ring-primary-100 w-full rounded-md border px-3 py-2 text-sm outline-none focus:ring-2"
        />
      </label>

      <label className="text-caption text-text-secondary flex flex-col gap-1 font-medium">
        Role
        <input
          value={role}
          onChange={(event) => setRole(event.target.value)}
          placeholder="e.g. Moderator, Participant, Observer"
          onKeyDown={(event) => {
            if (event.key === "Enter" && canSave) {
              onSave(label.trim(), role.trim());
            }
          }}
          className="border-stroke-medium bg-background-white text-text-heading focus:border-stroke-brand focus:ring-primary-100 w-full rounded-md border px-3 py-2 text-sm outline-none focus:ring-2"
        />
      </label>

      <TSButton
        variant="dark"
        size="base"
        className="w-full"
        disabled={!canSave}
        onClick={() => onSave(label.trim(), role.trim())}
      >
        Save speaker
      </TSButton>
    </div>
  );
}
