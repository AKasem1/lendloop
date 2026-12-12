import { internalMutation } from "./_generated/server";
import type { Category, Condition } from "./lib/validators";

const DEMO_TOOLS: { name: string; category: Category; condition: Condition; description: string }[] = [
  { name: "DeWalt 20V Cordless Drill", category: "power_tools", condition: "good", description: "Two batteries and a bit set." },
  { name: "Honda Gas Lawn Mower", category: "garden", condition: "good", description: "Self-propelled, 21 inch deck." },
  { name: "Coleman 4-Person Tent", category: "camping", condition: "good", description: "Waterproof, sets up in 10 minutes." },
  { name: "Compound Miter Saw", category: "power_tools", condition: "fair", description: "10 inch blade, laser guide." },
  { name: "KitchenAid Stand Mixer", category: "kitchen", condition: "new", description: "With dough hook and whisk." },
  { name: "Extension Ladder", category: "garden", condition: "fair", description: "6 m aluminium." },
];

// Dev-only demo data: `npx convex run seed:demo`. Internal, so clients cannot call it.
export const demo = internalMutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", "seed_demo_neighbor"))
      .unique();
    const ownerId =
      existing?._id ??
      (await ctx.db.insert("users", {
        clerkId: "seed_demo_neighbor",
        name: "Demo Neighbor",
        role: "user",
        isTrustedLender: true,
      }));
    const old = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
      .collect();
    for (const tool of old) await ctx.db.delete(tool._id);
    for (const tool of DEMO_TOOLS) await ctx.db.insert("tools", { ...tool, ownerId, isAvailable: true });
    return `seeded ${DEMO_TOOLS.length} tools`;
  },
});

// Dev-only: Demo Neighbor requests every other user's available tools, to exercise Incoming Requests.
export const demoRequests = internalMutation({
  args: {},
  handler: async (ctx) => {
    const demo = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", "seed_demo_neighbor"))
      .unique();
    if (!demo) return "run seed:demo first";
    const start = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const end = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_available", (q) => q.eq("isAvailable", true))
      .take(100);
    let created = 0;
    for (const tool of tools.filter((t) => t.ownerId !== demo._id)) {
      const existing = await ctx.db
        .query("loans")
        .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", "pending"))
        .take(100);
      if (existing.some((loan) => loan.borrowerId === demo._id)) continue;
      await ctx.db.insert("loans", {
        toolId: tool._id,
        lenderId: tool.ownerId,
        borrowerId: demo._id,
        startDate: start,
        endDate: end,
        status: "pending",
      });
      created++;
    }
    return `created ${created} requests`;
  },
});
