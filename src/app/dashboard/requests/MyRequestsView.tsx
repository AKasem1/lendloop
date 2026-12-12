"use client";

import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { LoanCard } from "@/components/LoanCard";
import { EmptyState, ListSkeleton, PageHeader } from "@/components/ui";

export function MyRequestsView() {
  const loans = useQuery(api.loans.listMyRequests, {});
  return (
    <>
      <PageHeader title="My Requests" description="Tools you've asked to borrow." />
      {loans === undefined ? (
        <ListSkeleton rows={3} />
      ) : loans.length === 0 ? (
        <EmptyState>No requests yet. Find something on the All Tools tab.</EmptyState>
      ) : (
        <ul className="grid gap-3">
          {loans.map((loan) => (
            <LoanCard key={loan._id} loan={loan} partyLabel="Lent by" />
          ))}
        </ul>
      )}
    </>
  );
}
