import { Suspense } from "react";
import { HomeLibraryClient } from "@/components/library/home-library-client";
import { LOCAL_USER } from "@/lib/local-user";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="bg-background-soft flex h-dvh items-center justify-center">
          <p className="text-body-sm text-text-secondary">Loading Home…</p>
        </div>
      }
    >
      <HomeLibraryClient user={LOCAL_USER} />
    </Suspense>
  );
}
