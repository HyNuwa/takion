import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // scrypt N=2^17 in pure JS takes ~0.5-1.5 s per call in Node.
    testTimeout: 30_000,
  },
});
