/**
 * Minimal typed BlindPay REST client (native fetch).
 *
 * Auth (https://blindpay.com/docs/learn/api-keys.md, read 2026-11-29): `Authorization: Bearer <key>`;
 * keys are scoped to one instance; the instance id (`in_` + 12 chars) is part of every path.
 * Base URL is the same for development and production: https://api.blindpay.com
 * (https://blindpay.com/docs/learn/sandbox-vs-production.md). The environment is the instance's `type`.
 *
 * Safety: the key lives in a private field, is never logged, and is excluded from JSON/String forms.
 * POSTs are limited to quote/indicative/prepare endpoints unless `allowWrites` is set explicitly.
 */

export const BASE_URL = 'https://api.blindpay.com';
const INSTANCE_RE = /^in_[A-Za-z0-9]{12}$/;

/** POST paths (relative to the instance) that create no customer/payin/payout and move no money. */
const SAFE_POSTS: ReadonlySet<string> = new Set([
  '/quotes/fx',
  '/payin-quotes/fx',
  '/quotes',
  '/payin-quotes',
  '/prepare-delegate-solana',
]);

export class BlindPayConfig {
  readonly #apiKey: string;
  readonly instanceId: string;
  constructor(apiKey: string, instanceId: string) {
    this.#apiKey = apiKey;
    this.instanceId = instanceId;
  }
  /** @internal used by the client only. */
  authorization(): string {
    return `Bearer ${this.#apiKey}`;
  }
  toJSON() {
    return { instanceId: this.instanceId, apiKey: '[REDACTED]' };
  }
  toString() {
    return `BlindPayConfig(${this.instanceId}, apiKey=[REDACTED])`;
  }
}

export function loadConfig(env: Record<string, string | undefined> = process.env): BlindPayConfig {
  const key = env.BLINDPAY_API_KEY?.trim();
  if (!key) throw new Error('missing BLINDPAY_API_KEY (set it in the repo-root .env; see env.sample)');
  const instance = env.BLINDPAY_INSTANCE_ID?.trim();
  if (!instance) throw new Error('missing BLINDPAY_INSTANCE_ID (set it in the repo-root .env; see env.sample)');
  if (!INSTANCE_RE.test(instance)) throw new Error('BLINDPAY_INSTANCE_ID must look like in_XXXXXXXXXXXX (15 chars)');
  return new BlindPayConfig(key, instance);
}

export function redactHeaders(h: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h)) out[k] = k.toLowerCase() === 'authorization' ? '[REDACTED]' : v;
  return out;
}

export class BlindPayHttpError extends Error {
  constructor(
    readonly method: string,
    readonly path: string,
    readonly status: number,
    readonly body: string,
  ) {
    super(`BlindPay ${method} ${path} -> HTTP ${status}: ${body.slice(0, 500)}`);
    this.name = 'BlindPayHttpError';
  }
}

export interface RawResponse {
  status: number;
  text: string;
  headers: Record<string, string>;
}

type FetchFn = (url: string | URL | Request, init?: RequestInit) => Promise<Response>;

export class BlindPayClient {
  constructor(
    private readonly cfg: BlindPayConfig,
    private readonly fetchFn: FetchFn = fetch,
    private readonly opts: { allowWrites?: boolean } = {},
  ) {}

  get instanceId(): string {
    return this.cfg.instanceId;
  }

  /** GET relative to /v1/instances/{instance_id}. */
  get(path: string): Promise<RawResponse> {
    return this.request('GET', `/v1/instances/${this.cfg.instanceId}${path}`);
  }

  /** GET an absolute API path such as /v1/available/rails or /v1/instances/{id}. */
  getAbsolute(path: string): Promise<RawResponse> {
    return this.request('GET', path);
  }

  /** POST relative to /v1/instances/{instance_id}. Write endpoints need `allowWrites`. */
  async post(path: string, body: unknown, idempotencyKey?: string): Promise<RawResponse> {
    if (!SAFE_POSTS.has(path) && !this.opts.allowWrites) {
      throw new Error(`refusing write endpoint POST ${path}: probes are read-only or quote-only`);
    }
    return this.request('POST', `/v1/instances/${this.cfg.instanceId}${path}`, body, idempotencyKey);
  }

  private async request(method: string, path: string, body?: unknown, idempotencyKey?: string): Promise<RawResponse> {
    const headers: Record<string, string> = { Authorization: this.cfg.authorization(), Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    const init: RequestInit = { method, headers };
    if (body !== undefined) init.body = JSON.stringify(body);
    const res = await this.fetchFn(`${BASE_URL}${path}`, init);
    const text = await res.text();
    const outHeaders: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      outHeaders[k] = v;
    });
    if (!res.ok) throw new BlindPayHttpError(method, path, res.status, text);
    return { status: res.status, text, headers: redactHeaders(outHeaders) };
  }
}
