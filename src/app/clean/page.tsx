import { redirect } from "next/navigation";
import { cleanCompatibilityPath } from "@/lib/transcript/workspace-navigation";

export const instant = false;

export default async function CleanPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  redirect(cleanCompatibilityPath(await searchParams));
}
