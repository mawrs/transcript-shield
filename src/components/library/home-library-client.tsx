"use client";

import type { User } from "@/lib/local-user";
import { LibraryWorkspaceClient } from "./library-workspace-client";

export function HomeLibraryClient({ user }: { user: User }) {
  return <LibraryWorkspaceClient user={user} />;
}
