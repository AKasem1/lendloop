"use client";

import { useQuery } from "convex/react";
import { Zap } from "lucide-react";
import Link from "next/link";
import { api } from "../../convex/_generated/api";
import { LoanActions } from "@/components/LoanActions";
import { ToolImage } from "@/components/ToolImage";
import { formatRange, timeAgo } from "@/lib/format";

const PANEL_ITEMS = 3;

export function IncomingPanel() {
  const loans = useQuery(api.loans.listIncomingRequests, {});
  if (!loans) return null;
  const pending = loans.filter((loan) => loan.status === "pending");
  const recentLogs = loans
    .flatMap((loan) => loan.automation.map((log) => ({ ...log, toolName: loan.toolName })))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 3);

  return (
    <aside className="self-start rounded-xl border border-zinc-200 bg-white shadow-sm">
      <div className="p-4">
        <h2 className="text-lg font-medium">
          <Link href="/dashboard/incoming" className="hover:underline">
            Incoming Requests ({pending.length})
          </Link>
        </h2>
        {pending.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">Nothing waiting on you.</p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {pending.slice(0, PANEL_ITEMS).map((loan) => (
              <li key={loan._id} className="rounded-lg border border-zinc-200 p-3">
                <div className="flex gap-3">
                  <ToolImage name={loan.toolName} category={loan.toolCategory} className="h-12 w-14 shrink-0" />
                  <div className="min-w-0 text-sm">
                    <p className="font-medium text-charcoal-800">{loan.toolName}</p>
                    <p className="text-zinc-500">Requested by {loan.otherPartyName}</p>
                    <p className="text-zinc-500">{formatRange(loan.startDate, loan.endDate)}</p>
                  </div>
                </div>
                <div className="mt-3">
                  <LoanActions loanId={loan._id} status={loan.status} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {recentLogs.length > 0 && (
        <div className="border-t border-zinc-200 bg-cream-50/60 p-4 text-sm">
          <p className="font-medium">Recent Automation Logs:</p>
          <ul className="mt-2 grid gap-1.5">
            {recentLogs.map((log) => (
              <li key={`${log.toolName}-${log.createdAt}`} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Zap className="h-4 w-4 text-sun-500" aria-hidden />
                  {log.summary}
                </span>
                <span className="shrink-0 text-zinc-500">{timeAgo(log.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
