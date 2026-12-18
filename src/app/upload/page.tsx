import { redirect } from "next/navigation";

export const instant = false;

export default async function UploadPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const transcript = Array.isArray(params.transcript)
    ? params.transcript[0]
    : params.transcript;
  if (transcript) {
    redirect(`/transcripts/${encodeURIComponent(transcript)}`);
  }
  redirect("/home");
}
