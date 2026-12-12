import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { appError, getUserByClerkId, requireAdmin, requireIdentity, roleFromIdentity } from "./lib/auth";

const ADMIN_LIST_LIMIT = 200;

export const syncCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await requireIdentity(ctx);
    const profile = {
      name: identity.name ?? identity.nickname ?? identity.email ?? "Neighbor",
      email: identity.email,
      role: roleFromIdentity(identity),
    };
    const existing = await getUserByClerkId(ctx, identity.subject);
    if (existing) {
      await ctx.db.patch(existing._id, profile);
      return existing._id;
    }
    return await ctx.db.insert("users", {
      clerkId: identity.subject,
      isTrustedLender: false,
      ...profile,
    });
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const user = await getUserByClerkId(ctx, identity.subject);
    if (!user) return null;
    return {
      _id: user._id,
      name: user.name,
      role: roleFromIdentity(identity),
      isTrustedLender: user.isTrustedLender,
    };
  },
});

// Two indexed reads instead of one tool query per user: lenders with listings, plus trusted lenders.
export const listLendersAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const [withTools, trusted] = await Promise.all([
      ctx.db
        .query("users")
        .withIndex("by_toolCount", (q) => q.gt("toolCount", 0))
        .order("desc")
        .take(ADMIN_LIST_LIMIT),
      ctx.db
        .query("users")
        .withIndex("by_trusted", (q) => q.eq("isTrustedLender", true))
        .take(ADMIN_LIST_LIMIT),
    ]);
    const unique = new Map([...withTools, ...trusted].map((user) => [user._id, user]));
    return [...unique.values()].map((user) => ({
      _id: user._id,
      name: user.name,
      isTrustedLender: user.isTrustedLender,
      toolCount: user.toolCount ?? 0,
    }));
  },
});

// One-off migration: `npx convex run users:backfillToolCounts` after deploying the toolCount field.
export const backfillToolCounts = internalMutation({
  args: {},
  handler: async (ctx) => {
    const counts = new Map<string, number>();
    for await (const tool of ctx.db.query("tools")) {
      counts.set(tool.ownerId, (counts.get(tool.ownerId) ?? 0) + 1);
    }
    let updated = 0;
    for await (const user of ctx.db.query("users")) {
      const toolCount = counts.get(user._id) ?? 0;
      if (user.toolCount !== toolCount) {
        await ctx.db.patch(user._id, { toolCount });
        updated++;
      }
    }
    return `updated ${updated} users`;
  },
});

export const toggleTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    const user = await ctx.db.get(userId);
    if (!user) throw appError("NOT_FOUND", "User not found.");
    await ctx.db.patch(userId, { isTrustedLender: trusted });
  },
});
