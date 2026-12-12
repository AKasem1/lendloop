"use client";

import { useMutation, useQuery } from "convex/react";
import { Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Category } from "../../../convex/lib/validators";
import { BorrowDialog, type BorrowTarget } from "@/components/BorrowDialog";
import { CategoryFilter } from "@/components/CategoryFilter";
import { IncomingPanel } from "@/components/IncomingPanel";
import { ToolCard } from "@/components/ToolCard";
import { ToolFormDialog } from "@/components/ToolFormDialog";
import { Button, EmptyState, ListSkeleton } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { CONDITION_LABELS } from "@/lib/labels";

export function AllToolsView() {
  const [category, setCategory] = useState<Category | undefined>();
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [borrowing, setBorrowing] = useState<BorrowTarget | null>(null);
  const tools = useQuery(api.tools.listAll, { category });
  const create = useMutation(api.tools.create);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term ? tools?.filter((t) => t.name.toLowerCase().includes(term)) : tools;
  }, [tools, search]);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <CategoryFilter value={category} onChange={setCategory} />
        </div>
        <label className="relative">
          <span className="sr-only">Search tools</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
            className="h-9 w-52 rounded-md border border-zinc-300 bg-white pl-9 pr-3 text-sm outline-none focus:border-leaf-500 focus:ring-2 focus:ring-leaf-500/20"
          />
        </label>
        <Button onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4" aria-hidden /> List a Tool
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div>
          {visible === undefined ? (
            <ListSkeleton />
          ) : visible.length === 0 ? (
            <EmptyState>{search ? "No tools match your search." : "No tools in this category yet."}</EmptyState>
          ) : (
            <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {visible.map((tool) => (
                <ToolCard
                  key={tool._id}
                  name={tool.name}
                  category={tool.category}
                  isAvailable={tool.isAvailable}
                  trusted={tool.ownerTrusted}
                  meta={
                    <>
                      {tool.returnsOn && <p>Returns {formatDate(tool.returnsOn)}</p>}
                      <p className="line-clamp-2">{tool.description}</p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {CONDITION_LABELS[tool.condition]} condition ·{" "}
                        {tool.isMine ? "Your listing" : `Lent by ${tool.ownerName}`}
                      </p>
                    </>
                  }
                >
                  {!tool.isMine &&
                    (tool.myPendingRequest ? (
                      <Button variant="secondary" disabled className="w-full">
                        Request pending
                      </Button>
                    ) : (
                      <Button
                        variant={tool.isAvailable ? "primary" : "secondary"}
                        className="w-full"
                        onClick={() => setBorrowing(tool)}
                      >
                        {tool.isAvailable ? "Request to Borrow" : "Request for Future Date"}
                      </Button>
                    ))}
                </ToolCard>
              ))}
            </ul>
          )}
        </div>
        <IncomingPanel />
      </div>

      <BorrowDialog tool={borrowing} onClose={() => setBorrowing(null)} />
      <ToolFormDialog
        open={creating}
        title="List a tool"
        submitLabel="List tool"
        onSubmit={create}
        onClose={() => setCreating(false)}
      />
    </>
  );
}
