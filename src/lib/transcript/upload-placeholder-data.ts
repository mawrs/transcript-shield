export type UploadPlaceholderSpeaker = {
  id: string;
  label: string;
  role: "Moderator" | "Participant";
};

export const UPLOAD_PLACEHOLDER_SPEAKERS: UploadPlaceholderSpeaker[] = [
  {
    id: "s1",
    label: "Speaker A",
    role: "Moderator",
  },
  {
    id: "s2",
    label: "Speaker B",
    role: "Participant",
  },
];

import { WORKSPACE_DICTIONARY } from "./workspace-dictionary";

export const UPLOAD_PLACEHOLDER_DICTIONARY = WORKSPACE_DICTIONARY;
