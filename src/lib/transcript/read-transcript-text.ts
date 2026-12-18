"use client";

import { extensionOf } from "./file-types";

async function extractWordText(file: File): Promise<string> {
  const mammoth = (await import("mammoth")).default;
  const result = await mammoth.extractRawText({
    arrayBuffer: await file.arrayBuffer(),
  });
  const text = result.value.trim();

  if (!text) {
    throw new Error("Could not extract any text from this Word document.");
  }

  return text;
}

export async function readTranscriptText(file: File): Promise<string> {
  const extension = extensionOf(file.name);

  if (extension === "doc" || extension === "docx") {
    return extractWordText(file);
  }

  return file.text();
}
