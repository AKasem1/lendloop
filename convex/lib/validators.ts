import { v, type Infer } from "convex/values";

export const roleValidator = v.union(v.literal("admin"), v.literal("user"));
export type Role = Infer<typeof roleValidator>;

export const CATEGORIES = [
  "power_tools",
  "hand_tools",
  "garden",
  "kitchen",
  "camping",
  "cleaning",
  "other",
] as const;
export const categoryValidator = v.union(...CATEGORIES.map((c) => v.literal(c)));
export type Category = Infer<typeof categoryValidator>;

export const CONDITIONS = ["new", "good", "fair", "worn"] as const;
export const conditionValidator = v.union(...CONDITIONS.map((c) => v.literal(c)));
export type Condition = Infer<typeof conditionValidator>;

export const loanStatusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
);
export type LoanStatus = Infer<typeof loanStatusValidator>;

export const automationEventValidator = v.union(
  v.literal("request_notification"),
  v.literal("overdue_reminder"),
);

export const automationStatusValidator = v.union(
  v.literal("queued"),
  v.literal("sent"),
  v.literal("failed"),
);

export const inboxKindValidator = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
  v.literal("overdue"),
);
export type InboxKind = Infer<typeof inboxKindValidator>;
