import { describe, expect, it } from "vitest";
import { signPayload, signRequest, verifyRequest } from "./hmac";

const secret = "test-secret";
const now = 1_800_000_000_000;

describe("hmac", () => {
  it("produces a stable hex SHA-256 signature", async () => {
    const sig = await signPayload(secret, "hello");
    expect(sig).toMatch(/^[0-9a-f]{64}$/);
    expect(await signPayload(secret, "hello")).toBe(sig);
  });

  it("verifies a request it signed", async () => {
    const headers = await signRequest(secret, { method: "POST", path: "/x", body: '{"a":1}' }, now);
    const result = await verifyRequest(secret, { method: "POST", path: "/x", body: '{"a":1}', headers }, now);
    expect(result).toEqual({ ok: true });
  });

  it("rejects a tampered body, path, method or wrong secret", async () => {
    const headers = await signRequest(secret, { method: "POST", path: "/x", body: "a" }, now);
    const check = (o: Partial<{ method: string; path: string; body: string; secret: string }>) =>
      verifyRequest(o.secret ?? secret, { method: o.method ?? "POST", path: o.path ?? "/x", body: o.body ?? "a", headers }, now);
    expect((await check({ body: "b" })).ok).toBe(false);
    expect((await check({ path: "/y" })).ok).toBe(false);
    expect((await check({ method: "GET" })).ok).toBe(false);
    expect((await check({ secret: "other" })).ok).toBe(false);
  });

  it("rejects stale or future timestamps outside the 5 minute window", async () => {
    const headers = await signRequest(secret, { method: "GET", path: "/x", body: "" }, now);
    const later = await verifyRequest(secret, { method: "GET", path: "/x", body: "", headers }, now + 6 * 60_000);
    expect(later).toEqual({ ok: false, reason: "stale_timestamp" });
    const earlier = await verifyRequest(secret, { method: "GET", path: "/x", body: "", headers }, now - 6 * 60_000);
    expect(earlier.ok).toBe(false);
  });

  it("rejects missing or malformed headers", async () => {
    const res = await verifyRequest(secret, { method: "GET", path: "/x", body: "", headers: {} }, now);
    expect(res).toEqual({ ok: false, reason: "missing_headers" });
    const bad = await verifyRequest(
      secret,
      { method: "GET", path: "/x", body: "", headers: { "x-lendloop-timestamp": "abc", "x-lendloop-signature": "sha256=zz" } },
      now,
    );
    expect(bad.ok).toBe(false);
  });
});
