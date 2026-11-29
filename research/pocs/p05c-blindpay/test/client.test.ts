import { describe, expect, it } from 'vitest';
import { BlindPayClient, BlindPayHttpError, loadConfig, redactHeaders } from '../src/client.js';

const KEY = 'test_key_that_must_never_leak_1234567890';
const INSTANCE = 'in_000000000000';

describe('loadConfig', () => {
  it('fails fast naming the missing variable, without any value', () => {
    expect(() => loadConfig({})).toThrow('missing BLINDPAY_API_KEY');
    expect(() => loadConfig({ BLINDPAY_API_KEY: KEY })).toThrow('missing BLINDPAY_INSTANCE_ID');
  });

  it('rejects a malformed instance id (docs: 15 chars, in_ prefix)', () => {
    expect(() => loadConfig({ BLINDPAY_API_KEY: KEY, BLINDPAY_INSTANCE_ID: 'abc' })).toThrow(/BLINDPAY_INSTANCE_ID/);
  });

  it('never includes the key in its string form', () => {
    const cfg = loadConfig({ BLINDPAY_API_KEY: KEY, BLINDPAY_INSTANCE_ID: INSTANCE });
    expect(JSON.stringify(cfg)).not.toContain(KEY);
    expect(String(cfg)).not.toContain(KEY);
  });
});

describe('redactHeaders', () => {
  it('redacts Authorization in any case', () => {
    expect(redactHeaders({ Authorization: `Bearer ${KEY}`, 'content-type': 'application/json' })).toEqual({
      Authorization: '[REDACTED]',
      'content-type': 'application/json',
    });
    expect(redactHeaders({ authorization: 'x' })).toEqual({ authorization: '[REDACTED]' });
  });
});

describe('BlindPayClient', () => {
  const cfg = () => loadConfig({ BLINDPAY_API_KEY: KEY, BLINDPAY_INSTANCE_ID: INSTANCE });

  it('sends a bearer token to the instance-scoped path and returns the raw text', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response('{"commercial_quotation":1}', { status: 200 });
    };
    const c = new BlindPayClient(cfg(), fetchFn);
    const res = await c.post('/quotes/fx', { from: 'USDC', to: 'ARS', request_amount: 1000, currency_type: 'sender' });
    expect(res.text).toBe('{"commercial_quotation":1}');
    expect(calls[0]?.url).toBe(`https://api.blindpay.com/v1/instances/${INSTANCE}/quotes/fx`);
    expect(new Headers(calls[0]?.init.headers).get('authorization')).toBe(`Bearer ${KEY}`);
  });

  it('raises an HTTP error that carries status and body but not the key', async () => {
    const fetchFn = async () => new Response('{"message":"AUTH_FORBIDDEN"}', { status: 403 });
    const c = new BlindPayClient(cfg(), fetchFn);
    const err = await c.get('/payouts').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BlindPayHttpError);
    expect((err as BlindPayHttpError).status).toBe(403);
    expect(String((err as Error).message)).not.toContain(KEY);
    expect(JSON.stringify(err)).not.toContain(KEY);
  });

  it('refuses the BlindPay endpoints that move money or create resources', async () => {
    const c = new BlindPayClient(cfg(), async () => new Response('{}'));
    await expect(c.post('/payouts/solana', {})).rejects.toThrow(/write endpoint/);
    await expect(c.post('/payins/evm', {})).rejects.toThrow(/write endpoint/);
    await expect(c.post('/customers', {})).rejects.toThrow(/write endpoint/);
  });
});
