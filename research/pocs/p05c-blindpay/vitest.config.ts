import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // Offline only: tests never read real credentials.
    env: { BLINDPAY_API_KEY: '', BLINDPAY_INSTANCE_ID: '' },
  },
});
