import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { appError, isAdmin, requireAdmin, requireUser } from "./lib/auth";
import { rangesOverlap, validateLoanRange } from "./lib/dates";
import { scheduleLoanEvent } from "./notifications";

const LIST_LIMIT = 100;
const LOGS_PER_LOAN = 3;

async function getLoanOrThrow(ctx: QueryCtx, loanId: Id<"loans">) {
  const loan = await ctx.db.get(loanId);
  if (!loan) throw appError("NOT_FOUND", "Request not found.");
  return loan;
}

function requireLender(me: Doc<"users">, loan: Doc<"loans">) {
  if (loan.lenderId !== me._id) throw appError("FORBIDDEN", "Only the lender can act on this request.");
}

function requireStatus(loan: Doc<"loans">, status: Doc<"loans">["status"]) {
  if (loan.status !== status) throw appError("CONFLICT", `This request is no longer ${status}.`);
}

async function setToolAvailability(ctx: MutationCtx, toolId: Id<"tools">, isAvailable: boolean) {
  const tool = await ctx.db.get(toolId);
  if (tool) await ctx.db.patch(toolId, { isAvailable });
}

// Shapes a loan for one party: the other side is reduced to a display name.
async function toLoanView(ctx: QueryCtx, loan: Doc<"loans">, otherPartyId: Id<"users">) {
  const [tool, other, logs] = await Promise.all([
    ctx.db.get(loan.toolId),
    ctx.db.get(otherPartyId),
    ctx.db
      .query("automationLogs")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .order("desc")
      .take(LOGS_PER_LOAN),
  ]);
  return {
    _id: loan._id,
    _creationTime: loan._creationTime,
    status: loan.status,
    startDate: loan.startDate,
    endDate: loan.endDate,
    returnedAt: loan.returnedAt,
    toolName: tool?.name ?? "Removed tool",
    toolCategory: tool?.category ?? "other",
    otherPartyName: other?.name ?? "Former neighbor",
    automation: logs.map(({ eventType, status, summary, createdAt }) => ({ eventType, status, summary, createdAt })),
  };
}

export const requestBorrow = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const me = await requireUser(ctx);
    validateLoanRange(startDate, endDate);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw appError("NOT_FOUND", "Tool not found.");
    if (tool.ownerId === me._id) throw appError("INVALID", "You can't borrow your own tool.");

    const pending = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "pending"))
      .take(LIST_LIMIT);
    if (pending.some((loan) => loan.borrowerId === me._id)) {
      throw appError("CONFLICT", "You already have a pending request for this tool.");
    }
    const approved = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
      .take(LIST_LIMIT);
    if (approved.some((loan) => rangesOverlap(loan, { startDate, endDate }))) {
      throw appError("CONFLICT", "The tool is already booked for some of those dates.");
    }

    const loanId = await ctx.db.insert("loans", {
      toolId,
      lenderId: tool.ownerId,
      borrowerId: me._id,
      startDate,
      endDate,
      status: "pending",
    });
    await scheduleLoanEvent(ctx, loanId, "loan.requested");
    return loanId;
  },
});

export const approveLoan = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const me = await requireUser(ctx);
    const loan = await getLoanOrThrow(ctx, loanId);
    requireLender(me, loan);
    requireStatus(loan, "pending");
    const tool = await ctx.db.get(loan.toolId);
    if (!tool) throw appError("NOT_FOUND", "This tool no longer exists.");
    if (!tool.isAvailable) throw appError("CONFLICT", "This tool is currently lent out. Mark it returned first.");
    await ctx.db.patch(loanId, { status: "approved" });
    await ctx.db.patch(tool._id, { isAvailable: false });
    await scheduleLoanEvent(ctx, loanId, "loan.approved");
  },
});

export const declineLoan = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const me = await requireUser(ctx);
    const loan = await getLoanOrThrow(ctx, loanId);
    requireLender(me, loan);
    requireStatus(loan, "pending");
    await ctx.db.patch(loanId, { status: "declined" });
    await scheduleLoanEvent(ctx, loanId, "loan.declined");
  },
});

export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const me = await requireUser(ctx);
    const loan = await getLoanOrThrow(ctx, loanId);
    if (!isAdmin(me)) requireLender(me, loan);
    requireStatus(loan, "approved");
    await ctx.db.patch(loanId, { status: "returned", returnedAt: Date.now() });
    await setToolAvailability(ctx, loan.toolId, true);
    await scheduleLoanEvent(ctx, loanId, "loan.returned");
  },
});

export const listMyRequests = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", me._id))
      .order("desc")
      .take(LIST_LIMIT);
    return await Promise.all(loans.map((loan) => toLoanView(ctx, loan, loan.lenderId)));
  },
});

export const listIncomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_lender", (q) => q.eq("lenderId", me._id))
      .order("desc")
      .take(LIST_LIMIT);
    return await Promise.all(loans.map((loan) => toLoanView(ctx, loan, loan.borrowerId)));
  },
});

// Pending counts for the dashboard tabs.
export const counts = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const [mine, incoming] = await Promise.all([
      ctx.db
        .query("loans")
        .withIndex("by_borrower", (q) => q.eq("borrowerId", me._id))
        .order("desc")
        .take(LIST_LIMIT),
      ctx.db
        .query("loans")
        .withIndex("by_lender", (q) => q.eq("lenderId", me._id))
        .order("desc")
        .take(LIST_LIMIT),
    ]);
    const pending = (loans: Doc<"loans">[]) => loans.filter((loan) => loan.status === "pending").length;
    return { myRequests: pending(mine), incoming: pending(incoming) };
  },
});

export const listAllAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").take(LIST_LIMIT);
    return await Promise.all(
      loans.map(async (loan) => {
        const [tool, lender, borrower] = await Promise.all([
          ctx.db.get(loan.toolId),
          ctx.db.get(loan.lenderId),
          ctx.db.get(loan.borrowerId),
        ]);
        return {
          _id: loan._id,
          status: loan.status,
          startDate: loan.startDate,
          endDate: loan.endDate,
          toolName: tool?.name ?? "Removed tool",
          toolCategory: tool?.category ?? "other",
          lenderName: lender?.name ?? "Former neighbor",
          borrowerName: borrower?.name ?? "Former neighbor",
        };
      }),
    );
  },
});
