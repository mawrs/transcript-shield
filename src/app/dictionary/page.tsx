import { Suspense } from "react";
import { SetupPageClient } from "@/components/library/setup-page-client";
import { LOCAL_USER } from "@/lib/local-user";

export default function DictionaryPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-background-soft flex h-dvh items-center justify-center">
          <p className="text-body-sm text-text-secondary">Loading setup…</p>
        </div>
      }
    >
      <SetupPageClient user={LOCAL_USER} section="dictionary" />
    </Suspense>
  );
}
