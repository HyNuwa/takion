import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { verifyBlindPayWebhook } from '../src/webhook.js';

// Values from the "Full example" in https://blindpay.com/docs/learn/webhooks-verification.md (read 2026-11-29).
// The docs' sample `svix-signature` (v1,rAvfW3dJ/...) does NOT verify against its own sample secret and
// payload: it is illustrative. The valid signature below is computed with the docs' own recipe
// (HMAC-SHA256 over `${id}.${timestamp}.${body}`, key = base64-decoded part after `whsec_`).
const DOCS_SECRET = 'whsec_plJ3nmyCDGBKInavdOK15jsl';
const DOCS_PAYLOAD = '{"webhook_event":"payin.complete","id":"pi_000000000000"}';
const DOCS_ID = 'msg_loFOjxBNrRLzqYUf';
const DOCS_TS = '1731705121';
const DOCS_ILLUSTRATIVE_SIGNATURE = 'v1,rAvfW3dJ/X/qxhsaXPOyyCGmRKsaKWcsNccKXlIktD0=';

function docsRecipeSignature(secret: string, id: string, ts: string, body: string): string {
  const key = Buffer.from(secret.split('_')[1] ?? '', 'base64');
  return `v1,${createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest('base64')}`;
}

const headers = (sig: string, id = DOCS_ID, ts = DOCS_TS) => ({
  'svix-id': id,
  'svix-timestamp': ts,
  'svix-signature': sig,
});

describe('verifyBlindPayWebhook', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Number(DOCS_TS) * 1000 + 30_000)); // 30 s after signing
  });
  afterEach(() => vi.useRealTimers());

  it('accepts a correctly signed BlindPay call and returns the svix-id and parsed payload', () => {
    const sig = docsRecipeSignature(DOCS_SECRET, DOCS_ID, DOCS_TS, DOCS_PAYLOAD);
    const res = verifyBlindPayWebhook({ secret: DOCS_SECRET, rawBody: DOCS_PAYLOAD, headers: headers(sig) });
    expect(res).toEqual({
      ok: true,
      eventId: DOCS_ID,
      duplicate: false,
      payload: { webhook_event: 'payin.complete', id: 'pi_000000000000' },
    });
  });

  it('accepts when any of several space-delimited signatures matches (secret rotation)', () => {
    const good = docsRecipeSignature(DOCS_SECRET, DOCS_ID, DOCS_TS, DOCS_PAYLOAD);
    const res = verifyBlindPayWebhook({
      secret: DOCS_SECRET,
      rawBody: DOCS_PAYLOAD,
      headers: headers(`v1,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= ${good}`),
    });
    expect(res.ok).toBe(true);
  });

  it('rejects the docs illustrative signature', () => {
    const res = verifyBlindPayWebhook({
      secret: DOCS_SECRET,
      rawBody: DOCS_PAYLOAD,
      headers: headers(DOCS_ILLUSTRATIVE_SIGNATURE),
    });
    expect(res).toEqual({ ok: false, reason: 'invalid_signature' });
  });

  it('rejects a body modified after signing (even whitespace)', () => {
    const sig = docsRecipeSignature(DOCS_SECRET, DOCS_ID, DOCS_TS, DOCS_PAYLOAD);
    const res = verifyBlindPayWebhook({
      secret: DOCS_SECRET,
      rawBody: DOCS_PAYLOAD.replace(':', ': '),
      headers: headers(sig),
    });
    expect(res).toEqual({ ok: false, reason: 'invalid_signature' });
  });

  it('rejects a signature made with another secret', () => {
    const sig = docsRecipeSignature('whsec_' + Buffer.from('other-secret').toString('base64'), DOCS_ID, DOCS_TS, DOCS_PAYLOAD);
    const res = verifyBlindPayWebhook({ secret: DOCS_SECRET, rawBody: DOCS_PAYLOAD, headers: headers(sig) });
    expect(res).toEqual({ ok: false, reason: 'invalid_signature' });
  });

  it('rejects a timestamp older than the 5-minute tolerance', () => {
    vi.setSystemTime(new Date(Number(DOCS_TS) * 1000 + 301_000));
    const sig = docsRecipeSignature(DOCS_SECRET, DOCS_ID, DOCS_TS, DOCS_PAYLOAD);
    const res = verifyBlindPayWebhook({ secret: DOCS_SECRET, rawBody: DOCS_PAYLOAD, headers: headers(sig) });
    expect(res).toEqual({ ok: false, reason: 'stale_timestamp' });
  });

  it('rejects a timestamp too far in the future', () => {
    vi.setSystemTime(new Date(Number(DOCS_TS) * 1000 - 301_000));
    const sig = docsRecipeSignature(DOCS_SECRET, DOCS_ID, DOCS_TS, DOCS_PAYLOAD);
    const res = verifyBlindPayWebhook({ secret: DOCS_SECRET, rawBody: DOCS_PAYLOAD, headers: headers(sig) });
    expect(res).toEqual({ ok: false, reason: 'stale_timestamp' });
  });

  it('rejects missing svix headers', () => {
    const res = verifyBlindPayWebhook({ secret: DOCS_SECRET, rawBody: DOCS_PAYLOAD, headers: { 'svix-id': DOCS_ID } });
    expect(res).toEqual({ ok: false, reason: 'missing_headers' });
  });

  it('flags an already processed svix-id as a duplicate (retries and replays keep the same id)', () => {
    const sig = docsRecipeSignature(DOCS_SECRET, DOCS_ID, DOCS_TS, DOCS_PAYLOAD);
    const seen = new Set([DOCS_ID]);
    const res = verifyBlindPayWebhook({
      secret: DOCS_SECRET,
      rawBody: DOCS_PAYLOAD,
      headers: headers(sig),
      isProcessed: (id) => seen.has(id),
    });
    expect(res).toMatchObject({ ok: true, eventId: DOCS_ID, duplicate: true });
  });

  it('reads headers case-insensitively', () => {
    const sig = docsRecipeSignature(DOCS_SECRET, DOCS_ID, DOCS_TS, DOCS_PAYLOAD);
    const res = verifyBlindPayWebhook({
      secret: DOCS_SECRET,
      rawBody: DOCS_PAYLOAD,
      headers: { 'Svix-Id': DOCS_ID, 'Svix-Timestamp': DOCS_TS, 'Svix-Signature': sig },
    });
    expect(res.ok).toBe(true);
  });
});
