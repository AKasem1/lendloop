import { convexTest } from "convex-test";
import { api } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";

export type TestConvex = ReturnType<typeof setup>;

export function setup() {
  return convexTest(schema, modules);
}

export async function signUp(t: TestConvex, name: string, role: "user" | "admin" = "user") {
  const as = t.withIdentity({ subject: `user_${name}`, name, email: `${name}@example.com`, role });
  const userId = await as.mutation(api.users.syncCurrentUser, {});
  return { as, userId };
}

export const drill = {
  name: "Cordless drill",
  category: "power_tools" as const,
  condition: "good" as const,
  description: "18V with two batteries",
};
