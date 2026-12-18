"use client";

import type { User } from "@/lib/local-user";
import { LibraryWorkspaceClient } from "./library-workspace-client";

export function StudyLibraryClient({
  user,
  studyId,
}: {
  user: User;
  studyId: string;
}) {
  return <LibraryWorkspaceClient user={user} studyId={studyId} />;
}
