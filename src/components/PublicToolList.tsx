"use client";

import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { CATEGORY_LABELS } from "@/lib/labels";

export function PublicToolList() {
  const tools = useQuery(api.tools.listPublic, {});

  if (tools === undefined) {
    return (
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="h-[74px] animate-pulse rounded-lg bg-zinc-200/60" />
        ))}
      </ul>
    );
  }

  if (tools.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500">
        No tools listed yet. Be the first neighbor to lend one.
      </p>
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool) => (
        <li key={tool._id} className="rounded-lg border border-zinc-200 bg-white px-5 py-3.5 shadow-sm">
          <p className="text-lg font-medium text-charcoal-800">{tool.name}</p>
          <p className="text-sm text-zinc-500">• {CATEGORY_LABELS[tool.category]}</p>
        </li>
      ))}
    </ul>
  );
}
