import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";

const alice = { subject: "user_alice", name: "Alice", email: "alice@example.com" };

describe("users.syncCurrentUser", () => {
  it("rejects unauthenticated callers", async () => {
    const t = convexTest(schema, modules);
    await expect(t.mutation(api.users.syncCurrentUser, {})).rejects.toThrow(/sign in/i);
  });

  it("creates a user row with role 'user' by default", async () => {
    const t = convexTest(schema, modules);
    await t.withIdentity(alice).mutation(api.users.syncCurrentUser, {});
    const me = await t.withIdentity(alice).query(api.users.me, {});
    expect(me).toMatchObject({ name: "Alice", role: "user", isTrustedLender: false });
  });

  it("takes the admin role from the verified Clerk JWT claim", async () => {
    const t = convexTest(schema, modules);
    const asAdmin = t.withIdentity({ ...alice, role: "admin" });
    await asAdmin.mutation(api.users.syncCurrentUser, {});
    expect(await asAdmin.query(api.users.me, {})).toMatchObject({ role: "admin" });
  });

  it("ignores unknown role claims", async () => {
    const t = convexTest(schema, modules);
    const asWeird = t.withIdentity({ ...alice, role: "superuser" });
    await asWeird.mutation(api.users.syncCurrentUser, {});
    expect(await asWeird.query(api.users.me, {})).toMatchObject({ role: "user" });
  });

  it("is idempotent and updates profile fields", async () => {
    const t = convexTest(schema, modules);
    await t.withIdentity(alice).mutation(api.users.syncCurrentUser, {});
    await t.withIdentity({ ...alice, name: "Alice B" }).mutation(api.users.syncCurrentUser, {});
    const rows = await t.run((ctx) => ctx.db.query("users").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("Alice B");
  });
});

describe("users.me", () => {
  it("returns null when signed out", async () => {
    const t = convexTest(schema, modules);
    expect(await t.query(api.users.me, {})).toBeNull();
  });
});
