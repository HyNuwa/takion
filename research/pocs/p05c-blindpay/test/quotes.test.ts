import { describe, expect, it } from 'vitest';
import { isQuoteExpired, parseFxQuote, parseJsonExact, parsePayinQuote, parsePayoutQuote } from '../src/quotes.js';

// Response example values from the OpenAPI spec https://api.blindpay.com/doc (read 2026-11-29),
// POST /v1/instances/{instance_id}/quotes 200 response field examples, assembled into one body.
const DOCS_PAYOUT_QUOTE = `{
  "id": "qu_000000000000",
  "expires_at": 1712958191000,
  "commercial_quotation": 495,
  "blindpay_quotation": 485,
  "receiver_amount": 5240,
  "sender_amount": 1010,
  "partner_fee_amount": 150,
  "flat_fee": 50,
  "billing_fee_amount": 50,
  "contract": null
}`;

describe('parseJsonExact', () => {
  it('keeps JSON numbers as their exact source text (no float rounding)', () => {
    const v = parseJsonExact('{"a": 9007199254740993, "b": 0.1, "c": [1.10]}') as Record<string, unknown>;
    expect(v).toEqual({ a: '9007199254740993', b: '0.1', c: ['1.10'] });
  });
});

describe('parsePayoutQuote (USDC -> ARS)', () => {
  it('converts the documented example into integer atomic units', () => {
    const q = parsePayoutQuote(DOCS_PAYOUT_QUOTE);
    expect(q).toEqual({
      id: 'qu_000000000000',
      expiresAtMs: 1712958191000,
      // 1010 cents = 10.10 USDC = 10_100_000 atomic units (6 decimals)
      senderUsdcAtomic: 10_100_000n,
      receiverFiatMinor: 5240n,
      flatFeeUsdcAtomic: 500_000n,
      partnerFeeUsdcAtomic: 1_500_000n,
      billingFeeUsdcAtomic: 500_000n,
      commercialQuotationMicro: 495_000_000n,
      blindpayQuotationMicro: 485_000_000n,
      // (495 - 485) / 495 = 2.0202 % -> 202 bps (truncated)
      spreadBps: 202n,
    });
  });

  it('keeps a fractional ARS quotation exact', () => {
    const q = parsePayoutQuote(
      DOCS_PAYOUT_QUOTE.replace('"commercial_quotation": 495', '"commercial_quotation": 145050.25').replace(
        '"blindpay_quotation": 485',
        '"blindpay_quotation": 143599.75',
      ),
    );
    expect(q.commercialQuotationMicro).toBe(145_050_250_000n);
    expect(q.blindpayQuotationMicro).toBe(143_599_750_000n);
    // (145050.25 - 143599.75) / 145050.25 = 0.0099999... -> 99 bps (truncated)
    expect(q.spreadBps).toBe(99n);
  });

  it('rejects a non-integer money amount', () => {
    expect(() => parsePayoutQuote(DOCS_PAYOUT_QUOTE.replace('"sender_amount": 1010', '"sender_amount": 1010.5'))).toThrow(
      /sender_amount.*integer/,
    );
  });

  it('rejects a missing required field', () => {
    expect(() => parsePayoutQuote('{"id":"qu_000000000000"}')).toThrow(/expires_at/);
  });
});

describe('parsePayinQuote (ARS -> USDC)', () => {
  it('maps sender = ARS centavos and receiver = USDC atomic units', () => {
    const q = parsePayinQuote(`{
      "id": "qu_000000000001", "expires_at": 1712958191000,
      "commercial_quotation": 145000, "blindpay_quotation": 146450,
      "receiver_amount": 1000, "sender_amount": 1464500, "flat_fee": 0, "partner_fee_amount": 0,
      "billing_fee_amount": 0
    }`);
    expect(q.senderFiatMinor).toBe(1_464_500n);
    expect(q.receiverUsdcAtomic).toBe(10_000_000n);
    // (146450 - 145000) / 145000 = 1.0 % -> 100 bps
    expect(q.spreadBps).toBe(100n);
  });
});

describe('parseFxQuote (indicative, /quotes/fx and /payin-quotes/fx)', () => {
  it('parses the FX response shape documented in OpenAPI', () => {
    const q = parseFxQuote(
      '{"commercial_quotation":495,"blindpay_quotation":485,"result_amount":4850,"instance_flat_fee":50,"instance_percentage_fee":0}',
    );
    expect(q).toEqual({
      commercialQuotationMicro: 495_000_000n,
      blindpayQuotationMicro: 485_000_000n,
      resultAmountMinor: 4850n,
      instanceFlatFeeMinor: 50n,
      instancePercentageFeeBps: 0n,
      spreadBps: 202n,
    });
  });
});

describe('isQuoteExpired', () => {
  it('uses expires_at (ms) from the response, not an assumed TTL', () => {
    const q = parsePayoutQuote(DOCS_PAYOUT_QUOTE);
    expect(isQuoteExpired(q, 1712958190999)).toBe(false);
    expect(isQuoteExpired(q, 1712958191000)).toBe(true);
  });
});
