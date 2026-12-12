"use client";

import { Button } from "@/components/ui";
import { errorMessage } from "@/lib/errors";

export default function DashboardError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-xl border border-zinc-200 bg-white p-6 text-center shadow-sm">
      <h2 className="text-lg font-semibold text-forest-900">Something went wrong</h2>
      <p className="mt-2 text-sm text-zinc-600">{errorMessage(error)}</p>
      <Button className="mt-4" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
