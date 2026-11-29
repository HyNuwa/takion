import { describe, expect, it } from 'vitest';
import { sandboxWriteGate } from '../src/sandbox-gate.js';

describe('sandboxWriteGate', () => {
  it('refuses without BLINDPAY_ALLOW_SANDBOX_WRITES=1', () => {
    expect(sandboxWriteGate({}, 'development')).toEqual({ allowed: false, reason: 'BLINDPAY_ALLOW_SANDBOX_WRITES is not 1' });
    expect(sandboxWriteGate({ BLINDPAY_ALLOW_SANDBOX_WRITES: 'true' }, 'development').allowed).toBe(false);
  });

  it('refuses on production or an unknown instance type even when the flag is set', () => {
    const env = { BLINDPAY_ALLOW_SANDBOX_WRITES: '1' };
    expect(sandboxWriteGate(env, 'production')).toEqual({ allowed: false, reason: 'instance type is production, not development' });
    expect(sandboxWriteGate(env, 'unknown').allowed).toBe(false);
  });

  it('allows only flag=1 on a development instance', () => {
    expect(sandboxWriteGate({ BLINDPAY_ALLOW_SANDBOX_WRITES: '1' }, 'development')).toEqual({ allowed: true });
  });
});
