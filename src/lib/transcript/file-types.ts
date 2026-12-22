const TEXT_EXTENSIONS = ["txt", "vtt", "srt", "json", "docx"];

export function extensionOf(fileName: string): string {
  return (fileName.split(".").pop() ?? "").toLowerCase();
}

export function fileKindFromName(fileName: string): "text" | null {
  return TEXT_EXTENSIONS.includes(extensionOf(fileName)) ? "text" : null;
}

export const UPLOAD_ACCEPT = TEXT_EXTENSIONS.map((ext) => `.${ext}`).join(",");
