import { redirect } from "next/navigation";

export default function SourcesPage() {
  redirect("/home?notice=sources-require-study");
}
