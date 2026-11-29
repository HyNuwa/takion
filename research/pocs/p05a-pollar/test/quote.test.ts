// Fixture shape: POST /v3/ramps/quotes, pollar-xyz/pollar@761ed60513 packages/core/src/api/schema.d.ts:15664-15800.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseQuotesResponse, toAtomic } from '../src/quote.ts';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/quotes-onramp-brl-solana.json', import.meta.url), 'utf8'));

describe('toAtomic', () => {
  it.each([
    ['10', 6, 10_000_000n],
    ['10.5', 6, 10_500_000n],
    ['0.000001', 6, 1n],
    ['57.43', 2, 5743n],
    ['1450', 2, 145_000n],
  ] as const)('%s with %i decimals is %s', (value, decimals, expected) => {
    expect(toAtomic(value, decimals)).toBe(expected);
  });

  it.each(['', '-1', '1e3', '1.2345678', '1,5', ' 1', 'NaN', '.5'])('rejects %j instead of rounding', (value) => {
    expect(() => toAtomic(value, 6)).toThrow(/amount/i);
  });
});

describe('parseQuotesResponse', () => {
  const parsed = parseQuotesResponse(fixture);
  const quote = parsed.quotes[0]!;

  it('turns the end-to-end amounts into integer atomic units of the right unit', () => {
    expect(quote.amountIn).toEqual({ unit: 'BRL', chain: null, decimals: 2, atomic: 5743n });
    expect(quote.amountOut).toEqual({ unit: 'USDC', chain: 'SOLANA', decimals: 6, atomic: 10_000_001n });
  });

  it('keeps quote identity, validity and provider fees', () => {
    expect(quote.quoteId).toBe('q_fixture_1');
    expect(quote.expiresAt).toBe(Date.parse('2026-11-29T10:15:00.000Z'));
    expect(quote.providerFees).toEqual([{ legIndex: 0, currency: 'BRL', atomic: 86n, beneficiary: 'provider' }]);
  });

  it('lists leg kinds and chains, and flags no custody problem for EXTERNAL legs', () => {
    expect(quote.legKinds).toEqual(['PROVIDER_ONRAMP', 'BRIDGE']);
    expect(quote.chains).toEqual(['STELLAR', 'SOLANA']);
    expect(quote.forbiddenWalletModes).toEqual([]);
  });

  it('flags a leg that would use a Pollar-held or co-signed wallet', () => {
    const copy = structuredClone(fixture);
    copy.content.quotes[0].legs[1].wallet.mode = 'INTERNAL';
    copy.content.quotes[0].legs[0].wallet.mode = 'COSIGNED';
    expect(parseQuotesResponse(copy).quotes[0]!.forbiddenWalletModes).toEqual(['COSIGNED', 'INTERNAL']);
  });

  it('keeps rejected routes with their failure code', () => {
    expect(parsed.rejected).toEqual([
      { fiat: 'ARS', country: 'AR', rail: 'HOSTED', chains: ['STELLAR'], code: 'SDK_RAMPS_NO_ROUTE', resolutionAction: 'change_amount' },
    ]);
  });

  it('refuses an unknown currency rather than guessing its decimals', () => {
    const copy = structuredClone(fixture);
    copy.content.quotes[0].legs[0].from.currency = 'XYZ';
    expect(() => parseQuotesResponse(copy)).toThrow(/decimals.*XYZ/);
  });

  it('refuses a body that is not a quotes answer', () => {
    expect(() => parseQuotesResponse({ success: false, code: 'SDK_RAMPS_NO_ROUTE' })).toThrow(/SDK_RAMPS_QUOTES/);
  });
});
