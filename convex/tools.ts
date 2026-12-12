import { v } from "convex/values";
import { query } from "./_generated/server";
import { categoryValidator } from "./lib/validators";

const PUBLIC_LIMIT = 100;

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
