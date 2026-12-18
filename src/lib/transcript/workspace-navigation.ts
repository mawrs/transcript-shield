export type StudyLibrarySection = "sources" | "dictionary" | "rules";

export function homePath(): string {
  return "/home";
}

export function studyPath(studyId: string): string {
  return `/studies/${encodeURIComponent(studyId)}`;
}

export function transcriptWorkspacePath(transcriptId?: string | null): string {
  if (!transcriptId) return homePath();
  return `/transcripts/${encodeURIComponent(transcriptId)}`;
}

export function scopedSetupPath(
  section: StudyLibrarySection,
  studyId?: string | null,
): string {
  if (studyId) return `${studyPath(studyId)}/${section}`;
  if (section === "sources") return homePath();
  return `/${section}`;
}

export function studyLibraryPath(
  section: StudyLibrarySection,
  transcriptId?: string | null,
  studyId?: string | null,
): string {
  if (studyId) return scopedSetupPath(section, studyId);
  const params = new URLSearchParams({
    returnTo: transcriptWorkspacePath(transcriptId),
  });
  return `/${section}?${params.toString()}`;
}

export function resolveTranscriptReturnPath(value?: string | null): string {
  if (!value) return homePath();
  try {
    const url = new URL(value, "https://shield.local");
    if (url.origin !== "https://shield.local") {
      return homePath();
    }
    if (url.pathname.startsWith("/transcripts/")) return url.pathname;
    const transcriptId =
      url.pathname === "/upload" ? url.searchParams.get("transcript") : null;
    return transcriptWorkspacePath(transcriptId);
  } catch {
    return homePath();
  }
}

export function cleanCompatibilityPath(
  searchParams?:
    URLSearchParams | Record<string, string | string[] | undefined>,
): string {
  const next = new URLSearchParams();
  if (searchParams instanceof URLSearchParams) {
    searchParams.forEach((value, key) => next.append(key, value));
  } else if (searchParams) {
    for (const [key, value] of Object.entries(searchParams)) {
      if (Array.isArray(value)) {
        value.forEach((item) => next.append(key, item));
      } else if (value != null) {
        next.set(key, value);
      }
    }
  }
  const query = next.toString();
  const transcriptId = next.get("transcript");
  if (transcriptId) return transcriptWorkspacePath(transcriptId);
  return query ? `/home?${query}` : homePath();
}
