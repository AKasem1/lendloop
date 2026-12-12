// HMAC-SHA256 request signing shared by Convex -> n8n and n8n -> Convex calls (Web Crypto, no Node APIs).

export const TIMESTAMP_HEADER = "x-lendloop-timestamp";
export const SIGNATURE_HEADER = "x-lendloop-signature";
export const MAX_SKEW_MS = 5 * 60_000;

type SignedParts = { method: string; path: string; body: string };
export type VerifyResult = { ok: true } | { ok: false; reason: "missing_headers" | "stale_timestamp" | "bad_signature" };

const encoder = new TextEncoder();

async function importKey(secret: string, usage: "sign" | "verify") {
  return await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
  const bytes = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

export function canonicalMessage(timestamp: string, { method, path, body }: SignedParts): string {
  return `${timestamp}.${method.toUpperCase()}.${path}.${body}`;
}

export async function signPayload(secret: string, message: string): Promise<string> {
  return toHex(await crypto.subtle.sign("HMAC", await importKey(secret, "sign"), encoder.encode(message)));
}

export async function signRequest(secret: string, parts: SignedParts, now = Date.now()): Promise<Record<string, string>> {
  const timestamp = String(Math.floor(now / 1000));
  const signature = await signPayload(secret, canonicalMessage(timestamp, parts));
  return { [TIMESTAMP_HEADER]: timestamp, [SIGNATURE_HEADER]: `sha256=${signature}` };
}

// crypto.subtle.verify compares in constant time, so signatures never leak through timing.
export async function verifyRequest(
  secret: string,
  { headers, ...parts }: SignedParts & { headers: Headers | Record<string, string | undefined> },
  now = Date.now(),
): Promise<VerifyResult> {
  const get = (name: string) => (headers instanceof Headers ? headers.get(name) : headers[name]) ?? null;
  const timestamp = get(TIMESTAMP_HEADER);
  const signature = get(SIGNATURE_HEADER)?.replace(/^sha256=/, "");
  if (!timestamp || !signature) return { ok: false, reason: "missing_headers" };

  const seconds = Number(timestamp);
  if (!/^\d+$/.test(timestamp) || Math.abs(now - seconds * 1000) > MAX_SKEW_MS) {
    return { ok: false, reason: "stale_timestamp" };
  }
  const bytes = fromHex(signature);
  if (!bytes) return { ok: false, reason: "bad_signature" };
  const valid = await crypto.subtle.verify(
    "HMAC",
    await importKey(secret, "verify"),
    bytes,
    encoder.encode(canonicalMessage(timestamp, parts)),
  );
  return valid ? { ok: true } : { ok: false, reason: "bad_signature" };
}
