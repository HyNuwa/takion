/**
 * BlindPay webhook authenticity check.
 *
 * BlindPay signs with Svix (https://blindpay.com/docs/learn/webhooks-verification.md, read 2026-11-29):
 * headers `svix-id`, `svix-timestamp`, `svix-signature`; HMAC-SHA256 over `${id}.${ts}.${rawBody}`.
 * We delegate the crypto to the official `svix` library (-> `standardwebhooks`), which compares in
 * constant time, accepts any of several space-delimited `v1,` signatures and enforces a 5-minute
 * timestamp tolerance in both directions. No custom crypto here.
 *
 * `svix-id` is stable across retries and dashboard replays, so it is the dedupe key; the caller marks
 * it processed only after its own handling commits (`isProcessed` is read-only here).
 */
import { Webhook } from 'svix';

export const TOLERANCE_SECONDS = 5 * 60;

export type VerifyFailure = 'missing_headers' | 'stale_timestamp' | 'invalid_signature' | 'invalid_json';

export type VerifyResult =
  | { ok: true; eventId: string; duplicate: boolean; payload: unknown }
  | { ok: false; reason: VerifyFailure };

export interface VerifyInput {
  /** `whsec_...` from GET /v1/instances/{instance_id}/webhook-endpoints/{id}/secret. Never log it. */
  secret: string;
  /** Exact raw request body as received (do not re-serialize parsed JSON). */
  rawBody: string;
  headers: Record<string, string | string[] | undefined>;
  isProcessed?: (eventId: string) => boolean;
}

function header(h: VerifyInput['headers'], name: string): string | undefined {
  for (const [k, v] of Object.entries(h)) {
    if (k.toLowerCase() === name) return Array.isArray(v) ? v[0] : v;
  }
  return undefined;
}

export function verifyBlindPayWebhook(input: VerifyInput): VerifyResult {
  const id = header(input.headers, 'svix-id');
  const ts = header(input.headers, 'svix-timestamp');
  const sig = header(input.headers, 'svix-signature');
  if (!id || !ts || !sig) return { ok: false, reason: 'missing_headers' };

  // Checked here too only to report a precise reason; svix enforces the same window.
  const tsNum = Number(ts);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isInteger(tsNum) || Math.abs(now - tsNum) > TOLERANCE_SECONDS) {
    return { ok: false, reason: 'stale_timestamp' };
  }

  try {
    new Webhook(input.secret).verify(input.rawBody, {
      'svix-id': id,
      'svix-timestamp': ts,
      'svix-signature': sig,
    });
  } catch {
    return { ok: false, reason: 'invalid_signature' };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(input.rawBody);
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }
  return { ok: true, eventId: id, duplicate: input.isProcessed?.(id) ?? false, payload };
}
