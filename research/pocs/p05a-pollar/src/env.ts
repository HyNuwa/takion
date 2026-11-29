/**
 * Reads probe settings by name (S2). Never puts a value in a message.
 * Server API facts (docs.pollar.xyz/docs/sdk-reference/server-api, level 3, read 2026-11-29):
 * base `https://server.api.pollar.xyz/v3`, secret key (`sec_...`) in `x-pollar-api-key`,
 * a publishable key answers 403 API_KEY_TYPE_NOT_ALLOWED, every ramp call names the user with
 * `x-pollar-external-user-id` (1-128 of A-Za-z0-9_.:@-), and "a quote creates the user".
 */

export type ProbeKind = 'read' | 'creates-user';

export interface ProbeEnv {
  apiKey: string;
  externalUserId: string;
  baseUrl: string;
  network: 'testnet' | 'mainnet' | 'unknown';
}

export class ProbeEnvError extends Error {}

const DEFAULT_BASE_URL = 'https://server.api.pollar.xyz/v3';
const EXTERNAL_ID = /^[A-Za-z0-9_.:@-]{1,128}$/;

export function loadProbeEnv(env: Record<string, string | undefined>, kind: ProbeKind): ProbeEnv {
  const missing = ['POLLAR_API_KEY', 'POLLAR_EXTERNAL_USER_ID'].filter((name) => !env[name]?.trim());
  if (missing.length) throw new ProbeEnvError(`Missing environment variables: ${missing.join(', ')}. See env.sample.`);

  const apiKey = env.POLLAR_API_KEY!.trim();
  const externalUserId = env.POLLAR_EXTERNAL_USER_ID!.trim();

  if (apiKey.startsWith('pub_'))
    throw new ProbeEnvError('POLLAR_API_KEY is a publishable key (pub_...). The Server API needs the secret key (sec_...).');
  if (!EXTERNAL_ID.test(externalUserId))
    throw new ProbeEnvError('POLLAR_EXTERNAL_USER_ID must be 1-128 characters of A-Za-z0-9_.:@-');

  const network = apiKey.includes('_testnet_') ? 'testnet' : apiKey.includes('_mainnet_') ? 'mainnet' : 'unknown';

  if (kind === 'creates-user') {
    if (env.POLLAR_ALLOW_SANDBOX_WRITES !== '1')
      throw new ProbeEnvError(
        'This probe creates the Pollar external user record (a quote creates the user). Set POLLAR_ALLOW_SANDBOX_WRITES=1 to accept that write.',
      );
    if (network !== 'testnet' && env.POLLAR_ALLOW_LIVE !== '1')
      throw new ProbeEnvError('POLLAR_API_KEY is not a testnet key. Set POLLAR_ALLOW_LIVE=1 to quote on the live app (no funds move).');
  }

  const baseUrl = (env.POLLAR_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, '');
  return { apiKey, externalUserId, baseUrl, network };
}

/** For scripts: print the reason and exit 2 before any network call. */
export function loadOrExit(kind: ProbeKind): ProbeEnv {
  try {
    return loadProbeEnv(process.env, kind);
  } catch (e) {
    process.stderr.write(`[p05a] ${(e as Error).message}\n`);
    process.exit(2);
  }
}
