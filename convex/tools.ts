import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { adjustToolCount, appError, isAdmin, requireUser } from "./lib/auth";
import { categoryValidator, conditionValidator } from "./lib/validators";
import { emitLoanEvent } from "./notifications";

const PUBLIC_LIMIT = 100;
const LIST_LIMIT = 200;

const toolFields = {
  name: v.string(),
  category: categoryValidator,
  condition: conditionValidator,
  description: v.string(),
};

function cleanToolInput(input: { name: string; description: string }) {
  const name = input.name.trim();
  const description = input.description.trim();
  if (name.length < 2 || name.length > 80) throw appError("INVALID", "Name must be 2–80 characters.");
  if (description.length > 500) throw appError("INVALID", "Description must be at most 500 characters.");
  return { name, description };
}

async function getToolOrThrow(ctx: QueryCtx, toolId: Id<"tools">) {
  const tool = await ctx.db.get(toolId);
  if (!tool) throw appError("NOT_FOUND", "Tool not found.");
  return tool;
}

// Public, unauthenticated: the return validator guarantees no owner or description fields leak.
export const listPublic = query({
  args: {},
  returns: v.array(v.object({ _id: v.id("tools"), name: v.string(), category: categoryValidator })),
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_available", (q) => q.eq("isAvailable", true))
      .order("desc")
      .take(PUBLIC_LIMIT);
    return tools.map(({ _id, name, category }) => ({ _id, name, category }));
  },
});

export const listAll = query({
  args: { category: v.optional(categoryValidator) },
  handler: async (ctx, { category }) => {
    const me = await requireUser(ctx);
    const tools = category
      ? await ctx.db
          .query("tools")
          .withIndex("by_category", (q) => q.eq("category", category))
          .order("desc")
          .take(LIST_LIMIT)
      : await ctx.db.query("tools").order("desc").take(LIST_LIMIT);

    const owners = new Map<Id<"users">, Doc<"users"> | null>();
    for (const id of new Set(tools.map((t) => t.ownerId))) owners.set(id, await ctx.db.get(id));

    const myPending = new Set(
      (
        await ctx.db
          .query("loans")
          .withIndex("by_borrower", (q) => q.eq("borrowerId", me._id))
          .order("desc")
          .take(LIST_LIMIT)
      )
        .filter((loan) => loan.status === "pending")
        .map((loan) => loan.toolId),
    );
    const returnsOn = new Map<Id<"tools">, string>();
    for (const tool of tools.filter((t) => !t.isAvailable)) {
      const loan = await ctx.db
        .query("loans")
        .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", "approved"))
        .first();
      if (loan) returnsOn.set(tool._id, loan.endDate);
    }

    // Only the owner's display name and badge are exposed, never their id or email.
    return tools.map((tool) => {
      const owner = owners.get(tool.ownerId);
      return {
        _id: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        isAvailable: tool.isAvailable,
        isMine: tool.ownerId === me._id,
        ownerName: owner?.name ?? "Former neighbor",
        ownerTrusted: owner?.isTrustedLender ?? false,
        returnsOn: returnsOn.get(tool._id) ?? null,
        myPendingRequest: myPending.has(tool._id),
      };
    });
  },
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    return await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", me._id))
      .order("desc")
      .take(LIST_LIMIT);
  },
});

export const create = mutation({
  args: toolFields,
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const toolId = await ctx.db.insert("tools", {
      ...args,
      ...cleanToolInput(args),
      ownerId: me._id,
      isAvailable: true,
    });
    await adjustToolCount(ctx, me._id, 1);
    return toolId;
  },
});

export const update = mutation({
  args: { toolId: v.id("tools"), ...toolFields },
  handler: async (ctx, { toolId, ...args }) => {
    const me = await requireUser(ctx);
    const tool = await getToolOrThrow(ctx, toolId);
    if (tool.ownerId !== me._id) throw appError("FORBIDDEN", "You can only edit your own listings.");
    await ctx.db.patch(toolId, { ...args, ...cleanToolInput(args) });
  },
});

export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const me = await requireUser(ctx);
    const tool = await getToolOrThrow(ctx, toolId);
    if (tool.ownerId !== me._id && !isAdmin(me)) {
      throw appError("FORBIDDEN", "You can only delete your own listings.");
    }
    const onLoan = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
      .first();
    if (onLoan) throw appError("CONFLICT", "This tool is currently lent out. Mark it returned first.");

    const pending = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "pending"))
      .take(LIST_LIMIT);
    for (const loan of pending) {
      await ctx.db.patch(loan._id, { status: "declined" });
      await emitLoanEvent(ctx, loan._id, "loan.declined");
    }
    await ctx.db.delete(toolId);
    await adjustToolCount(ctx, tool.ownerId, -1);
  },
});
