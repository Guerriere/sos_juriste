import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { EspaceProClient } from "@/components/pro/EspaceProClient";

export default function EspaceProPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-[1320px] space-y-4 px-4 py-6 sm:px-6 lg:px-8">
          <Skeleton variant="title" delayMs={0} />
          <Skeleton variant="card" delayMs={0} />
        </div>
      }
    >
      <EspaceProClient />
    </Suspense>
  );
}
