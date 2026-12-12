"use client";

import { useMutation, useQuery } from "convex/react";
import { Star } from "lucide-react";
import { useState, type ReactNode } from "react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import type { LoanStatus } from "../../../../convex/lib/validators";
import { LoanActions } from "@/components/LoanActions";
import { Badge, Button, EmptyState, ListSkeleton, PageHeader } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { formatRange, isOverdue, timeAgo } from "@/lib/format";
import { CATEGORY_LABELS } from "@/lib/labels";

const STATUS_TONE: Record<LoanStatus, "sun" | "leaf" | "red" | "zinc"> = {
  pending: "sun",
  approved: "leaf",
  declined: "red",
  returned: "zinc",
};

export function AdminView() {
  const me = useQuery(api.users.me, {});
  if (me === undefined) return <ListSkeleton rows={3} />;
  if (me?.role !== "admin") return <EmptyState>This page is for admins only.</EmptyState>;
  return (
    <>
      <PageHeader title="Admin Panel" description="Oversee every loan, listing and lender in the neighborhood." />
      <div className="grid gap-8">
        <AllLoans />
        <AutomationFeed />
        <div className="grid gap-8 lg:grid-cols-2">
          <Lenders />
          <Listings />
        </div>
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white shadow-sm">
      <h2 className="border-b border-zinc-200 px-4 py-3 font-medium text-forest-900">{title}</h2>
      {children}
    </section>
  );
}

function AllLoans() {
  const loans = useQuery(api.loans.listAllAdmin, {});
  return (
    <Section title={`All loans${loans ? ` (${loans.length})` : ""}`}>
      {loans === undefined ? (
        <p className="p-4 text-sm text-zinc-500">Loading…</p>
      ) : loans.length === 0 ? (
        <p className="p-4 text-sm text-zinc-500">No loans yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-cream-50 text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                {["Tool", "Lender", "Borrower", "Dates", "Status", ""].map((h) => (
                  <th key={h} className="px-4 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loans.map((loan) => (
                <tr key={loan._id}>
                  <td className="px-4 py-3 font-medium">{loan.toolName}</td>
                  <td className="px-4 py-3">{loan.lenderName}</td>
                  <td className="px-4 py-3">{loan.borrowerName}</td>
                  <td className="whitespace-nowrap px-4 py-3">{formatRange(loan.startDate, loan.endDate)}</td>
                  <td className="px-4 py-3">
                    <span className="flex flex-wrap gap-1">
                      <Badge tone={STATUS_TONE[loan.status]}>{loan.status}</Badge>
                      {isOverdue(loan.status, loan.endDate) && <Badge tone="red">overdue</Badge>}
                    </span>
                  </td>
                  <td className="w-44 px-4 py-2">
                    {loan.status === "approved" && <LoanActions loanId={loan._id} status={loan.status} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

const EVENT_LABELS = { request_notification: "Request notification", overdue_reminder: "Overdue reminder" };

function AutomationFeed() {
  const feed = useQuery(api.automation.recentAdmin, {});
  const failed = feed?.filter((f) => f.status === "failed").length ?? 0;
  return (
    <Section title={`Automation activity (n8n)${failed ? ` · ${failed} failed` : ""}`}>
      {feed === undefined ? (
        <p className="p-4 text-sm text-zinc-500">Loading…</p>
      ) : feed.length === 0 ? (
        <p className="p-4 text-sm text-zinc-500">No automation runs yet.</p>
      ) : (
        <ul className="max-h-80 divide-y divide-zinc-100 overflow-y-auto">
          {feed.map((run) => (
            <li key={run._id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="truncate">
                  <span className="font-medium">{EVENT_LABELS[run.eventType]}</span>
                  <span className="text-zinc-500"> · {run.toolName}</span>
                </p>
                <p className="truncate text-xs text-zinc-500">
                  {run.summary} · {timeAgo(run.createdAt)}
                </p>
              </div>
              <Badge tone={run.status === "sent" ? "leaf" : "red"}>{run.status}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Lenders() {
  const lenders = useQuery(api.users.listLendersAdmin, {});
  const toggle = useMutation(api.users.toggleTrustedLender);
  const [error, setError] = useState<string | null>(null);

  async function onToggle(userId: Id<"users">, trusted: boolean) {
    setError(null);
    try {
      await toggle({ userId, trusted });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Section title="Lenders">
      {error && <p className="px-4 pt-3 text-sm text-red-600">{error}</p>}
      {lenders === undefined ? (
        <p className="p-4 text-sm text-zinc-500">Loading…</p>
      ) : lenders.length === 0 ? (
        <p className="p-4 text-sm text-zinc-500">No lenders yet.</p>
      ) : (
        <ul className="divide-y divide-zinc-100">
          {lenders.map((lender) => (
            <li key={lender._id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <div>
                <p className="flex items-center gap-1.5 font-medium">
                  {lender.name}
                  {lender.isTrustedLender && <Star className="h-4 w-4 fill-sun-500 text-sun-500" aria-label="Trusted Lender" />}
                </p>
                <p className="text-zinc-500">
                  {lender.toolCount} {lender.toolCount === 1 ? "listing" : "listings"}
                </p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-zinc-600">
                Trusted Lender
                <input
                  type="checkbox"
                  role="switch"
                  checked={lender.isTrustedLender}
                  onChange={(e) => onToggle(lender._id, e.target.checked)}
                  className="h-4 w-4 accent-forest-800"
                />
              </label>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Listings() {
  const tools = useQuery(api.tools.listAll, {});
  const remove = useMutation(api.tools.remove);
  const [error, setError] = useState<string | null>(null);

  async function onRemove(toolId: Id<"tools">, name: string) {
    if (!window.confirm(`Remove "${name}" for everyone? Pending requests for it will be declined.`)) return;
    setError(null);
    try {
      await remove({ toolId });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Section title="All listings">
      {error && <p className="px-4 pt-3 text-sm text-red-600">{error}</p>}
      {tools === undefined ? (
        <p className="p-4 text-sm text-zinc-500">Loading…</p>
      ) : tools.length === 0 ? (
        <p className="p-4 text-sm text-zinc-500">No listings.</p>
      ) : (
        <ul className="divide-y divide-zinc-100">
          {tools.map((tool) => (
            <li key={tool._id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium">{tool.name}</p>
                <p className="text-zinc-500">
                  {CATEGORY_LABELS[tool.category]} · {tool.isMine ? "You" : tool.ownerName}
                </p>
              </div>
              <Button variant="danger" onClick={() => onRemove(tool._id, tool.name)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
