import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadProbeEnv } from '../src/env.ts';

const SECRET = 'sec_testnet_THIS_VALUE_MUST_NEVER_BE_PRINTED';
const base = { POLLAR_API_KEY: SECRET, POLLAR_EXTERNAL_USER_ID: 'takion-p05a-probe' };

describe('loadProbeEnv', () => {
  it('names every missing variable and stops', () => {
    expect(() => loadProbeEnv({}, 'read')).toThrow(/POLLAR_API_KEY.*POLLAR_EXTERNAL_USER_ID/s);
  });

  it('returns the Server API settings for a read probe', () => {
    expect(loadProbeEnv(base, 'read')).toEqual({
      apiKey: SECRET,
      externalUserId: 'takion-p05a-probe',
      baseUrl: 'https://server.api.pollar.xyz/v3',
      network: 'testnet',
    });
  });

  it('refuses a publishable key without printing it', () => {
    const key = 'pub_testnet_ALSO_SECRET_ENOUGH';
    let message = '';
    try {
      loadProbeEnv({ ...base, POLLAR_API_KEY: key }, 'read');
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/publishable/i);
    expect(message).not.toContain(key);
  });

  it('refuses an external user id Pollar would reject', () => {
    expect(() => loadProbeEnv({ ...base, POLLAR_EXTERNAL_USER_ID: 'has space' }, 'read')).toThrow(/POLLAR_EXTERNAL_USER_ID/);
  });

  it('requires POLLAR_ALLOW_SANDBOX_WRITES=1 for a probe that creates the external user', () => {
    expect(() => loadProbeEnv(base, 'creates-user')).toThrow(/POLLAR_ALLOW_SANDBOX_WRITES=1/);
    expect(loadProbeEnv({ ...base, POLLAR_ALLOW_SANDBOX_WRITES: '1' }, 'creates-user').network).toBe('testnet');
  });

  it('requires POLLAR_ALLOW_LIVE=1 before a user-creating probe runs on a non-testnet key', () => {
    const live = { ...base, POLLAR_API_KEY: 'sec_mainnet_x', POLLAR_ALLOW_SANDBOX_WRITES: '1' };
    expect(() => loadProbeEnv(live, 'creates-user')).toThrow(/POLLAR_ALLOW_LIVE=1/);
    expect(loadProbeEnv({ ...live, POLLAR_ALLOW_LIVE: '1' }, 'creates-user').network).toBe('mainnet');
  });

  it('never includes the key value in any error', () => {
    for (const env of [{ POLLAR_API_KEY: SECRET }, { ...base, POLLAR_EXTERNAL_USER_ID: 'bad id' }, base]) {
      try {
        loadProbeEnv(env, 'creates-user');
      } catch (e) {
        expect((e as Error).message).not.toContain(SECRET);
      }
    }
  });
});

describe('probe scripts without env', () => {
  const cwd = fileURLToPath(new URL('..', import.meta.url));
  it.each(['scripts/probe-quotes.ts', 'scripts/probe-capabilities.ts'])('%s exits non-zero with a clear message', (script) => {
    const run = spawnSync(process.execPath, ['--experimental-strip-types', script], {
      cwd,
      env: { PATH: process.env.PATH ?? '', SystemRoot: process.env.SystemRoot ?? '' },
      encoding: 'utf8',
      timeout: 20_000,
    });
    expect(run.status).toBe(2);
    expect(run.stderr).toMatch(/Missing environment variables: POLLAR_API_KEY, POLLAR_EXTERNAL_USER_ID/);
  });
});
