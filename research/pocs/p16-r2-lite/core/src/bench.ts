// Shared scrypt benchmark used by `npm run bench` (Node) and the app's Benchmark screen (Hermes).
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { ALLOWED_KDF_PARAMS } from './backup';

export interface ScryptBenchResult {
  N: number;
  r: number;
  p: number;
  runsMs: number[];
  medianMs: number;
}

export async function benchScrypt(runs = 3, now: () => number = () => Date.now()): Promise<ScryptBenchResult> {
  const { N, r, p, dkLen } = ALLOWED_KDF_PARAMS[0];
  const password = new TextEncoder().encode('benchmark password');
  const salt = new Uint8Array(16);
  const runsMs: number[] = [];
  for (let i = 0; i < runs; i++) {
    const t0 = now();
    await scryptAsync(password, salt, { N, r, p, dkLen, asyncTick: 10 });
    runsMs.push(now() - t0);
  }
  const sorted = [...runsMs].sort((a, b) => a - b);
  return { N, r, p, runsMs, medianMs: sorted[Math.floor(sorted.length / 2)] };
}
