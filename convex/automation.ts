import { v, type Infer } from "convex/values";
import { internalMutation, query, type MutationCtx } from "./_generated/server";
import { requireAdmin } from "./lib/auth";
import { automationEventValidator } from "./lib/validators";

const recordArgs = {
  loanId: v.id("loans"),
  eventType: automationEventValidator,
  status: v.union(v.literal("sent"), v.literal("failed")),
  idempotencyKey: v.string(),
  summary: v.string(),
};
const recordArgsValidator = v.object(recordArgs);
export const recordResultValidator = v.union(v.literal("created"), v.literal("updated"), v.literal("duplicate_ignored"));
export type RecordResult = Infer<typeof recordResultValidator>;

// Idempotent write-back: one row per idempotencyKey; a later "sent" may upgrade an earlier "failed".
export async function recordAutomation(
  ctx: MutationCtx,
  args: Infer<typeof recordArgsValidator>,
): Promise<RecordResult> {
  const existing = await ctx.db
    .query("automationLogs")
    .withIndex("by_idempotency_key", (q) => q.eq("idempotencyKey", args.idempotencyKey))
    .unique();
  if (!existing) {
    await ctx.db.insert("automationLogs", { ...args, createdAt: Date.now() });
    return "created";
  }
  if (existing.status !== "sent" && args.status === "sent") {
    await ctx.db.patch(existing._id, { status: "sent", summary: args.summary, createdAt: Date.now() });
    return "updated";
  }
  return "duplicate_ignored";
}

export const record = internalMutation({
  args: recordArgs,
  returns: recordResultValidator,
  handler: recordAutomation,
});

// Admin feed of the latest automation runs across all loans.
export const recentAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const logs = await ctx.db.query("automationLogs").order("desc").take(25);
    return await Promise.all(
      logs.map(async (log) => {
        const loan = await ctx.db.get(log.loanId);
        const tool = loan && (await ctx.db.get(loan.toolId));
        return {
          _id: log._id,
          eventType: log.eventType,
          status: log.status,
          summary: log.summary,
          createdAt: log.createdAt,
          toolName: tool?.name ?? "Removed tool",
        };
      }),
    );
  },
});
