import { v } from "convex/values";
import { recordAutomation, recordResultValidator } from "./automation";
import { internalMutation, internalQuery } from "./_generated/server";
import { addInboxNotification } from "./inbox";
import { daysBetween } from "./lib/dates";

const BATCH_LIMIT = 100;

export const reminderKey = (loanId: string, date: string) => `overdue:${loanId}:${date}`;

// Approved loans past their end date that have not been successfully reminded today.
export const overdueFor = internalQuery({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_endDate", (q) => q.eq("status", "approved").lt("endDate", today))
      .take(BATCH_LIMIT);

    const items = [];
    for (const loan of loans) {
      const idempotencyKey = reminderKey(loan._id, today);
      const log = await ctx.db
        .query("automationLogs")
        .withIndex("by_idempotency_key", (q) => q.eq("idempotencyKey", idempotencyKey))
        .unique();
      if (log?.status === "sent") continue;
      const [borrower, tool] = await Promise.all([ctx.db.get(loan.borrowerId), ctx.db.get(loan.toolId)]);
      if (!borrower?.email) continue;
      items.push({
        loanId: loan._id,
        idempotencyKey,
        borrower: { name: borrower.name, email: borrower.email },
        toolName: tool?.name ?? "a borrowed tool",
        endDate: loan.endDate,
        daysOverdue: daysBetween(loan.endDate, today),
      });
    }
    return items;
  },
});

export const recordFromN8n = internalMutation({
  args: { loanId: v.string(), idempotencyKey: v.string(), status: v.union(v.literal("sent"), v.literal("failed")) },
  returns: v.union(v.object({ result: recordResultValidator }), v.object({ error: v.string() })),
  handler: async (ctx, { loanId, idempotencyKey, status }) => {
    const id = ctx.db.normalizeId("loans", loanId);
    if (!id) return { error: "unknown loan" };
    if (!new RegExp(`^overdue:${loanId}:\\d{4}-\\d{2}-\\d{2}$`).test(idempotencyKey)) {
      return { error: "idempotencyKey does not match loan" };
    }
    const loan = await ctx.db.get(id);
    if (!loan) return { error: "unknown loan" };
    const result = await recordAutomation(ctx, {
      loanId: id,
      eventType: "overdue_reminder",
      status,
      idempotencyKey,
      summary: status === "sent" ? "Overdue reminder sent" : "Overdue reminder failed",
    });
    if (status === "sent" && result !== "duplicate_ignored") await addInboxNotification(ctx, loan, "overdue");
    return { result };
  },
});
