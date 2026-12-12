import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import { verifyRequest } from "./lib/hmac";
import { drill, setup, signUp } from "./test.helpers";

const WEBHOOK = "http://n8n.test/webhook/lendloop-loan-events";
const SECRET = "convex-to-n8n-secret";
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

type Call = { url: string; init: RequestInit };

function mockFetch(status: number | (() => number)) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response("ok", { status: typeof status === "function" ? status() : status });
    }),
  );
  return calls;
}

async function requestDrill() {
  const t = setup();
  const lender = await signUp(t, "lena");
  const borrower = await signUp(t, "bo");
  const toolId = await lender.as.mutation(api.tools.create, drill);
  const loanId = await borrower.as.mutation(api.loans.requestBorrow, { toolId, startDate: day(1), endDate: day(2) });
  return { t, lender, borrower, loanId };
}

const logs = (t: Awaited<ReturnType<typeof requestDrill>>["t"]) =>
  t.run((ctx) => ctx.db.query("automationLogs").collect());

describe("loan event notifications to n8n", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("N8N_WEBHOOK_URL", WEBHOOK);
    vi.stubEnv("LENDLOOP_WEBHOOK_SECRET", SECRET);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends a signed, minimal payload to the lender when a request is created", async () => {
    const calls = mockFetch(200);
    const { t } = await requestDrill();
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(calls).toHaveLength(1);
    const { url, init } = calls[0];
    expect(url).toBe(WEBHOOK);
    const body = init.body as string;
    const verified = await verifyRequest(SECRET, {
      method: "POST",
      path: new URL(WEBHOOK).pathname,
      body,
      headers: init.headers as Record<string, string>,
    });
    expect(verified).toEqual({ ok: true });

    const payload = JSON.parse(body);
    expect(Object.keys(payload).sort()).toEqual(
      ["endDate", "event", "eventId", "occurredAt", "otherPartyName", "recipient", "startDate", "toolName"].sort(),
    );
    expect(payload).toMatchObject({
      event: "loan.requested",
      recipient: { name: "lena", email: "lena@example.com" },
      otherPartyName: "bo",
      toolName: drill.name,
    });
    expect(Object.keys(payload.recipient).sort()).toEqual(["email", "name"]);

    expect(await logs(t)).toMatchObject([
      {
        eventType: "request_notification",
        status: "sent",
        summary: "Request email sent to lender",
        idempotencyKey: expect.stringMatching(/^notify:loan\.requested:/),
      },
    ]);
  });

  it("notifies the borrower when the request is approved", async () => {
    const calls = mockFetch(200);
    const { t, lender, loanId } = await requestDrill();
    await lender.as.mutation(api.loans.approveLoan, { loanId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const approved = calls.map((c) => JSON.parse(c.init.body as string)).find((p) => p.event === "loan.approved");
    expect(approved).toMatchObject({ recipient: { name: "bo", email: "bo@example.com" }, otherPartyName: "lena" });
  });

  it("names the tool in the decline email even when the listing was removed", async () => {
    const calls = mockFetch(200);
    const { t, lender, loanId } = await requestDrill();
    const toolId = (await t.run((ctx) => ctx.db.get(loanId)))!.toolId;
    await lender.as.mutation(api.tools.remove, { toolId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const declined = calls.map((c) => JSON.parse(c.init.body as string)).find((p) => p.event === "loan.declined");
    expect(declined).toMatchObject({ toolName: drill.name, recipient: { name: "bo" } });
  });

  it("retries failed deliveries and records a single failure after the last attempt", async () => {
    const calls = mockFetch(500);
    const { t } = await requestDrill();
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(calls).toHaveLength(4);
    expect(await logs(t)).toMatchObject([{ status: "failed", summary: "Request email failed after 4 attempts" }]);
  });

  it("succeeds after a transient failure without duplicating the log", async () => {
    let n = 0;
    mockFetch(() => (++n === 1 ? 503 : 200));
    const { t } = await requestDrill();
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await logs(t)).toMatchObject([{ status: "sent" }]);
  });

  it("records a failure without calling out when n8n is not configured", async () => {
    vi.stubEnv("N8N_WEBHOOK_URL", "");
    const calls = mockFetch(200);
    const { t } = await requestDrill();
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(calls).toHaveLength(0);
    expect(await logs(t)).toMatchObject([{ status: "failed", summary: expect.stringMatching(/not configured/i) }]);
  });
});
