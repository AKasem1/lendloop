"use client";

import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { LoanActions } from "@/components/LoanActions";
import { LoanCard } from "@/components/LoanCard";
import { EmptyState, ListSkeleton, PageHeader } from "@/components/ui";

export function IncomingRequestsView() {
  const loans = useQuery(api.loans.listIncomingRequests, {});
  return (
    <>
      <PageHeader title="Incoming Requests" description="Neighbors asking to borrow your tools." />
      {loans === undefined ? (
        <ListSkeleton rows={3} />
      ) : loans.length === 0 ? (
        <EmptyState>No requests for your tools yet.</EmptyState>
      ) : (
        <ul className="grid gap-3">
          {loans.map((loan) => (
            <LoanCard key={loan._id} loan={loan} partyLabel="Requested by">
              <LoanActions loanId={loan._id} status={loan.status} />
            </LoanCard>
          ))}
        </ul>
      )}
    </>
  );
}
