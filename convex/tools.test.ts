import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";
import { drill, setup, signUp } from "./test.helpers";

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

describe("tools CRUD and RBAC", () => {
  it("rejects signed-out callers", async () => {
    const t = setup();
    await expect(t.mutation(api.tools.create, drill)).rejects.toThrow(/sign in/i);
    await expect(t.query(api.tools.listAll, {})).rejects.toThrow(/sign in/i);
  });

  it("lets an owner create, edit and delete their own tool", async () => {
    const t = setup();
    const alice = await signUp(t, "alice");
    const id = await alice.as.mutation(api.tools.create, drill);
    await alice.as.mutation(api.tools.update, { toolId: id, ...drill, name: "Hammer drill" });
    expect((await alice.as.query(api.tools.listMine, {}))[0]).toMatchObject({ name: "Hammer drill" });
    await alice.as.mutation(api.tools.remove, { toolId: id });
    expect(await alice.as.query(api.tools.listMine, {})).toEqual([]);
  });

  it("forbids another user from editing or deleting someone else's tool", async () => {
    const t = setup();
    const alice = await signUp(t, "alice");
    const bob = await signUp(t, "bob");
    const id = await alice.as.mutation(api.tools.create, drill);
    await expect(bob.as.mutation(api.tools.update, { toolId: id, ...drill })).rejects.toThrow(/own/i);
    await expect(bob.as.mutation(api.tools.remove, { toolId: id })).rejects.toThrow(/own/i);
  });

  it("lets an admin remove any listing but not edit it", async () => {
    const t = setup();
    const alice = await signUp(t, "alice");
    const admin = await signUp(t, "root", "admin");
    const id = await alice.as.mutation(api.tools.create, drill);
    await expect(admin.as.mutation(api.tools.update, { toolId: id, ...drill })).rejects.toThrow(/own/i);
    await admin.as.mutation(api.tools.remove, { toolId: id });
    expect(await alice.as.query(api.tools.listMine, {})).toEqual([]);
  });

  it("validates input lengths", async () => {
    const t = setup();
    const alice = await signUp(t, "alice");
    await expect(alice.as.mutation(api.tools.create, { ...drill, name: " " })).rejects.toThrow(/name/i);
    await expect(
      alice.as.mutation(api.tools.create, { ...drill, description: "x".repeat(501) }),
    ).rejects.toThrow(/description/i);
  });

  it("lists all tools with availability, filterable by category, without owner contact data", async () => {
    const t = setup();
    const alice = await signUp(t, "alice");
    const bob = await signUp(t, "bob");
    await alice.as.mutation(api.tools.create, drill);
    await alice.as.mutation(api.tools.create, { ...drill, name: "Tent", category: "camping" });
    const all = await bob.as.query(api.tools.listAll, {});
    expect(all).toHaveLength(2);
    expect(all[0]).toMatchObject({ isAvailable: true, isMine: false, ownerName: "alice", ownerTrusted: false });
    expect(all[0]).not.toHaveProperty("ownerId");
    const camping = await bob.as.query(api.tools.listAll, { category: "camping" });
    expect(camping.map((x) => x.name)).toEqual(["Tent"]);
  });
});
