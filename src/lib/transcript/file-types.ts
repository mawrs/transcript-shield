const TEXT_EXTENSIONS = new Set(["txt", "srt", "vtt", "json", "doc", "docx"]);

export function extensionOf(fileName: string): string {
  return (fileName.split(".").pop() ?? "").toLowerCase();
}

export function fileKindFromName(fileName: string): "text" | null {
  const ext = extensionOf(fileName);
  if (TEXT_EXTENSIONS.has(ext)) return "text";
  return null;
}

export const UPLOAD_ACCEPT = [
  ".txt",
  ".vtt",
  ".srt",
  ".json",
  ".doc",
  ".docx",
].join(",");
