"use client";

import { Zap } from "lucide-react";
import type { ReactNode } from "react";
import type { Category, LoanStatus } from "../../convex/lib/validators";
import { ToolImage } from "@/components/ToolImage";
import { Badge } from "@/components/ui";
import { formatRange, timeAgo } from "@/lib/format";

export type LoanView = {
  _id: string;
  status: LoanStatus;
  startDate: string;
  endDate: string;
  toolName: string;
  toolCategory: Category;
  otherPartyName: string;
  automation: { eventType: string; status: string; summary: string; createdAt: number }[];
};

const STATUS: Record<LoanStatus, { label: string; tone: "sun" | "leaf" | "zinc" | "red" }> = {
  pending: { label: "Pending", tone: "sun" },
  approved: { label: "Approved", tone: "leaf" },
  declined: { label: "Declined", tone: "red" },
  returned: { label: "Returned", tone: "zinc" },
};

export function LoanCard({ loan, partyLabel, children }: { loan: LoanView; partyLabel: string; children?: ReactNode }) {
  const status = STATUS[loan.status];
  return (
    <li className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
      <div className="flex flex-1 items-center gap-4">
        <div className="flex h-20 w-24 shrink-0 items-center justify-center rounded-lg bg-mint-50">
          <ToolImage name={loan.toolName} category={loan.toolCategory} className="h-16 w-20" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-medium text-charcoal-800">{loan.toolName}</h2>
            <Badge tone={status.tone}>{status.label}</Badge>
          </div>
          <p className="text-sm text-zinc-500">
            {partyLabel} {loan.otherPartyName}
          </p>
          <p className="text-sm text-zinc-500">{formatRange(loan.startDate, loan.endDate)}</p>
          {loan.automation.map((log) => (
            <p key={log.createdAt} className="mt-1 flex items-center gap-1 text-xs text-zinc-500">
              <Zap className="h-3.5 w-3.5 text-sun-500" aria-hidden />
              {log.summary} · {timeAgo(log.createdAt)}
            </p>
          ))}
        </div>
      </div>
      {children && <div className="sm:w-56">{children}</div>}
    </li>
  );
}
