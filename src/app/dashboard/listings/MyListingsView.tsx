"use client";

import { useMutation, useQuery } from "convex/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { api } from "../../../../convex/_generated/api";
import type { Doc } from "../../../../convex/_generated/dataModel";
import { ToolCard } from "@/components/ToolCard";
import { ToolFormDialog } from "@/components/ToolFormDialog";
import { Button, EmptyState, ListSkeleton, PageHeader } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { CONDITION_LABELS } from "@/lib/labels";

export function MyListingsView() {
  const tools = useQuery(api.tools.listMine, {});
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Doc<"tools"> | null>(null);

  return (
    <>
      <PageHeader
        title="My Listings"
        description="Tools you're willing to lend."
        action={
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" aria-hidden /> List a Tool
          </Button>
        }
      />
      {tools === undefined ? (
        <ListSkeleton />
      ) : tools.length === 0 ? (
        <EmptyState>You haven&apos;t listed anything yet.</EmptyState>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((tool) => (
            <ListingCard key={tool._id} tool={tool} onEdit={() => setEditing(tool)} />
          ))}
        </ul>
      )}

      <ToolFormDialog
        open={creating}
        title="List a tool"
        submitLabel="List tool"
        onSubmit={create}
        onClose={() => setCreating(false)}
      />
      <ToolFormDialog
        open={editing !== null}
        title="Edit listing"
        submitLabel="Save changes"
        initial={
          editing
            ? { name: editing.name, category: editing.category, condition: editing.condition, description: editing.description }
            : undefined
        }
        onSubmit={(input) => update({ toolId: editing!._id, ...input })}
        onClose={() => setEditing(null)}
      />
    </>
  );
}

function ListingCard({ tool, onEdit }: { tool: Doc<"tools">; onEdit: () => void }) {
  const remove = useMutation(api.tools.remove);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    if (!window.confirm(`Delete "${tool.name}"? Pending requests for it will be declined.`)) return;
    setError(null);
    try {
      await remove({ toolId: tool._id });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <ToolCard
      name={tool.name}
      category={tool.category}
      isAvailable={tool.isAvailable}
      meta={
        <>
          <p>{tool.description || "No description."}</p>
          <p className="mt-1 text-xs text-zinc-500">{CONDITION_LABELS[tool.condition]} condition</p>
          {error && <p className="mt-2 text-red-600">{error}</p>}
        </>
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={onEdit}>
          Edit
        </Button>
        <Button variant="danger" onClick={handleDelete}>
          Delete
        </Button>
      </div>
    </ToolCard>
  );
}
