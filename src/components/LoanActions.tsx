"use client";

import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Button } from "@/components/ui";
import { errorMessage } from "@/lib/errors";

type Action = "approve" | "decline" | "return";

export function useLoanAction() {
  const approve = useMutation(api.loans.approveLoan);
  const decline = useMutation(api.loans.declineLoan);
  const markReturned = useMutation(api.loans.markReturned);
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(action: Action, loanId: Id<"loans">) {
    setBusy(action);
    setError(null);
    try {
      const fn = { approve, decline, return: markReturned }[action];
      await fn({ loanId });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }
  return { run, busy, error };
}

export function LoanActions({ loanId, status }: { loanId: Id<"loans">; status: string }) {
  const { run, busy, error } = useLoanAction();
  if (status !== "pending" && status !== "approved") return null;
  return (
    <div className="grid gap-2">
      {status === "pending" ? (
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => run("approve", loanId)} disabled={busy !== null}>
            {busy === "approve" ? "Approving…" : "Approve"}
          </Button>
          <Button variant="secondary" onClick={() => run("decline", loanId)} disabled={busy !== null}>
            {busy === "decline" ? "Declining…" : "Decline"}
          </Button>
        </div>
      ) : (
        <Button variant="secondary" onClick={() => run("return", loanId)} disabled={busy !== null}>
          {busy === "return" ? "Saving…" : "Mark Returned"}
        </Button>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
