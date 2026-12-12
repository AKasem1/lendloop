import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  automationEventValidator,
  automationStatusValidator,
  categoryValidator,
  conditionValidator,
  inboxKindValidator,
  loanStatusValidator,
  roleValidator,
} from "./lib/validators";

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    name: v.string(),
    email: v.optional(v.string()),
    // Mirror of Clerk JWT role claim; the token stays authoritative.
    role: roleValidator,
    isTrustedLender: v.boolean(),
    // Denormalized listing count, kept in step by tools.create/remove; optional until backfilled.
    toolCount: v.optional(v.number()),
  })
    .index("by_clerkId", ["clerkId"])
    .index("by_toolCount", ["toolCount"])
    .index("by_trusted", ["isTrustedLender"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
    isAvailable: v.boolean(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_available", ["isAvailable"])
    .index("by_category", ["category"]),

  loans: defineTable({
    toolId: v.id("tools"),
    lenderId: v.id("users"),
    borrowerId: v.id("users"),
    // YYYY-MM-DD, so string order is date order.
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatusValidator,
    returnedAt: v.optional(v.number()),
  })
    .index("by_borrower", ["borrowerId"])
    .index("by_lender", ["lenderId"])
    .index("by_tool_status", ["toolId", "status"])
    .index("by_status_endDate", ["status", "endDate"]),

  automationLogs: defineTable({
    loanId: v.id("loans"),
    eventType: automationEventValidator,
    status: automationStatusValidator,
    idempotencyKey: v.string(),
    summary: v.string(),
    createdAt: v.number(),
  })
    .index("by_idempotency_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"]),

  // In-app notifications; names are snapshots so the feed survives deleted tools.
  notifications: defineTable({
    userId: v.id("users"),
    loanId: v.id("loans"),
    kind: inboxKindValidator,
    toolName: v.string(),
    actorName: v.string(),
    read: v.boolean(),
  })
    .index("by_user", ["userId"])
    .index("by_user_read", ["userId", "read"]),
});
