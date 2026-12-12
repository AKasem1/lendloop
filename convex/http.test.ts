import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { signRequest } from "./lib/hmac";
import { drill, setup, signUp, type TestConvex } from "./test.helpers";

const SECRET = "n8n-to-convex-secret";
const OVERDUE = "/api/n8n/overdue-loans";
const STATUS = "/api/n8n/reminder-status";
const today = () => new Date().toISOString().slice(0, 10);

async function signedFetch(t: TestConvex, method: "GET" | "POST", path: string, body = "", secret = SECRET) {
  const headers = await signRequest(secret, { method, path, body });
  return t.fetch(path, {
    method,
    headers: { ...headers, "content-type": "application/json" },
    body: method === "POST" ? body : undefined,
  });
}

async function overdueLoan() {
  const t = setup();
  const lender = await signUp(t, "lena");
  const borrower = await signUp(t, "bo");
  const toolId = await lender.as.mutation(api.tools.create, drill);
  const loanId = await t.run(async (ctx) => {
    const borrowerDoc = await ctx.db.query("users").withIndex("by_clerkId", (q) => q.eq("clerkId", "user_bo")).unique();
    return await ctx.db.insert("loans", {
      toolId,
      lenderId: lender.userId,
      borrowerId: borrowerDoc!._id,
      startDate: "2026-01-01",
      endDate: "2026-01-03",
      status: "approved",
    });
  });
  return { t, loanId, borrower };
}

describe("n8n HTTP endpoints", () => {
  beforeEach(() => vi.stubEnv("LENDLOOP_N8N_API_SECRET", SECRET));
  afterEach(() => vi.unstubAllEnvs());

  it("rejects unsigned or wrongly signed requests with 401", async () => {
    const { t } = await overdueLoan();
    expect((await t.fetch(OVERDUE, { method: "GET" })).status).toBe(401);
    expect((await signedFetch(t, "GET", OVERDUE, "", "wrong-secret")).status).toBe(401);
    expect((await t.fetch(STATUS, { method: "POST", body: "{}" })).status).toBe(401);
  });

  it("returns 503 when the shared secret is not configured", async () => {
    const { t } = await overdueLoan();
    vi.stubEnv("LENDLOOP_N8N_API_SECRET", "");
    expect((await signedFetch(t, "GET", OVERDUE)).status).toBe(503);
  });

  it("lists overdue loans with only the fields a reminder needs", async () => {
    const { t, loanId } = await overdueLoan();
    const res = await signedFetch(t, "GET", OVERDUE);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.date).toBe(today());
    expect(data.loans).toHaveLength(1);
    const [item] = data.loans;
    expect(item).toMatchObject({
      loanId,
      idempotencyKey: `overdue:${loanId}:${today()}`,
      borrower: { name: "bo", email: "bo@example.com" },
      toolName: drill.name,
      endDate: "2026-01-03",
    });
    expect(item.daysOverdue).toBeGreaterThan(0);
    expect(Object.keys(item).sort()).toEqual(["borrower", "daysOverdue", "endDate", "idempotencyKey", "loanId", "toolName"]);
  });

  it("writes reminder status idempotently and hides already-reminded loans", async () => {
    const { t, loanId, borrower } = await overdueLoan();
    const body = JSON.stringify({ loanId, idempotencyKey: `overdue:${loanId}:${today()}`, status: "sent" });
    const first = await signedFetch(t, "POST", STATUS, body);
    expect(await first.json()).toEqual({ result: "created" });
    const second = await signedFetch(t, "POST", STATUS, body);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ result: "duplicate_ignored" });

    const rows = await t.run((ctx) => ctx.db.query("automationLogs").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ eventType: "overdue_reminder", status: "sent" });

    const again = await (await signedFetch(t, "GET", OVERDUE)).json();
    expect(again.loans).toEqual([]);

    const [mine] = await borrower.as.query(api.loans.listMyRequests, {});
    expect(mine.automation[0]).toMatchObject({ summary: "Overdue reminder sent" });
  });

  it("lets a later success upgrade a failed reminder", async () => {
    const { t, loanId } = await overdueLoan();
    const key = `overdue:${loanId}:${today()}`;
    await signedFetch(t, "POST", STATUS, JSON.stringify({ loanId, idempotencyKey: key, status: "failed" }));
    expect((await (await signedFetch(t, "GET", OVERDUE)).json()).loans).toHaveLength(1);
    const res = await signedFetch(t, "POST", STATUS, JSON.stringify({ loanId, idempotencyKey: key, status: "sent" }));
    expect(await res.json()).toEqual({ result: "updated" });
  });

  it("rejects malformed bodies and keys that don't match the loan", async () => {
    const { t, loanId } = await overdueLoan();
    expect((await signedFetch(t, "POST", STATUS, "not json")).status).toBe(400);
    const wrongKey = JSON.stringify({ loanId, idempotencyKey: "overdue:other:2026-01-01", status: "sent" });
    expect((await signedFetch(t, "POST", STATUS, wrongKey)).status).toBe(400);
    const badId = JSON.stringify({ loanId: "nope", idempotencyKey: "overdue:nope:2026-01-01", status: "sent" });
    expect((await signedFetch(t, "POST", STATUS, badId)).status).toBe(400);
    const missing = JSON.stringify({ loanId: loanId as Id<"loans">, status: "sent" });
    expect((await signedFetch(t, "POST", STATUS, missing)).status).toBe(400);
  });
});
