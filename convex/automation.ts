import { v, type Infer } from "convex/values";
import { internalMutation, type MutationCtx } from "./_generated/server";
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
