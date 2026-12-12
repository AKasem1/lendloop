import { v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalQuery, type MutationCtx } from "./_generated/server";
import { addInboxNotification } from "./inbox";
import { signRequest } from "./lib/hmac";

export const loanEventValidator = v.union(
  v.literal("loan.requested"),
  v.literal("loan.approved"),
  v.literal("loan.declined"),
  v.literal("loan.returned"),
);
export type LoanEvent = Infer<typeof loanEventValidator>;

// Delay before each attempt; the last entry is the final try.
const RETRY_DELAYS_MS = [0, 10_000, 60_000, 300_000];

// One entry point per loan event: in-app notification now, email via n8n once the transaction commits.
export async function emitLoanEvent(ctx: MutationCtx, loanId: Id<"loans">, event: LoanEvent) {
  const loan = await ctx.db.get(loanId);
  if (!loan) return;
  await addInboxNotification(ctx, loan, event.replace("loan.", "") as "requested" | "approved" | "declined" | "returned");
  // Snapshot the name now: the tool may be deleted in this same transaction (listing removal).
  const toolName = (await ctx.db.get(loan.toolId))?.name ?? "a tool";
  await ctx.scheduler.runAfter(0, internal.notifications.deliver, { loanId, event, toolName, attempt: 0 });
}

// Only what the email needs: recipient name/email, the other party's name, tool name and dates.
export const payloadFor = internalQuery({
  args: { loanId: v.id("loans"), event: loanEventValidator, toolName: v.string() },
  handler: async (ctx, { loanId, event, toolName }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) return null;
    const toLender = event === "loan.requested";
    const [recipient, other] = await Promise.all([
      ctx.db.get(toLender ? loan.lenderId : loan.borrowerId),
      ctx.db.get(toLender ? loan.borrowerId : loan.lenderId),
    ]);
    if (!recipient?.email) return null;
    return {
      eventId: `${event}:${loanId}`,
      event,
      occurredAt: new Date().toISOString(),
      recipient: { name: recipient.name, email: recipient.email },
      otherPartyName: other?.name ?? "A neighbor",
      toolName,
      startDate: loan.startDate,
      endDate: loan.endDate,
    };
  },
});

const EMAIL_LABELS: Record<LoanEvent, string> = {
  "loan.requested": "Request email",
  "loan.approved": "Approval email",
  "loan.declined": "Decline email",
  "loan.returned": "Return email",
};

export const deliver = internalAction({
  args: { loanId: v.id("loans"), event: loanEventValidator, toolName: v.string(), attempt: v.number() },
  handler: async (ctx, { loanId, event, toolName, attempt }) => {
    const idempotencyKey = `notify:${event}:${loanId}`;
    const log = (status: "sent" | "failed", summary: string) =>
      ctx.runMutation(internal.automation.record, {
        loanId,
        eventType: "request_notification",
        status,
        idempotencyKey,
        summary,
      });

    const url = process.env.N8N_WEBHOOK_URL;
    const secret = process.env.LENDLOOP_WEBHOOK_SECRET;
    if (!url || !secret) {
      await log("failed", "Notification skipped: n8n is not configured");
      return;
    }
    const payload = await ctx.runQuery(internal.notifications.payloadFor, { loanId, event, toolName });
    if (!payload) {
      await log("failed", "Notification skipped: recipient has no email");
      return;
    }

    const body = JSON.stringify(payload);
    let error: string;
    try {
      const headers = await signRequest(secret, { method: "POST", path: new URL(url).pathname, body });
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-lendloop-event-id": payload.eventId, ...headers },
        body,
      });
      if (response.ok) {
        await log("sent", `${EMAIL_LABELS[event]} sent to ${event === "loan.requested" ? "lender" : "borrower"}`);
        return;
      }
      error = `HTTP ${response.status}`;
    } catch (err) {
      error = err instanceof Error ? err.message : "network error";
    }

    const next = attempt + 1;
    if (next < RETRY_DELAYS_MS.length) {
      console.warn(`n8n delivery ${idempotencyKey} attempt ${next} failed (${error}); retrying`);
      await ctx.scheduler.runAfter(RETRY_DELAYS_MS[next], internal.notifications.deliver, {
        loanId,
        event,
        toolName,
        attempt: next,
      });
      return;
    }
    console.error(`n8n delivery ${idempotencyKey} failed after ${next} attempts: ${error}`);
    await log("failed", `${EMAIL_LABELS[event]} failed after ${next} attempts`);
  },
});
