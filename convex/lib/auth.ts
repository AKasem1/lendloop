import { ConvexError } from "convex/values";
import type { UserIdentity } from "convex/server";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Role } from "./validators";

type Ctx = QueryCtx | MutationCtx;

export type AppErrorCode =
  | "UNAUTHENTICATED"
  | "NOT_SYNCED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID"
  | "CONFLICT";

export function appError(code: AppErrorCode, message: string): ConvexError<{ code: AppErrorCode; message: string }> {
  return new ConvexError({ code, message });
}

// Role claim comes from Clerk publicMetadata, which clients cannot write.
export function roleFromIdentity(identity: UserIdentity): Role {
  return identity.role === "admin" ? "admin" : "user";
}

export async function requireIdentity(ctx: Ctx): Promise<UserIdentity> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw appError("UNAUTHENTICATED", "Please sign in to continue.");
  return identity;
}

export async function getUserByClerkId(ctx: Ctx, clerkId: string): Promise<Doc<"users"> | null> {
  return await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkId))
    .unique();
}

// Role is read from the live token, so revocations apply even if the row is stale.
export async function requireUser(ctx: Ctx): Promise<Doc<"users">> {
  const identity = await requireIdentity(ctx);
  const user = await getUserByClerkId(ctx, identity.subject);
  if (!user) throw appError("NOT_SYNCED", "Your account is still being set up. Please retry.");
  return { ...user, role: roleFromIdentity(identity) };
}

export async function requireAdmin(ctx: Ctx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") throw appError("FORBIDDEN", "Admins only.");
  return user;
}

// Same-transaction counter update, so it can't drift from the tools table.
export async function adjustToolCount(ctx: MutationCtx, userId: Doc<"users">["_id"], delta: 1 | -1) {
  const user = await ctx.db.get(userId);
  if (user) await ctx.db.patch(userId, { toolCount: Math.max(0, (user.toolCount ?? 0) + delta) });
}

export function isAdmin(user: Doc<"users">): boolean {
  return user.role === "admin";
}
