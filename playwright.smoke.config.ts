import { defineConfig } from '@playwright/test';

const baseURL = process.env.SMOKE_BASE_URL;
if (!baseURL || !['http:', 'https:'].includes(new URL(baseURL).protocol)) {
  throw new Error('Set SMOKE_BASE_URL to the deployment URL.');
}

export default defineConfig({
  testDir: './tests',
  testMatch: 'production.smoke.spec.ts',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: { baseURL, browserName: 'chromium' },
});
