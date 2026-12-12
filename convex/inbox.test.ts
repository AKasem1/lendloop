import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { drill, setup, signUp } from "./test.helpers";

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function world() {
  const t = setup();
  const lender = await signUp(t, "lena");
  const borrower = await signUp(t, "bo");
  const toolId = await lender.as.mutation(api.tools.create, drill);
  const loanId = await borrower.as.mutation(api.loans.requestBorrow, { toolId, startDate: day(1), endDate: day(2) });
  return { t, lender, borrower, toolId, loanId };
}

describe("in-app notifications", () => {
  beforeEach(() => vi.stubEnv("N8N_WEBHOOK_URL", ""));
  afterEach(() => vi.unstubAllEnvs());

  it("notifies the lender of a new request, and only the lender", async () => {
    const { lender, borrower } = await world();
    expect(await lender.as.query(api.inbox.unreadCount, {})).toBe(1);
    expect(await borrower.as.query(api.inbox.unreadCount, {})).toBe(0);
    const [n] = await lender.as.query(api.inbox.listMine, {});
    expect(n).toMatchObject({ kind: "requested", toolName: drill.name, actorName: "bo", read: false });
  });

  it("notifies the borrower when the lender approves, declines or marks returned", async () => {
    const { lender, borrower, loanId } = await world();
    await lender.as.mutation(api.loans.approveLoan, { loanId });
    await lender.as.mutation(api.loans.markReturned, { loanId });
    const kinds = (await borrower.as.query(api.inbox.listMine, {})).map((n) => n.kind);
    expect(kinds).toEqual(["returned", "approved"]);
  });

  it("only lets users mark their own notifications as read", async () => {
    const { lender, borrower } = await world();
    const [n] = await lender.as.query(api.inbox.listMine, {});
    await expect(borrower.as.mutation(api.inbox.markRead, { notificationId: n._id })).rejects.toThrow(/own/i);
    await lender.as.mutation(api.inbox.markRead, { notificationId: n._id });
    expect(await lender.as.query(api.inbox.unreadCount, {})).toBe(0);
  });

  it("marks everything read at once", async () => {
    const { t, lender } = await world();
    const carol = await signUp(t, "carol");
    const toolId = await lender.as.mutation(api.tools.create, { ...drill, name: "Tent", category: "camping" });
    await carol.as.mutation(api.loans.requestBorrow, { toolId, startDate: day(1), endDate: day(1) });
    expect(await lender.as.query(api.inbox.unreadCount, {})).toBe(2);
    await lender.as.mutation(api.inbox.markAllRead, {});
    expect(await lender.as.query(api.inbox.unreadCount, {})).toBe(0);
  });

  it("notifies the borrower once when an overdue reminder is recorded", async () => {
    const { t, lender, borrower, loanId } = await world();
    await lender.as.mutation(api.loans.approveLoan, { loanId });
    const args = { loanId, idempotencyKey: `overdue:${loanId}:${day(0)}`, status: "sent" as const };
    await t.mutation(internal.reminders.recordFromN8n, args);
    await t.mutation(internal.reminders.recordFromN8n, args);
    const overdue = (await borrower.as.query(api.inbox.listMine, {})).filter((n) => n.kind === "overdue");
    expect(overdue).toHaveLength(1);
  });

  it("rejects signed-out callers", async () => {
    const t = setup();
    await expect(t.query(api.inbox.listMine, {})).rejects.toThrow(/sign in/i);
  });
});
