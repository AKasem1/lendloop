import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { drill, setup, signUp } from "./test.helpers";

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function world() {
  const t = setup();
  const lender = await signUp(t, "lena");
  const borrower = await signUp(t, "bo");
  const toolId = await lender.as.mutation(api.tools.create, drill);
  return { t, lender, borrower, toolId };
}

describe("loans.requestBorrow", () => {
  it("creates a pending request for someone else's tool", async () => {
    const { borrower, toolId } = await world();
    await borrower.as.mutation(api.loans.requestBorrow, { toolId, startDate: day(1), endDate: day(3) });
    const mine = await borrower.as.query(api.loans.listMyRequests, {});
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ status: "pending", toolName: drill.name, otherPartyName: "lena" });
  });

  it("blocks borrowing your own tool", async () => {
    const { lender, toolId } = await world();
    await expect(
      lender.as.mutation(api.loans.requestBorrow, { toolId, startDate: day(1), endDate: day(2) }),
    ).rejects.toThrow(/your own/i);
  });

  it("validates the date range", async () => {
    const { borrower, toolId } = await world();
    const req = (startDate: string, endDate: string) =>
      borrower.as.mutation(api.loans.requestBorrow, { toolId, startDate, endDate });
    await expect(req(day(3), day(1))).rejects.toThrow(/end date/i);
    await expect(req(day(-5), day(1))).rejects.toThrow(/past/i);
    await expect(req("2026-13-45", day(1))).rejects.toThrow(/date/i);
    await expect(req(day(1), day(60))).rejects.toThrow(/30 days/i);
  });

  it("rejects a duplicate pending request and dates overlapping an approved loan", async () => {
    const { t, lender, borrower, toolId } = await world();
    await borrower.as.mutation(api.loans.requestBorrow, { toolId, startDate: day(1), endDate: day(3) });
    await expect(
      borrower.as.mutation(api.loans.requestBorrow, { toolId, startDate: day(5), endDate: day(6) }),
    ).rejects.toThrow(/already/i);

    const [loan] = await lender.as.query(api.loans.listIncomingRequests, {});
    await lender.as.mutation(api.loans.approveLoan, { loanId: loan._id });
    const carol = await signUp(t, "carol");
    await expect(
      carol.as.mutation(api.loans.requestBorrow, { toolId, startDate: day(2), endDate: day(4) }),
    ).rejects.toThrow(/already booked/i);
    await carol.as.mutation(api.loans.requestBorrow, { toolId, startDate: day(5), endDate: day(6) });
  });
});

describe("loans approval flow", () => {
  async function pending() {
    const w = await world();
    const loanId = await w.borrower.as.mutation(api.loans.requestBorrow, {
      toolId: w.toolId,
      startDate: day(0),
      endDate: day(2),
    });
    return { ...w, loanId };
  }

  it("only the lender can approve or decline", async () => {
    const { t, borrower, loanId } = await pending();
    const admin = await signUp(t, "root", "admin");
    await expect(borrower.as.mutation(api.loans.approveLoan, { loanId })).rejects.toThrow(/lender/i);
    await expect(borrower.as.mutation(api.loans.declineLoan, { loanId })).rejects.toThrow(/lender/i);
    await expect(admin.as.mutation(api.loans.approveLoan, { loanId })).rejects.toThrow(/lender/i);
  });

  it("approving marks the tool unavailable; returning makes it available again", async () => {
    const { t, lender, borrower, toolId, loanId } = await pending();
    await lender.as.mutation(api.loans.approveLoan, { loanId });
    expect((await t.run((ctx) => ctx.db.get(toolId)))?.isAvailable).toBe(false);

    await expect(borrower.as.mutation(api.loans.markReturned, { loanId })).rejects.toThrow(/lender/i);
    await lender.as.mutation(api.loans.markReturned, { loanId });
    const loan = await t.run((ctx) => ctx.db.get(loanId));
    expect(loan).toMatchObject({ status: "returned" });
    expect(loan?.returnedAt).toBeTypeOf("number");
    expect((await t.run((ctx) => ctx.db.get(toolId)))?.isAvailable).toBe(true);
  });

  it("admin can mark any loan returned", async () => {
    const { t, lender, loanId } = await pending();
    await lender.as.mutation(api.loans.approveLoan, { loanId });
    const admin = await signUp(t, "root", "admin");
    await admin.as.mutation(api.loans.markReturned, { loanId });
    expect((await t.run((ctx) => ctx.db.get(loanId)))?.status).toBe("returned");
  });

  it("rejects invalid transitions", async () => {
    const { lender, loanId } = await pending();
    await expect(lender.as.mutation(api.loans.markReturned, { loanId })).rejects.toThrow(/approved/i);
    await lender.as.mutation(api.loans.declineLoan, { loanId });
    await expect(lender.as.mutation(api.loans.approveLoan, { loanId })).rejects.toThrow(/pending/i);
  });

  it("cannot approve while the tool is lent to someone else", async () => {
    const { t, lender, toolId, loanId } = await pending();
    const carol = await signUp(t, "carol");
    const later = await carol.as.mutation(api.loans.requestBorrow, { toolId, startDate: day(4), endDate: day(5) });
    await lender.as.mutation(api.loans.approveLoan, { loanId });
    await expect(lender.as.mutation(api.loans.approveLoan, { loanId: later })).rejects.toThrow(/lent out/i);
  });

  it("incoming list shows the borrower's name but never their email", async () => {
    const { lender } = await pending();
    const [incoming] = await lender.as.query(api.loans.listIncomingRequests, {});
    expect(incoming).toMatchObject({ otherPartyName: "bo", status: "pending" });
    expect(JSON.stringify(incoming)).not.toContain("@example.com");
  });
});

describe("loan info on tool cards and nav counts", () => {
  it("shows return date for lent tools and flags the caller's own pending request", async () => {
    const { t, lender, borrower, toolId } = await world();
    const loanId = await borrower.as.mutation(api.loans.requestBorrow, { toolId, startDate: day(0), endDate: day(4) });
    expect((await borrower.as.query(api.tools.listAll, {}))[0]).toMatchObject({ myPendingRequest: true });
    expect(await lender.as.query(api.loans.counts, {})).toEqual({ myRequests: 0, incoming: 1 });
    expect(await borrower.as.query(api.loans.counts, {})).toEqual({ myRequests: 1, incoming: 0 });

    await lender.as.mutation(api.loans.approveLoan, { loanId });
    const carol = await signUp(t, "carol");
    expect((await carol.as.query(api.tools.listAll, {}))[0]).toMatchObject({ returnsOn: day(4), myPendingRequest: false });
  });
});
