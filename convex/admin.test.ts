import { describe, expect, it } from "vitest";
import { api, internal } from "./_generated/api";
import { drill, setup, signUp } from "./test.helpers";

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function world() {
  const t = setup();
  const admin = await signUp(t, "root", "admin");
  const lender = await signUp(t, "lena");
  const borrower = await signUp(t, "bo");
  const toolId = await lender.as.mutation(api.tools.create, drill);
  await borrower.as.mutation(api.loans.requestBorrow, { toolId, startDate: day(1), endDate: day(2) });
  return { t, admin, lender, borrower, toolId };
}

describe("admin-only functions", () => {
  it("blocks regular users at the Convex layer", async () => {
    const { lender, borrower } = await world();
    await expect(borrower.as.query(api.loans.listAllAdmin, {})).rejects.toThrow(/admins only/i);
    await expect(borrower.as.query(api.users.listLendersAdmin, {})).rejects.toThrow(/admins only/i);
    await expect(
      borrower.as.mutation(api.users.toggleTrustedLender, { userId: lender.userId, trusted: true }),
    ).rejects.toThrow(/admins only/i);
  });

  it("lets an admin view all loans with party names", async () => {
    const { admin } = await world();
    const loans = await admin.as.query(api.loans.listAllAdmin, {});
    expect(loans).toHaveLength(1);
    expect(loans[0]).toMatchObject({ toolName: drill.name, lenderName: "lena", borrowerName: "bo", status: "pending" });
  });

  it("lets an admin mark a lender as trusted, shown on their tools", async () => {
    const { admin, lender, borrower } = await world();
    await admin.as.mutation(api.users.toggleTrustedLender, { userId: lender.userId, trusted: true });
    const lenders = await admin.as.query(api.users.listLendersAdmin, {});
    expect(lenders.find((l) => l.name === "lena")).toMatchObject({ isTrustedLender: true, toolCount: 1 });
    expect((await borrower.as.query(api.tools.listAll, {}))[0]).toMatchObject({ ownerTrusted: true });
  });

  it("shows admins a recent automation feed, newest first, and hides it from users", async () => {
    const { t, admin, borrower } = await world();
    const [loan] = await admin.as.query(api.loans.listAllAdmin, {});
    await t.mutation(internal.automation.record, {
      loanId: loan._id, eventType: "request_notification", status: "failed",
      idempotencyKey: `notify:loan.requested:${loan._id}`, summary: "Notification failed after 4 attempts",
    });
    await t.mutation(internal.automation.record, {
      loanId: loan._id, eventType: "overdue_reminder", status: "sent",
      idempotencyKey: `overdue:${loan._id}:${day(0)}`, summary: "Overdue reminder sent",
    });
    const feed = await admin.as.query(api.automation.recentAdmin, {});
    expect(feed.map((f) => f.status)).toEqual(["sent", "failed"]);
    expect(feed[1]).toMatchObject({ toolName: drill.name, summary: "Notification failed after 4 attempts" });
    await expect(borrower.as.query(api.automation.recentAdmin, {})).rejects.toThrow(/admins only/i);
  });

  it("keeps lender tool counts in sync with create and remove", async () => {
    const { admin, lender } = await world();
    const second = await lender.as.mutation(api.tools.create, { ...drill, name: "Tent", category: "camping" });
    const count = async () => (await admin.as.query(api.users.listLendersAdmin, {})).find((l) => l.name === "lena")?.toolCount;
    expect(await count()).toBe(2);
    await lender.as.mutation(api.tools.remove, { toolId: second });
    expect(await count()).toBe(1);
  });

  it("finds lenders beyond the newest 200 users", async () => {
    const { t, admin } = await world();
    await t.run(async (ctx) => {
      for (let i = 0; i < 205; i++) {
        await ctx.db.insert("users", { clerkId: `filler_${i}`, name: `filler ${i}`, role: "user", isTrustedLender: false, toolCount: 0 });
      }
    });
    const names = (await admin.as.query(api.users.listLendersAdmin, {})).map((l) => l.name);
    expect(names).toContain("lena");
    expect(names).not.toContain("filler 0");
  });

  it("backfills tool counts for users created before the counter existed", async () => {
    const { t, admin, lender } = await world();
    await t.run((ctx) => ctx.db.patch(lender.userId, { toolCount: undefined }));
    await t.mutation(internal.users.backfillToolCounts, {});
    const lena = (await admin.as.query(api.users.listLendersAdmin, {})).find((l) => l.name === "lena");
    expect(lena).toMatchObject({ toolCount: 1 });
  });
});
