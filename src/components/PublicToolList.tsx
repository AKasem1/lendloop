"use client";

import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { CATEGORY_LABELS } from "@/lib/labels";

export function PublicToolList() {
  const tools = useQuery(api.tools.listPublic, {});

  if (tools === undefined) {
    return (
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="h-16 animate-pulse rounded-xl bg-zinc-200/60" />
        ))}
      </ul>
    );
  }

  if (tools.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500">
        No tools listed yet. Be the first neighbor to lend one.
      </p>
    );
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool) => (
        <li
          key={tool._id}
          className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-4 py-3"
        >
          <span className="font-medium">{tool.name}</span>
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs text-emerald-800">
            {CATEGORY_LABELS[tool.category]}
          </span>
        </li>
      ))}
    </ul>
  );
}
