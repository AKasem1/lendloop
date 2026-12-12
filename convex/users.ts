import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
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

export const listLendersAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").order("desc").take(ADMIN_LIST_LIMIT);
    const rows = await Promise.all(
      users.map(async (user) => {
        const tools = await ctx.db
          .query("tools")
          .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
          .take(ADMIN_LIST_LIMIT);
        return { _id: user._id, name: user.name, isTrustedLender: user.isTrustedLender, toolCount: tools.length };
      }),
    );
    return rows.filter((row) => row.toolCount > 0 || row.isTrustedLender);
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
