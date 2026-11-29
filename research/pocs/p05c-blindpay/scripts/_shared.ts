import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BlindPayClient, BlindPayHttpError, loadConfig, type RawResponse } from '../src/client.js';

export const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'out');

/** Load credentials or exit(2) before any network call. Prints variable names only. */
export function clientOrExit(opts: { allowWrites?: boolean } = {}): BlindPayClient {
  try {
    return new BlindPayClient(loadConfig(process.env), fetch, opts);
  } catch (e) {
    console.error(`[p05c] ${(e as Error).message}`);
    process.exit(2);
  }
}

export interface Recorded {
  label: string;
  request: { method: string; path: string; body?: unknown };
  ok: boolean;
  status: number | null;
  /** Raw response text exactly as received (parse with src/quotes.ts, never with floats). */
  text: string;
  headers?: Record<string, string>;
}

export async function record(
  label: string,
  request: Recorded['request'],
  call: () => Promise<RawResponse>,
): Promise<Recorded> {
  try {
    const r = await call();
    return { label, request, ok: true, status: r.status, text: r.text, headers: r.headers };
  } catch (e) {
    if (e instanceof BlindPayHttpError) return { label, request, ok: false, status: e.status, text: e.body };
    return { label, request, ok: false, status: null, text: (e as Error).message };
  }
}

export function writeOut(name: string, data: unknown): string {
  mkdirSync(OUT_DIR, { recursive: true });
  const file = join(OUT_DIR, `${name}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(file, JSON.stringify(data, (_k, v) => (typeof v === 'bigint' ? v.toString() : v), 2));
  return file;
}

export function instanceType(rec: Recorded): 'development' | 'production' | 'unknown' {
  if (!rec.ok) return 'unknown';
  try {
    const t = (JSON.parse(rec.text) as { type?: unknown }).type;
    return t === 'development' || t === 'production' ? t : 'unknown';
  } catch {
    return 'unknown';
  }
}
