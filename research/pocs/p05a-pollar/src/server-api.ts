/**
 * Minimal Pollar Server API v3 client for the probes (fetch, no SDK: @pollar/core is a
 * client-session SDK with DPoP; the Server API is the documented backend path).
 * docs.pollar.xyz/docs/sdk-reference/server-api (level 3, read 2026-11-29).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ProbeEnv } from './env.ts';

export interface ApiAnswer {
  status: number;
  body: unknown;
  rateLimit: Record<string, string>;
}

const OUT_DIR = fileURLToPath(new URL('../out/', import.meta.url));

export async function callPollar(
  env: ProbeEnv,
  method: 'GET' | 'POST',
  path: string,
  options: { query?: Record<string, string>; body?: unknown } = {},
): Promise<ApiAnswer> {
  const url = new URL(env.baseUrl + path);
  for (const [k, v] of Object.entries(options.query ?? {})) url.searchParams.set(k, v);
  const headers: Record<string, string> = {
    'x-pollar-api-key': env.apiKey,
    'x-pollar-external-user-id': env.externalUserId,
    accept: 'application/json',
  };
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(url, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(35_000),
  });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    // keep the raw text
  }
  const rateLimit: Record<string, string> = {};
  for (const h of ['ratelimit-limit', 'ratelimit-remaining', 'ratelimit-reset', 'ratelimit-policy', 'retry-after']) {
    const v = res.headers.get(h);
    if (v) rateLimit[h] = v;
  }
  return { status: res.status, body, rateLimit };
}

/** Raw answers go to out/ (git-ignored: may hold partner data). The saved request never includes the key. */
export function saveRaw(name: string, request: unknown, answer: ApiAnswer): string {
  mkdirSync(OUT_DIR, { recursive: true });
  const file = `${OUT_DIR}${new Date().toISOString().replace(/[:.]/g, '-')}-${name}.json`;
  writeFileSync(file, JSON.stringify({ request, ...answer }, null, 2));
  return file;
}
