export type ClipboardCopyResult =
  | { ok: true; payloadSha256: string; text: string }
  | { ok: false; error: string };

export async function sha256Hex(
  value: string | Uint8Array<ArrayBuffer>,
): Promise<string | null> {
  if (typeof globalThis.crypto?.subtle?.digest !== "function") return null;
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    typeof value === "string" ? new TextEncoder().encode(value) : value,
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export function buildTranscriptClipboardText(xml: string): string {
  return xml;
}

export async function copyTranscriptXml(
  xml: string,
): Promise<ClipboardCopyResult> {
  const text = buildTranscriptClipboardText(xml);
  const payloadSha256 = await sha256Hex(text);

  if (!payloadSha256) {
    return {
      ok: false,
      error: "A secure audit fingerprint could not be created for this export.",
    };
  }

  if (
    typeof navigator === "undefined" ||
    typeof navigator.clipboard?.writeText !== "function"
  ) {
    return {
      ok: false,
      error: "Clipboard is not available in this environment.",
    };
  }

  try {
    await navigator.clipboard.writeText(text);
    return { ok: true, payloadSha256, text };
  } catch {
    return {
      ok: false,
      error:
        "Could not copy to clipboard. Check browser permissions and try again.",
    };
  }
}
