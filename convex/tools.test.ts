import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";

async function seedTools(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const ownerId = await ctx.db.insert("users", {
      clerkId: "user_owner",
      name: "Owner",
      email: "owner@example.com",
      role: "user",
      isTrustedLender: true,
    });
    const base = { ownerId, condition: "good" as const, description: "Secret notes" };
    await ctx.db.insert("tools", { ...base, name: "Drill", category: "power_tools", isAvailable: true });
    await ctx.db.insert("tools", { ...base, name: "Tent", category: "camping", isAvailable: false });
  });
}

describe("tools.listPublic", () => {
  it("works signed out and returns only name and category of available tools", async () => {
    const t = convexTest(schema, modules);
    await seedTools(t);
    const tools = await t.query(api.tools.listPublic, {});
    expect(tools).toHaveLength(1);
    expect(Object.keys(tools[0]).sort()).toEqual(["_id", "category", "name"]);
    expect(tools[0]).toMatchObject({ name: "Drill", category: "power_tools" });
  });
});
