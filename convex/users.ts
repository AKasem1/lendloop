import { mutation, query } from "./_generated/server";
import { getUserByClerkId, requireIdentity, roleFromIdentity } from "./lib/auth";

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
