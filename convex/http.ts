import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction, type ActionCtx } from "./_generated/server";
import { todayUtc } from "./lib/dates";
import { verifyRequest } from "./lib/hmac";

const MAX_BODY_BYTES = 10_000;

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

// Verifies the n8n -> Convex HMAC signature; returns the raw body on success or an error Response.
async function authenticate(request: Request): Promise<{ body: string } | Response> {
  const secret = process.env.LENDLOOP_N8N_API_SECRET;
  if (!secret) return json(503, { error: "integration not configured" });
  const body = request.method === "GET" ? "" : await request.text();
  if (body.length > MAX_BODY_BYTES) return json(413, { error: "payload too large" });
  const result = await verifyRequest(secret, {
    method: request.method,
    path: new URL(request.url).pathname,
    body,
    headers: request.headers,
  });
  if (!result.ok) {
    console.warn(`Rejected n8n request to ${new URL(request.url).pathname}: ${result.reason}`);
    return json(401, { error: "unauthorized" });
  }
  return { body };
}

const http = httpRouter();

http.route({
  path: "/api/n8n/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx: ActionCtx, request) => {
    const auth = await authenticate(request);
    if (auth instanceof Response) return auth;
    const today = todayUtc();
    const loans = await ctx.runQuery(internal.reminders.overdueFor, { today });
    return json(200, { date: today, loans });
  }),
});

http.route({
  path: "/api/n8n/reminder-status",
  method: "POST",
  handler: httpAction(async (ctx: ActionCtx, request) => {
    const auth = await authenticate(request);
    if (auth instanceof Response) return auth;

    let input: { loanId?: unknown; idempotencyKey?: unknown; status?: unknown };
    try {
      input = JSON.parse(auth.body);
    } catch {
      return json(400, { error: "body must be JSON" });
    }
    const { loanId, idempotencyKey, status } = input;
    if (typeof loanId !== "string" || typeof idempotencyKey !== "string" || (status !== "sent" && status !== "failed")) {
      return json(400, { error: "expected { loanId, idempotencyKey, status: 'sent' | 'failed' }" });
    }
    const outcome = await ctx.runMutation(internal.reminders.recordFromN8n, { loanId, idempotencyKey, status });
    if ("error" in outcome) return json(400, { error: outcome.error });
    return json(200, { result: outcome.result });
  }),
});

export default http;
