import { internalMutation } from "./_generated/server";
import type { Category, Condition } from "./lib/validators";

const DEMO_TOOLS: { name: string; category: Category; condition: Condition; description: string }[] = [
  { name: "Cordless drill", category: "power_tools", condition: "good", description: "18V, two batteries." },
  { name: "Extension ladder", category: "hand_tools", condition: "fair", description: "6 m aluminium." },
  { name: "Hedge trimmer", category: "garden", condition: "good", description: "Electric, 55 cm blade." },
  { name: "Stand mixer", category: "kitchen", condition: "new", description: "With dough hook." },
  { name: "4-person tent", category: "camping", condition: "good", description: "Waterproof, easy setup." },
  { name: "Pressure washer", category: "cleaning", condition: "worn", description: "Works, a bit loud." },
];

// Dev-only demo data: `npx convex run seed:demo`. Internal, so clients cannot call it.
export const demo = internalMutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", "seed_demo_neighbor"))
      .unique();
    if (existing) return "already seeded";
    const ownerId = await ctx.db.insert("users", {
      clerkId: "seed_demo_neighbor",
      name: "Demo Neighbor",
      role: "user",
      isTrustedLender: true,
    });
    for (const tool of DEMO_TOOLS) await ctx.db.insert("tools", { ...tool, ownerId, isAvailable: true });
    return `seeded ${DEMO_TOOLS.length} tools`;
  },
});
