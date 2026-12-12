import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { appError, requireUser } from "./lib/auth";
import type { InboxKind } from "./lib/validators";

const FEED_LIMIT = 20;
const UNREAD_CAP = 99;

// Lenders hear about new requests; borrowers hear about everything after that.
export async function addInboxNotification(ctx: MutationCtx, loan: Doc<"loans">, kind: InboxKind) {
  const toLender = kind === "requested";
  const [tool, actor] = await Promise.all([
    ctx.db.get(loan.toolId),
    ctx.db.get(toLender ? loan.borrowerId : loan.lenderId),
  ]);
  await ctx.db.insert("notifications", {
    userId: toLender ? loan.lenderId : loan.borrowerId,
    loanId: loan._id,
    kind,
    toolName: tool?.name ?? "a tool",
    actorName: kind === "overdue" ? "LendLoop" : (actor?.name ?? "A neighbor"),
    read: false,
  });
}

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const items = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", me._id))
      .order("desc")
      .take(FEED_LIMIT);
    return items.map(({ _id, _creationTime, kind, toolName, actorName, read }) => ({
      _id,
      _creationTime,
      kind,
      toolName,
      actorName,
      read,
    }));
  },
});

export const unreadCount = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_user_read", (q) => q.eq("userId", me._id).eq("read", false))
      .take(UNREAD_CAP + 1);
    return unread.length;
  },
});

export const markRead = mutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, { notificationId }) => {
    const me = await requireUser(ctx);
    const notification = await ctx.db.get(notificationId);
    if (!notification || notification.userId !== me._id) {
      throw appError("FORBIDDEN", "You can only update your own notifications.");
    }
    if (!notification.read) await ctx.db.patch(notificationId, { read: true });
  },
});

export const markAllRead = mutation({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_user_read", (q) => q.eq("userId", me._id).eq("read", false))
      .take(200);
    for (const n of unread) await ctx.db.patch(n._id, { read: true });
  },
});
